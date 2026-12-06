import { NextRequest, NextResponse } from 'next/server'

import { logger } from '@/lib/logger'
import { ACTIVE_EPAY_PROVIDER } from '@/lib/payment/epay/providers'
import { type EPaySettleOutcome, settleEPayOrder } from '@/lib/payment/epay/settle'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** How far back to look for orders whose callback may have been lost. */
const LOOKBACK_DAYS = 3
/** Upper bound on platform queries per run. */
const MAX_ORDERS = 100
/** Stop starting new queries after this long, leaving room for one in-flight request to time out. */
const TIME_BUDGET_MS = 40_000

/**
 * Daily EPay reconciliation (Vercel Cron, see vercel.json).
 *
 * EPay only calls back on success and never sends failure / expiry notices, so a
 * callback lost to an outage leaves a paid order pending — and the daily pg_cron
 * then flips it to failed. This job asks the platform about every recent unpaid
 * EPay order and settles the ones it reports as paid, through the same
 * query-verified path as the callback.
 *
 * Auth: Vercel sends `Authorization: Bearer $CRON_SECRET`. Without CRON_SECRET
 * configured the route refuses to run.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createServiceClient()
  const since = new Date(Date.now() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000).toISOString()

  const { data: rows, error } = await supabase
    .from('donations')
    .select('order_reference')
    .eq('payment_method', ACTIVE_EPAY_PROVIDER)
    .in('donation_status', ['pending', 'widget_load_failed', 'failed', 'expired'])
    .gte('donated_at', since)
    // Oldest first: they are about to leave the lookback window, newer ones get another run
    .order('donated_at', { ascending: true })
    .limit(MAX_ORDERS * 10)

  if (error) {
    logger.error('PAYMENT:EPAY', 'Reconciliation query failed', { error: error.message })
    return NextResponse.json({ error: 'Query failed' }, { status: 500 })
  }

  const orderReferences = [...new Set((rows ?? []).map((r) => r.order_reference))].slice(
    0,
    MAX_ORDERS
  )

  const outcomes: Partial<Record<EPaySettleOutcome | 'error', number>> = {}
  const settled: string[] = []
  const startedAt = Date.now()
  let checked = 0

  for (const orderReference of orderReferences) {
    if (Date.now() - startedAt > TIME_BUDGET_MS) {
      logger.warn('PAYMENT:EPAY', 'Reconciliation stopped at time budget', {
        checked,
        skipped: orderReferences.length - checked,
      })
      break
    }
    checked++
    try {
      const outcome = await settleEPayOrder(orderReference, { source: 'reconcile' })
      outcomes[outcome] = (outcomes[outcome] ?? 0) + 1
      if (outcome === 'paid') settled.push(orderReference)
    } catch (err) {
      outcomes.error = (outcomes.error ?? 0) + 1
      logger.error('PAYMENT:EPAY', 'Reconciliation failed for order', {
        orderReference,
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }

  // A settled order here means its callback never arrived — worth a look.
  if (settled.length > 0) {
    logger.warn('PAYMENT:EPAY', 'Reconciliation recovered paid orders', { settled })
  }
  logger.info('PAYMENT:EPAY', 'Reconciliation finished', { checked, outcomes })

  return NextResponse.json({ checked, outcomes, settled })
}
