import { NextRequest, NextResponse } from 'next/server'

import { logger } from '@/lib/logger'
import { verifyEPaySignature } from '@/lib/payment/epay/crypto'
import { getEPayPid } from '@/lib/payment/epay/server'
import { settleEPayOrder } from '@/lib/payment/epay/settle'
import type { EPayWebhookParams } from '@/lib/payment/epay/types'

/**
 * EPay (易支付) Payment Webhook Handler
 *
 * Key differences from WayForPay/NOWPayments:
 *  - the platform sends a GET request (not POST)
 *  - Must return plain text "success" (not JSON)
 *  - Signature uses RSA SHA256WithRSA (not HMAC)
 *  - Only fires for TRADE_SUCCESS; no separate failure/expiry notifications
 *
 * Trust model: the signature only proves the platform sent the callback. The
 * platform key pair is shared by all merchants of an EPay instance, so the
 * callback must also name our pid, and the order is re-checked with our own
 * merchant key before anything is marked paid (see lib/payment/epay/settle.ts).
 *
 * Retry semantics: the platform re-sends until it reads "success". Callbacks that
 * are definitively not ours (bad signature, other merchant, unpaid order) answer
 * "success" so they stop; database or platform-query failures answer "fail" so a
 * real payment is not lost. The daily reconciliation cron is the backstop.
 */
function reply(body: 'success' | 'fail') {
  return new NextResponse(body, {
    status: body === 'success' ? 200 : 500,
    headers: { 'Content-Type': 'text/plain' },
  })
}

export async function GET(request: NextRequest) {
  const rawParams: Record<string, string> = {}
  request.nextUrl.searchParams.forEach((value, key) => {
    rawParams[key] = value
  })

  const params = rawParams as unknown as Partial<EPayWebhookParams>
  const orderReference = params.out_trade_no
  const tradeStatus = params.trade_status
  const receivedSign = params.sign

  logger.info('WEBHOOK:EPAY', 'Webhook received', {
    orderReference,
    tradeStatus,
    tradeNo: params.trade_no,
    money: params.money,
  })

  // Verify RSA signature over every param except sign / sign_type
  const paramsForVerify = { ...rawParams }
  delete paramsForVerify.sign

  if (!receivedSign || !verifyEPaySignature(paramsForVerify, receivedSign)) {
    logger.error('WEBHOOK:EPAY', 'Invalid signature', { orderReference })
    return reply('success')
  }

  if (tradeStatus !== 'TRADE_SUCCESS') {
    logger.info('WEBHOOK:EPAY', 'Non-success status, ignoring', { orderReference, tradeStatus })
    return reply('success')
  }

  if (!orderReference) {
    logger.error('WEBHOOK:EPAY', 'Missing out_trade_no')
    return reply('success')
  }

  let ourPid: number
  try {
    ourPid = getEPayPid()
  } catch (error) {
    logger.error('WEBHOOK:EPAY', 'EPAY_PID is not configured', {
      error: error instanceof Error ? error.message : String(error),
    })
    return reply('fail')
  }

  if (params.pid !== String(ourPid)) {
    logger.error('WEBHOOK:EPAY', 'Callback for another merchant', {
      orderReference,
      pid: params.pid,
    })
    return reply('success')
  }

  try {
    await settleEPayOrder(orderReference, { callbackMoney: params.money, source: 'webhook' })
    return reply('success')
  } catch (error) {
    logger.errorWithStack('WEBHOOK:EPAY', 'Settlement failed - asking platform to retry', error, {
      orderReference,
    })
    return reply('fail')
  }
}
