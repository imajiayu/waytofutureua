'use server'

import { z } from 'zod'

import { BASE_URL } from '@/lib/constants'
import {
  canRequestRefund,
  type DonationStatus,
  isFailedStatus,
  isPrePaymentStatus,
  isRefundInProgress,
  NON_REFUNDABLE_COMPLETED,
  REFUNDABLE_STATUSES,
} from '@/lib/donation-status'
import { sendRefundConfirmationEmail, sendRefundSuccessEmail } from '@/lib/email'
import { logger } from '@/lib/logger'
import { isRefundableByEPay } from '@/lib/payment/epay/providers'
import { processEPayRefund } from '@/lib/payment/epay/server'
import { processWayForPayRefund } from '@/lib/payment/wayforpay/server'
import { isEPayDonation, isOfflineDonation } from '@/lib/payment-method'
import { checkRateLimit, getClientIP } from '@/lib/rate-limit'
import { createRefundToken, REFUND_TOKEN_TTL_HOURS, verifyRefundToken } from '@/lib/refund-token'
import { getInternalClient, getPublicClient } from '@/lib/supabase/action-clients'
import { requestRefundSchema, trackDonationSchema } from '@/lib/validations'
import { type AppLocale, type I18nText, isAppLocale } from '@/types'
import type { DonationByContactRow } from '@/types/dtos'

// In-memory limits (per serverless instance). The lookup RPC is service_role-only
// (migration 20261206150000), so these can no longer be bypassed by calling it
// directly with the public anon key.
const TRACK_LIMIT = { max: 20, windowMs: 10 * 60 * 1000 }
const REFUND_REQUEST_LIMIT_PER_IP = { max: 5, windowMs: 60 * 60 * 1000 }
// Caps confirmation emails per order, so the form can't be used to flood a donor's inbox.
const REFUND_REQUEST_LIMIT_PER_ORDER = { max: 3, windowMs: 60 * 60 * 1000 }
const REFUND_CONFIRM_LIMIT_PER_IP = { max: 10, windowMs: 60 * 60 * 1000 }

/**
 * Verify ownership via the RPC `get_donations_by_email_verified` and return the
 * matched donations. The RPC only accepts a donation ID in a money-received
 * status as proof. Failures are split into `not_found` and `rpc_error` so
 * callers can decide whether to surface 'donationNotFound' or log + 500.
 */
async function fetchVerifiedDonationsByEmail(
  email: string,
  donationId: string
): Promise<
  | { ok: true; donations: DonationByContactRow[] }
  | { ok: false; reason: 'not_found' }
  | { ok: false; reason: 'rpc_error'; message: string }
> {
  const supabase = getInternalClient()
  const { data, error } = await supabase.rpc('get_donations_by_email_verified', {
    p_email: email,
    p_donation_id: donationId,
  })
  if (error) return { ok: false, reason: 'rpc_error', message: error.message }
  if (!data || data.length === 0) return { ok: false, reason: 'not_found' }
  return { ok: true, donations: data as DonationByContactRow[] }
}

/**
 * Track Donations
 *
 * Needs both the email and a paid donation ID of that email (prevents
 * enumeration), rate limited per IP.
 */
export async function trackDonations(data: { email: string; donationId: string }) {
  try {
    // 1. Validate input
    const validated = trackDonationSchema.parse(data)

    const ip = await getClientIP()
    if (!checkRateLimit(`track:ip:${ip}`, TRACK_LIMIT.max, TRACK_LIMIT.windowMs)) {
      return { error: 'rateLimited' }
    }

    // 2. Verify ownership via the RPC (email + paid donation_id pair)
    const result = await fetchVerifiedDonationsByEmail(validated.email, validated.donationId)
    if (!result.ok) {
      if (result.reason === 'rpc_error') {
        logger.error('DONATION', 'get_donations_by_email_verified failed', {
          error: result.message,
        })
        return { error: 'serverError' }
      }
      // Don't reveal if it's wrong email or wrong donation ID (security)
      return { error: 'donationNotFound' }
    }

    // 3. Transform data to match expected format
    const transformedDonations = result.donations.map((d) => ({
      ...d,
      projects: {
        id: d.project_id,
        project_name_i18n: d.project_name_i18n,
        location_i18n: d.location_i18n,
        unit_name_i18n: d.unit_name_i18n,
        aggregate_donations: d.aggregate_donations,
      },
    }))

    return { donations: transformedDonations }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { error: 'validationError' }
    }
    logger.errorWithStack('DONATION', 'trackDonations failed', error)
    return { error: 'serverError' }
  }
}

// ============================================================
// Refunds
// ============================================================

type RefundErrorCode =
  | 'donationNotFound'
  | 'cannotRefundCompleted'
  | 'alreadyRefunding'
  | 'cannotRefundPending'
  | 'invalidStatus'
  | 'offlineNotRefundable'
  | 'providerDiscontinued'
  | 'serverError'

interface OrderDonationRow {
  id: number
  donation_public_id: string
  amount: number
  donation_status: string
  donor_name: string
  donor_email: string
  locale: string | null
  project_id: number
}

interface RefundContext {
  orderReference: string
  paymentMethod: string
  currency: string
  /** Every row of the order (incl. completed / already refunded) */
  orderDonations: OrderDonationRow[]
  /** paid / confirmed / delivering rows — the ones a refund covers */
  refundableDonations: OrderDonationRow[]
  /** Sum of refundableDonations (USD) */
  refundAmount: number
  /** Sum of every row in the order (USD) — denominator for proportional EPay refunds */
  fullOrderAmount: number
}

/**
 * Ownership + eligibility checks shared by requestRefund (sends the email) and
 * confirmRefund (performs it). Run again on confirmation because the order may
 * have moved on since the email was sent.
 */
async function loadRefundContext(
  email: string,
  donationPublicId: string
): Promise<{ ok: true; ctx: RefundContext } | { ok: false; error: RefundErrorCode }> {
  const verifyResult = await fetchVerifiedDonationsByEmail(email, donationPublicId)
  if (!verifyResult.ok) {
    if (verifyResult.reason === 'rpc_error') {
      logger.error('REFUND', 'get_donations_by_email_verified failed', {
        error: verifyResult.message,
      })
      return { ok: false, error: 'serverError' }
    }
    return { ok: false, error: 'donationNotFound' }
  }

  const donation = verifyResult.donations.find((d) => d.donation_public_id === donationPublicId)
  if (!donation) return { ok: false, error: 'donationNotFound' }

  const status = donation.donation_status as DonationStatus
  if (status === NON_REFUNDABLE_COMPLETED) return { ok: false, error: 'cannotRefundCompleted' }
  if (isRefundInProgress(status)) return { ok: false, error: 'alreadyRefunding' }
  if (isPrePaymentStatus(status) || isFailedStatus(status)) {
    return { ok: false, error: 'cannotRefundPending' }
  }
  if (!canRequestRefund(status)) return { ok: false, error: 'invalidStatus' }

  // Offline donations (admin-entered, no gateway order) must stop here. Without
  // this guard they fall through to the WayForPay branch, which would call the
  // real refund API with a non-existent order reference and, on failure, flip
  // the order to 'refunding' — rolling back total_raised / current_units.
  if (isOfflineDonation(donation.payment_method)) {
    return { ok: false, error: 'offlineNotRefundable' }
  }

  // 易支付系的历史实例同样无法在线退款：商户密钥只有当前启用的那一套，
  // 旧平台既签不出有效请求、站点往往也已关停（如 2026-09 整站停运的 QmmPay）。
  if (isEPayDonation(donation.payment_method) && !isRefundableByEPay(donation.payment_method)) {
    return { ok: false, error: 'providerDiscontinued' }
  }

  const orderReference = donation.order_reference
  if (!orderReference) {
    logger.error('REFUND', 'Missing order_reference', { donationPublicId })
    return { ok: false, error: 'serverError' }
  }

  // All rows of the order (an order may contain several units / a tip row),
  // incl. PII fields for the emails — service client.
  const { data: orderDonations, error: orderError } = await getInternalClient()
    .from('donations')
    .select(
      'id, donation_public_id, amount, donation_status, donor_name, donor_email, locale, project_id'
    )
    .eq('order_reference', orderReference)

  if (orderError || !orderDonations || orderDonations.length === 0) {
    logger.error('REFUND', 'Failed to fetch order donations', {
      orderReference,
      error: orderError?.message,
    })
    return { ok: false, error: 'serverError' }
  }

  if (orderDonations.some((d) => isRefundInProgress(d.donation_status as DonationStatus))) {
    return { ok: false, error: 'alreadyRefunding' }
  }

  const refundableDonations = orderDonations.filter((d) =>
    canRequestRefund(d.donation_status as DonationStatus)
  )
  if (refundableDonations.length === 0) return { ok: false, error: 'cannotRefundCompleted' }

  const sum = (rows: OrderDonationRow[]) =>
    Math.round(rows.reduce((total, d) => total + Number(d.amount), 0) * 100) / 100

  return {
    ok: true,
    ctx: {
      orderReference,
      paymentMethod: donation.payment_method ?? '',
      currency: donation.currency || 'USD',
      orderDonations,
      refundableDonations,
      refundAmount: sum(refundableDonations),
      fullOrderAmount: sum(orderDonations),
    },
  }
}

/**
 * Request Refund — step 1 of 2.
 *
 * Checks ownership and eligibility, then emails a confirmation link to the
 * address on the donation. Nothing is refunded here: the donation ID is public,
 * so "email + ID" alone must not be able to move money.
 */
export async function requestRefund(data: {
  donationPublicId: string
  email: string
  locale?: string
}): Promise<{ success: true; status: 'confirmation_sent' } | { error: string }> {
  try {
    const validated = requestRefundSchema.parse(data)

    const ip = await getClientIP()
    if (
      !checkRateLimit(
        `refund-request:ip:${ip}`,
        REFUND_REQUEST_LIMIT_PER_IP.max,
        REFUND_REQUEST_LIMIT_PER_IP.windowMs
      )
    ) {
      return { error: 'rateLimited' }
    }

    const loaded = await loadRefundContext(validated.email, validated.donationPublicId)
    if (!loaded.ok) return { error: loaded.error }
    const { ctx } = loaded

    if (
      !checkRateLimit(
        `refund-request:order:${ctx.orderReference}`,
        REFUND_REQUEST_LIMIT_PER_ORDER.max,
        REFUND_REQUEST_LIMIT_PER_ORDER.windowMs
      )
    ) {
      return { error: 'rateLimited' }
    }

    const donor = ctx.refundableDonations[0]
    const locale: AppLocale = [data.locale, donor.locale].find(isAppLocale) ?? 'en'

    const token = createRefundToken({
      donationPublicId: validated.donationPublicId,
      email: validated.email,
      orderReference: ctx.orderReference,
    })
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || BASE_URL
    const confirmUrl = `${baseUrl}/${locale}/track-donation/confirm-refund?token=${encodeURIComponent(token)}`

    // Always to the address stored on the donation, never to user input
    await sendRefundConfirmationEmail({
      to: donor.donor_email,
      locale,
      donorName: donor.donor_name || '',
      donationIds: ctx.refundableDonations.map((d) => d.donation_public_id),
      refundAmount: ctx.refundAmount,
      currency: 'USD',
      confirmUrl,
      expiresInHours: REFUND_TOKEN_TTL_HOURS,
    })

    logger.info('REFUND', 'Refund confirmation email sent', {
      orderReference: ctx.orderReference,
      count: ctx.refundableDonations.length,
    })

    return { success: true, status: 'confirmation_sent' }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { error: 'validationError' }
    }
    logger.errorWithStack('REFUND', 'requestRefund failed', error)
    return { error: 'serverError' }
  }
}

type TokenCheck =
  | { ok: true; ctx: RefundContext }
  | { ok: false; error: RefundErrorCode | 'invalidRefundLink' | 'expiredRefundLink' }

async function loadContextFromToken(token: string): Promise<TokenCheck> {
  const verified = verifyRefundToken(token)
  if (!verified.ok) {
    return {
      ok: false,
      error: verified.reason === 'expired' ? 'expiredRefundLink' : 'invalidRefundLink',
    }
  }

  const { donationPublicId, email, orderReference } = verified.payload
  const loaded = await loadRefundContext(email, donationPublicId)
  if (!loaded.ok) return loaded
  if (loaded.ctx.orderReference !== orderReference) return { ok: false, error: 'invalidRefundLink' }
  return loaded
}

export interface RefundConfirmationSummary {
  donationIds: string[]
  refundAmount: number
  currency: string
  projectNames: I18nText[]
}

/**
 * What the confirmation page shows before the donor presses "confirm".
 * Read-only; the token is checked again by confirmRefund.
 */
export async function getRefundConfirmation(
  token: string
): Promise<{ summary: RefundConfirmationSummary } | { error: string }> {
  try {
    const checked = await loadContextFromToken(token)
    if (!checked.ok) return { error: checked.error }
    const { ctx } = checked

    const projectIds = [...new Set(ctx.refundableDonations.map((d) => d.project_id))]
    const { data: projects } = await getPublicClient()
      .from('projects')
      .select('id, project_name_i18n')
      .in('id', projectIds)

    return {
      summary: {
        donationIds: ctx.refundableDonations.map((d) => d.donation_public_id),
        refundAmount: ctx.refundAmount,
        currency: 'USD',
        projectNames: (projects ?? []).map((p) => p.project_name_i18n as I18nText),
      },
    }
  } catch (error) {
    logger.errorWithStack('REFUND', 'getRefundConfirmation failed', error)
    return { error: 'serverError' }
  }
}

/**
 * Confirm Refund — step 2 of 2: performs the refund the emailed link authorizes.
 *
 * Status transitions:
 * - rows are first claimed paid/confirmed/delivering → refunding with a
 *   conditional update; if another request got there first, nothing is sent
 *   to the gateway (prevents double refunds from concurrent confirmations)
 * - WayForPay "Refunded"/"Voided" → refunded, "RefundInProcessing" →
 *   refund_processing, "Declined" → rows go back to their original status
 * - EPay success → refunded; decline or error stays 'refunding' for manual handling
 * - NOWPayments → stays 'refunding' (crypto refunds are manual)
 */
export async function confirmRefund(data: { token: string }) {
  try {
    const ip = await getClientIP()
    if (
      !checkRateLimit(
        `refund-confirm:ip:${ip}`,
        REFUND_CONFIRM_LIMIT_PER_IP.max,
        REFUND_CONFIRM_LIMIT_PER_IP.windowMs
      )
    ) {
      return { error: 'rateLimited' }
    }

    const checked = await loadContextFromToken(data.token)
    if (!checked.ok) return { error: checked.error }

    return await executeRefund(checked.ctx)
  } catch (error) {
    logger.errorWithStack('REFUND', 'confirmRefund failed', error)
    return { error: 'serverError' }
  }
}

/** Put claimed rows back to the status each had before the claim. */
async function releaseClaim(rows: OrderDonationRow[]) {
  const supabase = getInternalClient()
  const byStatus = new Map<string, number[]>()
  for (const row of rows) {
    byStatus.set(row.donation_status, [...(byStatus.get(row.donation_status) ?? []), row.id])
  }
  for (const [status, ids] of byStatus) {
    const { error } = await supabase
      .from('donations')
      .update({ donation_status: status, updated_at: new Date().toISOString() })
      .in('id', ids)
      .eq('donation_status', 'refunding')
    if (error) {
      logger.error('REFUND', 'Failed to release refund claim - manual check needed', {
        ids,
        status,
        error: error.message,
      })
    }
  }
}

/**
 * Move claimed rows from 'refunding' to the gateway's result (never overwrites a webhook's write).
 * Returns how many rows this call moved, or null on a database error. 0 means the
 * gateway's webhook got there first — it has already emailed the donor.
 */
async function finalizeClaim(
  ids: number[],
  status: 'refunded' | 'refund_processing'
): Promise<number | null> {
  const { data, error } = await getInternalClient()
    .from('donations')
    .update({ donation_status: status, updated_at: new Date().toISOString() })
    .in('id', ids)
    .eq('donation_status', 'refunding')
    .select('id')
  if (error) {
    logger.error('REFUND', 'Failed to record refund result - rows stay refunding', {
      ids,
      status,
      error: error.message,
    })
    return null
  }
  return data?.length ?? 0
}

async function sendRefundedEmail(
  ctx: RefundContext,
  refundAmount: number,
  currency: string,
  fallbackLocale: AppLocale
) {
  try {
    const firstDonation = ctx.refundableDonations[0]
    const { data: project } = await getPublicClient()
      .from('projects')
      .select('project_name_i18n')
      .eq('id', firstDonation.project_id)
      .single()

    if (project && firstDonation.donor_email) {
      await sendRefundSuccessEmail({
        to: firstDonation.donor_email,
        donorName: firstDonation.donor_name || '',
        projectNameI18n: project.project_name_i18n as I18nText,
        donationIds: ctx.refundableDonations.map((d) => d.donation_public_id),
        refundAmount,
        currency,
        locale: (firstDonation.locale as AppLocale) || fallbackLocale,
      })
      logger.info('REFUND', 'Refund success email sent', { to: firstDonation.donor_email })
    }
  } catch (emailError) {
    logger.error('REFUND', 'Failed to send refund email', {
      error: emailError instanceof Error ? emailError.message : String(emailError),
    })
  }
}

async function executeRefund(ctx: RefundContext) {
  const supabase = getInternalClient()
  const { orderReference, paymentMethod, refundableDonations } = ctx
  const ids = refundableDonations.map((d) => d.id)

  // 1. Claim: only rows still refundable flip to 'refunding'. A concurrent
  //    confirmation (double click, two tabs) finds nothing left to claim.
  const { data: claimed, error: claimError } = await supabase
    .from('donations')
    .update({ donation_status: 'refunding', updated_at: new Date().toISOString() })
    .in('id', ids)
    .in('donation_status', REFUNDABLE_STATUSES)
    .select('id')

  if (claimError) {
    logger.error('REFUND', 'Failed to claim donations for refund', {
      orderReference,
      error: claimError.message,
    })
    return { error: 'serverError' }
  }

  if (!claimed || claimed.length !== ids.length) {
    const claimedIds = new Set((claimed ?? []).map((c) => c.id))
    await releaseClaim(refundableDonations.filter((d) => claimedIds.has(d.id)))
    logger.warn('REFUND', 'Order changed while claiming refund - aborted', {
      orderReference,
      expected: ids.length,
      claimed: claimed?.length ?? 0,
    })
    return { error: 'alreadyRefunding' }
  }

  const success = (status: DonationStatus) => ({
    success: true as const,
    status,
    affectedDonations: refundableDonations.length,
    totalAmount: ctx.refundAmount,
  })

  // 2a. NOWPayments (crypto): refunds are handled manually by an admin
  if (paymentMethod === 'NOWPayments') {
    logger.info('REFUND', 'NOWPayments donations marked for manual refund', {
      orderReference,
      count: ids.length,
    })
    return success('refunding')
  }

  // 2b. EPay (WeChat/Alipay): synchronous refund — no webhook, result is immediate
  if (isEPayDonation(paymentMethod)) {
    try {
      // Refund the CNY portion proportional to the refundable rows' USD share of
      // the full order; the authoritative CNY total comes from the platform.
      const refundRatio = ctx.fullOrderAmount > 0 ? ctx.refundAmount / ctx.fullOrderAmount : 1
      const refundResult = await processEPayRefund({ orderReference, refundRatio })

      if (refundResult.code !== 0) {
        // Rows stay 'refunding' as the manual-handling marker (docs/EPAY_INTEGRATION.md)
        logger.error('REFUND', 'EPay refund failed', {
          code: refundResult.code,
          msg: refundResult.msg,
          orderReference,
        })
        return { error: 'refundDeclined', message: refundResult.msg || 'Refund declined' }
      }

      const finalized = await finalizeClaim(ids, 'refunded')
      if (finalized === null) return { error: 'serverError' }

      logger.info('REFUND', 'EPay refund success', {
        count: ids.length,
        orderReference,
        refundNo: refundResult.refund_no,
      })
      if (finalized > 0) await sendRefundedEmail(ctx, refundResult.refundedCny, 'CNY', 'zh')
      return success('refunded')
    } catch (ePayError: unknown) {
      // Outcome unknown — rows stay 'refunding' for an admin to check on the platform
      logger.error('REFUND', 'EPay refund API error', {
        error: ePayError instanceof Error ? ePayError.message : String(ePayError),
        orderReference,
      })
      return {
        error: 'refundApiError',
        message: ePayError instanceof Error ? ePayError.message : 'Failed to process EPay refund',
      }
    }
  }

  // 2c. WayForPay (card)
  try {
    const wayforpayResponse = await processWayForPayRefund({
      orderReference,
      amount: ctx.refundAmount,
      currency: (ctx.currency as 'UAH' | 'USD' | 'EUR') || 'USD',
      comment: `Refund confirmed by donor via email (order: ${orderReference})`,
    })

    switch (wayforpayResponse.transactionStatus) {
      case 'Refunded':
      case 'Voided': {
        // Voided = pre-auth cancelled, treated as refunded
        const finalized = await finalizeClaim(ids, 'refunded')
        if (finalized === null) return { error: 'serverError' }
        // 0 rows: the 'Refunded' webhook arrived first and has already emailed the donor
        if (finalized > 0) {
          await sendRefundedEmail(ctx, ctx.refundAmount, ctx.currency || 'USD', 'en')
        }
        return success('refunded')
      }

      case 'RefundInProcessing':
        // The refund email follows when the webhook confirms 'Refunded'
        if ((await finalizeClaim(ids, 'refund_processing')) === null) {
          return { error: 'serverError' }
        }
        return success('refund_processing')

      case 'Declined':
        await releaseClaim(refundableDonations)
        return { error: 'refundDeclined', message: wayforpayResponse.reason }

      default:
        // Unknown outcome — keep 'refunding' so an admin follows up
        logger.warn('REFUND', 'Unknown WayForPay refund status', {
          status: wayforpayResponse.transactionStatus,
          orderReference,
        })
        return success('refunding')
    }
  } catch (wayforpayError: unknown) {
    // The request may or may not have reached WayForPay: rows stay 'refunding'
    // (a later 'Refunded' webhook moves them on; otherwise an admin follows up).
    logger.error('REFUND', 'WayForPay refund API error', {
      error: wayforpayError instanceof Error ? wayforpayError.message : String(wayforpayError),
      orderReference,
    })
    return {
      error: 'refundApiError',
      message:
        wayforpayError instanceof Error
          ? wayforpayError.message
          : 'Failed to process refund with payment provider',
    }
  }
}
