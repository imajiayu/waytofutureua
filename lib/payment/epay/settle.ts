import { after } from 'next/server'

import {
  type DonationStatus,
  PAYMENT_SUCCESS_WEBHOOK_SOURCE_STATUSES,
  sumOrderAmount,
} from '@/lib/donation-status'
import { sendPaymentSuccessEmail } from '@/lib/email'
import { buildPaymentSuccessPayload } from '@/lib/email/build-webhook-payload'
import { logger } from '@/lib/logger'
import { isEPayDonation } from '@/lib/payment-method'
import { createServiceClient } from '@/lib/supabase/server'

import { ACTIVE_EPAY_PROVIDER } from './providers'
import { queryEPayOrder, usdToCny } from './server'
import { EPAY_ORDER_STATUS } from './types'

export type EPaySettleOutcome =
  | 'paid'
  | 'already_settled'
  | 'not_found'
  | 'not_epay'
  | 'inactive_provider'
  | 'not_paid_on_platform'
  | 'money_mismatch'

/**
 * Mark an EPay order paid — but only after asking the platform ourselves.
 *
 * A callback's RSA signature proves the *platform* sent it, not that it is about
 * *our* merchant's order: the platform key pair is shared by every merchant on an
 * EPay instance, so another merchant can create an order with one of our
 * out_trade_no values, pay a few fen, point notify_url at us, and receive a
 * correctly signed TRADE_SUCCESS. The order query is signed with our merchant key
 * and only ever returns our own order, so its status and money are authoritative.
 *
 * Shared by the callback route and the daily reconciliation cron (lost callbacks).
 * Throws on database / network errors so the caller can ask for a retry.
 */
export async function settleEPayOrder(
  orderReference: string,
  opts: { callbackMoney?: string; source: 'webhook' | 'reconcile' }
): Promise<EPaySettleOutcome> {
  const category = opts.source === 'webhook' ? 'WEBHOOK:EPAY' : 'PAYMENT:EPAY'
  const supabase = createServiceClient()

  const { data: donations, error: fetchError } = await supabase
    .from('donations')
    .select('donation_status, payment_method, amount')
    .eq('order_reference', orderReference)

  if (fetchError) throw new Error(`Donation lookup failed: ${fetchError.message}`)

  if (!donations || donations.length === 0) {
    logger.warn(category, 'Order not found', { orderReference })
    return 'not_found'
  }

  if (!donations.some((d) => isEPayDonation(d.payment_method))) {
    logger.warn(category, 'Not an EPay order', { orderReference })
    return 'not_epay'
  }

  // Only the active instance can be queried (we hold no keys for retired ones).
  if (!donations.some((d) => d.payment_method === ACTIVE_EPAY_PROVIDER)) {
    logger.warn(category, 'Order belongs to an inactive EPay provider', {
      orderReference,
      paymentMethod: donations[0].payment_method,
    })
    return 'inactive_provider'
  }

  const updatable = donations.filter((d) =>
    PAYMENT_SUCCESS_WEBHOOK_SOURCE_STATUSES.includes(d.donation_status as DonationStatus)
  )
  if (updatable.length === 0) {
    logger.info(category, 'No donations in transitionable state', {
      orderReference,
      currentStatuses: donations.map((d) => d.donation_status),
    })
    return 'already_settled'
  }

  const order = await queryEPayOrder(orderReference)

  // code ≠ 0 is an error from the query API itself. On a callback that already passed
  // the signature and merchant-id checks, for an order we hold, it is most likely
  // transient (platform busy, rate limited): throw so the callback asks for a retry
  // rather than leaving a paid order pending until the next reconciliation. During
  // reconciliation it is routine — an order that never reached the platform reads as
  // "does not exist" — and falls through to not_paid_on_platform below.
  if (order.code !== 0 && opts.source === 'webhook') {
    throw new Error(`EPay order query failed: code ${order.code} ${order.msg ?? ''}`.trim())
  }

  if (
    order.code !== 0 ||
    order.status !== EPAY_ORDER_STATUS.PAID ||
    (order.out_trade_no && order.out_trade_no !== orderReference)
  ) {
    // For a callback this means it was not about our paid order — never retry it.
    // During reconciliation it is the normal case for abandoned payments.
    const context = { orderReference, code: order.code, status: order.status, msg: order.msg }
    if (opts.source === 'webhook') {
      logger.error(category, 'Callback for an order the platform does not report as paid', context)
    } else {
      logger.debug(category, 'Order not paid on platform', context)
    }
    return 'not_paid_on_platform'
  }

  const platformMoney = parseFloat(order.money || '')
  if (
    opts.callbackMoney !== undefined &&
    !(Math.abs(parseFloat(opts.callbackMoney) - platformMoney) <= 0.01)
  ) {
    logger.error(category, 'Callback money differs from platform order', {
      orderReference,
      callbackMoney: opts.callbackMoney,
      platformMoney: order.money,
    })
    return 'money_mismatch'
  }

  // The CNY amount was computed at creation time with the then-current rate, so a
  // drift here is expected after a rate change — log it for reconciliation only.
  const expectedCny = parseFloat(usdToCny(sumOrderAmount(donations)))
  if (!(Math.abs(expectedCny - platformMoney) <= Math.max(0.01, expectedCny * 0.02))) {
    logger.warn(category, 'Paid CNY differs from current USD conversion', {
      orderReference,
      expectedCny,
      platformMoney,
    })
  }

  const { data: updatedDonations, error: updateError } = await supabase
    .from('donations')
    .update({ donation_status: 'paid', updated_at: new Date().toISOString() })
    .eq('order_reference', orderReference)
    .in('donation_status', PAYMENT_SUCCESS_WEBHOOK_SOURCE_STATUSES)
    .select('project_id, donation_public_id, donor_email, donor_name, locale, amount')

  if (updateError) throw new Error(`Status update failed: ${updateError.message}`)

  logger.info(category, 'Donations updated to paid', {
    orderReference,
    count: updatedDonations?.length ?? 0,
    fromStatuses: updatable.map((d) => d.donation_status),
  })

  if (updatedDonations && updatedDonations.length > 0) {
    after(async () => {
      try {
        // donations.amount is stored in USD; only the charge itself is in RMB
        const payload = await buildPaymentSuccessPayload(supabase, updatedDonations, 'USD')
        if (payload) {
          await sendPaymentSuccessEmail(payload)
          logger.info(category, 'Confirmation email sent', { orderReference, to: payload.to })
        }
      } catch (emailError) {
        logger.error(category, 'Email send failed', {
          orderReference,
          error: emailError instanceof Error ? emailError.message : String(emailError),
        })
      }
    })
  }

  return 'paid'
}
