/**
 * Clamp a raw input string to [min, max], round to 1 decimal, fall back when out of range.
 * Extracted verbatim from DonationFormCard so the validation behavior stays identical.
 */
export function clampAmount(
  raw: string,
  min: number,
  max: number,
  fallback: number
): { value: number; wasInvalid: boolean } {
  const num = parseFloat(raw)
  const outOfRange = isNaN(num) || num < min || num > max
  const value = isNaN(num) || num < min ? fallback : num > max ? max : Math.round(num * 10) / 10
  return { value, wasInvalid: outOfRange }
}

/**
 * Same pattern as zod 3's `z.string().email()`, which `donationFormSchema` runs on
 * the server. Copied rather than imported to keep zod out of the donate page bundle.
 * Anything looser lets an address through that the server action then rejects as a
 * generic `server_error` (e.g. `a..b@x.com`, `a%b@x.com`, `a@x..com`).
 */
const EMAIL_PATTERN =
  /^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9-]*\.)+[A-Z]{2,}$/i

export function isValidDonorEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email)
}

/**
 * Payment-provider redirect targets are only followed when they are absolute https URLs.
 * Anything else (a QR payload, a relative path, `javascript:`) is treated as a failed
 * payment creation instead of being handed to `window.location`.
 */
export function isHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}
