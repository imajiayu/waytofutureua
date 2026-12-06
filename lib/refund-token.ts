import { createHmac, timingSafeEqual } from 'crypto'

/**
 * Signed, stateless refund-confirmation tokens (server only).
 *
 * A refund used to be triggered by "email + donation ID" alone. The donation ID is
 * printed on the public donation list, so anyone who knew a donor's address could
 * refund their gift. Now `requestRefund` only mails a link carrying this token to
 * the address on the donation, and `confirmRefund` acts on the token — so only
 * whoever controls that mailbox can complete a refund.
 *
 * Replays are harmless: once the order is refunding/refunded the eligibility
 * check rejects it. Rotating the secret invalidates outstanding links.
 */

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000
export const REFUND_TOKEN_TTL_HOURS = TOKEN_TTL_MS / (60 * 60 * 1000)

export interface RefundTokenPayload {
  /** donation_public_id the request was made with */
  donationPublicId: string
  /** donor email, lower-cased */
  email: string
  /** order the refund applies to */
  orderReference: string
  /** expiry, ms since epoch */
  expiresAt: number
}

interface WirePayload {
  d: string
  e: string
  o: string
  x: number
}

function signingKey(): Buffer {
  // Derived rather than a new env var: one less secret to configure per environment.
  const base = process.env.REFUND_TOKEN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!base) throw new Error('No secret configured for refund tokens')
  return createHmac('sha256', base).update('refund-confirmation-v1').digest()
}

function sign(data: string): Buffer {
  return createHmac('sha256', signingKey()).update(data).digest()
}

export function createRefundToken(input: {
  donationPublicId: string
  email: string
  orderReference: string
}): string {
  const payload: WirePayload = {
    d: input.donationPublicId,
    e: input.email.trim().toLowerCase(),
    o: input.orderReference,
    x: Date.now() + TOKEN_TTL_MS,
  }
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${data}.${sign(data).toString('base64url')}`
}

export type RefundTokenResult =
  | { ok: true; payload: RefundTokenPayload }
  | { ok: false; reason: 'invalid' | 'expired' }

export function verifyRefundToken(token: unknown): RefundTokenResult {
  if (typeof token !== 'string' || token.length > 2048) return { ok: false, reason: 'invalid' }

  const [data, signature, ...rest] = token.split('.')
  if (!data || !signature || rest.length > 0) return { ok: false, reason: 'invalid' }

  const expected = sign(data)
  const received = Buffer.from(signature, 'base64url')
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return { ok: false, reason: 'invalid' }
  }

  let wire: WirePayload
  try {
    wire = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'))
  } catch {
    return { ok: false, reason: 'invalid' }
  }

  if (
    typeof wire?.d !== 'string' ||
    typeof wire.e !== 'string' ||
    typeof wire.o !== 'string' ||
    typeof wire.x !== 'number'
  ) {
    return { ok: false, reason: 'invalid' }
  }

  if (Date.now() > wire.x) return { ok: false, reason: 'expired' }

  return {
    ok: true,
    payload: {
      donationPublicId: wire.d,
      email: wire.e,
      orderReference: wire.o,
      expiresAt: wire.x,
    },
  }
}
