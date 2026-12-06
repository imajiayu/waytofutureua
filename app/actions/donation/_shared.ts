import { getTranslatedText } from '@/lib/i18n-utils'
import { logger } from '@/lib/logger'
import {
  getSupportedPaymentMethods,
  type OnlinePaymentMethod,
  type PaymentMethod,
} from '@/lib/payment-method'
import { getInternalClient } from '@/lib/supabase/action-clients'
import { generateUniquePublicIds } from '@/lib/supabase/donation-public-ids'
import { getProjectStats } from '@/lib/supabase/queries'
import { donationFormSchema } from '@/lib/validations'
import type { AppLocale, DonationStatus, ProjectStats } from '@/types'

/**
 * Shared infrastructure for donation creation Server Actions.
 *
 * Both `createWayForPayDonation` and `createNowPaymentsDonation` share the
 * same pre-payment pipeline: validation → project lookup → amount calculation
 * → limit checks → orderReference generation → DB pending records insert.
 * The only divergence is which payment provider is invoked between
 * "context prepared" and "records inserted" — that lives in the caller.
 *
 * Hard requirements (preserved verbatim from the inline implementations):
 *   - error code strings are part of the public Server Action contract; do not rename
 *   - orderReference format `DONATE-${project.id}-${timestamp}-${randomSuffix}` is byte-equal
 *   - donation row field set + values are byte-equal per provider
 *   - `generate_donation_public_id` RPC is called once per row (aggregated=1, units=quantity, +1 for tip)
 *   - the $10,000 transaction cap is the only place this limit is enforced
 *
 * Pending rows are written with the service-role client. Clients have no INSERT
 * on `donations` (migration 20261206150000): the old anon policy let anyone pick
 * donor_email / donation_public_id / order_reference and forge rows, so every
 * field must come from this validated pipeline.
 */

// ============================================================
// Input / Output types
// ============================================================

export interface DonationCreationInput {
  project_id: number
  quantity: number
  amount?: number
  donor_name: string
  donor_email: string
  donor_message?: string
  contact_telegram?: string
  contact_whatsapp?: string
  tip_amount?: number
  locale: AppLocale
}

export interface DonationCreationContext {
  /** zod-validated input */
  validated: ReturnType<typeof donationFormSchema.parse>
  project: ProjectStats
  unitPrice: number
  /** project portion only (no tip) */
  projectAmount: number
  /** project + tip */
  totalAmount: number
  /** localized unit name (used in error messages and metadata) */
  unitName: string
  /** localized project name (used in payment params + metadata) */
  projectName: string
  orderReference: string
  allProjectsStats: ProjectStats[]
}

export type DonationCreationError =
  | {
      error: 'quantity_exceeded'
      remainingUnits: number
      unitName: string
      allProjectsStats: ProjectStats[]
    }
  | {
      error: 'amount_limit_exceeded'
      maxQuantity: number
      unitName: string
      allProjectsStats: ProjectStats[]
    }
  | { error: 'project_not_found'; allProjectsStats: ProjectStats[] }
  | { error: 'project_not_active'; allProjectsStats: ProjectStats[] }
  | { error: 'payment_method_not_supported'; allProjectsStats: ProjectStats[] }
  | { error: 'server_error' }

// ============================================================
// Error factories (V2-F-5: previously inline in donation.ts)
// ============================================================

export function createQuantityExceededError(
  remainingUnits: number,
  unitName: string,
  allProjectsStats: ProjectStats[]
): DonationCreationError {
  return {
    error: 'quantity_exceeded',
    remainingUnits,
    unitName,
    allProjectsStats,
  }
}

export function createAmountLimitExceededError(
  maxQuantity: number,
  unitName: string,
  allProjectsStats: ProjectStats[]
): DonationCreationError {
  return {
    error: 'amount_limit_exceeded',
    maxQuantity,
    unitName,
    allProjectsStats,
  }
}

// ============================================================
// Pre-payment pipeline
// ============================================================

function roundCents(value: number): number {
  return Math.round(value * 100) / 100
}

/**
 * Run validation + project checks + amount calculation + limit enforcement,
 * generate the orderReference, and resolve localized strings.
 *
 * Mirrors the verbatim block previously inlined at the top of both
 * createWayForPayDonation and createNowPaymentsDonation.
 */
export async function prepareDonationContext(
  input: DonationCreationInput,
  method: PaymentMethod
): Promise<{ ok: true; ctx: DonationCreationContext } | { ok: false; err: DonationCreationError }> {
  // Validate input
  const validated = donationFormSchema.parse(input)

  // Get all projects stats (includes the specific project we need)
  const allProjectsStats = (await getProjectStats()) as ProjectStats[]
  const project = allProjectsStats.find((p) => p.id === validated.project_id)

  if (!project) {
    return { ok: false, err: { error: 'project_not_found', allProjectsStats } }
  }

  if (project.status !== 'active') {
    return { ok: false, err: { error: 'project_not_active', allProjectsStats } }
  }

  // The form only offers enabled methods, but the page may be stale or the action called directly.
  if (!getSupportedPaymentMethods(project.supported_payment_methods).includes(method)) {
    return { ok: false, err: { error: 'payment_method_not_supported', allProjectsStats } }
  }

  // Localized unit name for error messages.
  // Aggregated projects don't have a meaningful unit — donations are amount-based,
  // so unit name is always 'USD' (matches the hardcoded substitution in error paths below).
  const unitName = project.aggregate_donations
    ? 'USD'
    : getTranslatedText(project.unit_name_i18n, validated.locale as AppLocale)

  // Calculate project amount based on project type
  const unitPrice = project.unit_price ?? 0
  let projectAmount: number

  if (project.aggregate_donations) {
    // Aggregated projects: use the amount passed from the frontend, rounded to cents
    // so the stored row and the gateway charge are the same number (0.001 would
    // otherwise round the charge to 0.00 while the row keeps 0.001).
    projectAmount = roundCents(validated.amount ?? 0)
    if (projectAmount < 0.01) {
      return { ok: false, err: { error: 'server_error' } }
    }
  } else {
    // Non-aggregated projects: Calculate from unit_price * quantity
    if (unitPrice <= 0) {
      logger.error('DONATION', 'Project has no unit price configured', { projectId: project.id })
      return { ok: false, err: { error: 'server_error' } }
    }
    projectAmount = roundCents(unitPrice * validated.quantity)
  }

  // Tips under one cent are dropped rather than written as a 0.00x row.
  const tipAmount = roundCents(validated.tip_amount ?? 0)
  validated.tip_amount = tipAmount >= 0.01 ? tipAmount : undefined

  // Check limits for non-long-term projects (target-based limits only)
  if (!project.is_long_term) {
    if (project.aggregate_donations) {
      // For aggregated projects: target_units represents target amount (not units)
      // Check if donation amount exceeds remaining target
      const targetAmount = project.target_units || 0
      const currentAmount = project.total_raised || 0
      const remainingAmount = targetAmount - currentAmount

      if (projectAmount > remainingAmount) {
        return {
          ok: false,
          err: createAmountLimitExceededError(
            Math.floor(remainingAmount), // Use maxQuantity to pass remaining amount
            'USD', // For aggregated projects, unit is currency
            allProjectsStats
          ),
        }
      }
    } else {
      // For non-aggregated projects: check quantity limits
      const remainingUnits = (project.target_units || 0) - (project.current_units || 0)
      if (validated.quantity > remainingUnits) {
        return {
          ok: false,
          err: createQuantityExceededError(remainingUnits, unitName, allProjectsStats),
        }
      }
    }
  }

  // Round to cents: the sum is raw float arithmetic that can drift
  // (e.g. 0.1 * 3 = 0.30000000000000004). Rounding keeps imprecise amounts from
  // reaching the payment gateways and the DB.
  const totalAmount = roundCents(projectAmount + (validated.tip_amount || 0))

  // =====================================================
  // CRITICAL: Check total amount limit for ALL projects
  // Maximum $10,000 per transaction (RLS policy limit)
  // This is the ONLY place where we check the $10,000 limit
  // (Long-term, non-long-term, aggregated, non-aggregated)
  // =====================================================
  if (totalAmount > 10000) {
    // Calculate max allowed based on project type
    if (project.aggregate_donations) {
      // Aggregated: return max amount directly (in USD)
      return { ok: false, err: createAmountLimitExceededError(10000, 'USD', allProjectsStats) }
    } else {
      // Non-aggregated: calculate max units based on unit price
      const maxQuantity = Math.floor(10000 / unitPrice)
      return {
        ok: false,
        err: createAmountLimitExceededError(maxQuantity, unitName, allProjectsStats),
      }
    }
  }

  // Generate unique order reference with random suffix to prevent duplicates
  const timestamp = Date.now()
  const randomSuffix = Math.random().toString(36).substring(2, 8).toUpperCase()
  const orderReference = `DONATE-${project.id}-${timestamp}-${randomSuffix}`

  // Get localized project name (used by payment params + metadata)
  const projectName = getTranslatedText(project.project_name_i18n, validated.locale as AppLocale)

  return {
    ok: true,
    ctx: {
      validated,
      project,
      unitPrice,
      projectAmount,
      totalAmount,
      unitName,
      projectName,
      orderReference,
      allProjectsStats,
    },
  }
}

// ============================================================
// DB writes
// ============================================================

// Values live in lib/payment-method.ts alongside the offline label so the set of
// donations.payment_method values has one home. Deliberately the *online* union:
// this path must never write the offline marker.
type PaymentMethodLabel = OnlinePaymentMethod

/**
 * Insert pending donation rows for the given context, mirroring the verbatim
 * insert block previously inlined in both donation creation actions.
 *
 * Row counts:
 *   - aggregated:        1 row at projectAmount
 *   - non-aggregated:    one row per unit at unitPrice
 *   - + 1 row for tip   when tip_amount > 0  (always project_id=0)
 */
export async function insertPendingDonations(
  ctx: DonationCreationContext,
  paymentMethod: PaymentMethodLabel
): Promise<void> {
  const { validated, project, unitPrice, projectAmount, orderReference } = ctx
  const supabase = getInternalClient()

  const baseRecord = {
    order_reference: orderReference,
    donor_name: validated.donor_name,
    donor_email: validated.donor_email,
    donor_message: validated.donor_message || null,
    contact_telegram: validated.contact_telegram || null,
    contact_whatsapp: validated.contact_whatsapp || null,
    currency: 'USD',
    payment_method: paymentMethod,
    donation_status: 'pending' as DonationStatus,
    locale: validated.locale,
  }

  // Ids generated in this batch, shared across the project rows and the tip row
  const seenIds = new Set<string>()

  // Main project donation records:
  //   aggregated     -> 1 row carrying the project amount (tip excluded)
  //   non-aggregated -> one row per unit at unit_price
  const rowCount = project.aggregate_donations ? 1 : validated.quantity
  const rowAmount = project.aggregate_donations ? projectAmount : unitPrice
  const projectIds = await generateUniquePublicIds(
    supabase,
    validated.project_id,
    rowCount,
    seenIds
  )
  const donationRecords = projectIds.map((donationPublicId) => ({
    ...baseRecord,
    donation_public_id: donationPublicId,
    project_id: validated.project_id,
    amount: rowAmount,
  }))

  // Tip donation for project 0 (if provided) — same order reference, one aggregated row
  if (validated.tip_amount && validated.tip_amount > 0) {
    const [tipDonationId] = await generateUniquePublicIds(supabase, 0, 1, seenIds)
    donationRecords.push({
      ...baseRecord,
      donation_public_id: tipDonationId,
      project_id: 0, // Project 0 = Rehabilitation Center Support
      amount: validated.tip_amount,
    })
  }

  // Batch insert all pending donation records
  const { error: dbError } = await supabase.from('donations').insert(donationRecords)

  if (dbError) {
    logger.error('DONATION', 'Failed to create pending donations', { error: dbError.message })
    throw new Error(`Failed to create pending donations: ${dbError.message}`)
  }

  // Log message intentionally tracks the previous per-action wording:
  // the WayForPay path used a bare "Pending records created", every other
  // gateway appends its own name. Derived from paymentMethod rather than
  // enumerated, because EPay instance names are configuration (see
  // lib/payment/epay/providers.ts) and would otherwise drift out of this list.
  const logSuffix = paymentMethod === 'WayForPay' ? '' : ` (${paymentMethod})`
  logger.info('DONATION', `Pending records created${logSuffix}`, {
    count: donationRecords.length,
    orderReference,
  })
}
