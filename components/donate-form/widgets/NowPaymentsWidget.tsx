'use client'

import { useTranslations } from 'next-intl'
import { toDataURL } from 'qrcode'
import { useEffect, useMemo, useRef, useState } from 'react'

import GlobalLoadingSpinner from '@/components/layout/GlobalLoadingSpinner'
import { usePathname, useRouter } from '@/i18n/navigation'
import { type DonationStatus, PROCESSING_STATUSES, SUCCESS_STATUSES } from '@/lib/donation-status'
import { clientLogger } from '@/lib/logger-client'
import { formatCountdown } from '@/lib/payment/format-countdown'
import type { CreatePaymentResponse, NowPaymentsStatus } from '@/lib/payment/nowpayments/types'

import CryptoStatusIndicator from './CryptoStatusIndicator'

/** How often the donation row is re-read while the donor sends funds. */
const STATUS_POLL_INTERVAL_MS = 15_000

interface Props {
  paymentData: CreatePaymentResponse
  amount: number // Original USD amount
  locale: string
  onBack?: () => void
  onStatusChange?: (status: string) => void
}

// Copy button component
function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false)
  const t = useTranslations('nowpaymentsWidget')

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (err) {
      clientLogger.error('CLIPBOARD', 'Failed to copy', {
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }

  return (
    <button
      onClick={handleCopy}
      className="flex items-center gap-1.5 rounded-lg bg-emerald-100 px-3 py-1.5 text-sm font-medium text-emerald-700 transition-colors hover:bg-emerald-200"
    >
      {copied ? (
        <>
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          <span className="badge-text">{t('addressCopied')}</span>
        </>
      ) : (
        <>
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
            />
          </svg>
          <span className="badge-text">{label}</span>
        </>
      )}
    </button>
  )
}

export default function NowPaymentsWidget({
  paymentData,
  amount,
  locale,
  onBack,
  onStatusChange,
}: Props) {
  const t = useTranslations('nowpaymentsWidget')
  const router = useRouter()
  const pathname = usePathname()
  const [isNavigating, setIsNavigating] = useState(false)

  useEffect(() => {
    setIsNavigating(false)
  }, [pathname])

  const [currentStatus, setCurrentStatus] = useState<NowPaymentsStatus>(paymentData.payment_status)
  const [countdown, setCountdown] = useState<number | null>(null)
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)

  // NOWPayments echoes our order_id, which is the donation's order_reference.
  const orderReference = paymentData.order_id

  const goToStatusPage = () => {
    setIsNavigating(true)
    router.push(`/donate/success?order=${encodeURIComponent(orderReference)}`)
  }
  // The polling effect below must not restart on every render (the countdown
  // re-renders once a second), so it reaches the latest navigation callback via a ref.
  const goToStatusPageRef = useRef(goToStatusPage)
  goToStatusPageRef.current = goToStatusPage

  const expiresAt = useMemo(() => {
    const raw = paymentData.expiration_estimate_date || paymentData.valid_until
    if (!raw) return null
    const time = new Date(raw).getTime()
    return Number.isNaN(time) ? null : time
  }, [paymentData.expiration_estimate_date, paymentData.valid_until])

  // Countdown, derived from the expiry timestamp on every tick
  useEffect(() => {
    if (expiresAt === null) {
      setCountdown(null)
      return
    }

    let timer: ReturnType<typeof setInterval> | null = null
    const tick = () => {
      const remaining = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000))
      setCountdown(remaining)
      if (remaining === 0 && timer) clearInterval(timer)
    }
    tick()
    timer = setInterval(tick, 1000)
    return () => {
      if (timer) clearInterval(timer)
    }
  }, [expiresAt])

  // The countdown only ends the price quote: funds that are already on their way
  // (or arrive late) are still credited by the webhook, so keep watching after it.
  const isExpired = countdown === 0

  // Poll the donation row until the webhook marks it paid, then show the result page.
  useEffect(() => {
    if (!orderReference) return

    let stopped = false
    let inFlight: AbortController | null = null
    let timer: ReturnType<typeof setInterval> | null = null

    const poll = async () => {
      if (stopped || inFlight) return
      const controller = new AbortController()
      inFlight = controller
      try {
        const response = await fetch(`/api/donations/order/${encodeURIComponent(orderReference)}`, {
          signal: controller.signal,
          cache: 'no-store',
        })
        if (!response.ok) return
        const data: { donations?: { donation_status: DonationStatus }[] } = await response.json()
        const statuses = (data.donations ?? []).map((d) => d.donation_status)
        if (stopped || statuses.length === 0) return

        if (statuses.some((status) => SUCCESS_STATUSES.includes(status))) {
          stopped = true
          if (timer) clearInterval(timer)
          setCurrentStatus('finished')
          goToStatusPageRef.current()
          return
        }
        if (statuses.some((status) => PROCESSING_STATUSES.includes(status))) {
          setCurrentStatus('confirming')
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return
        clientLogger.warn('WIDGET:NOWPAYMENTS', 'Failed to poll donation status', {
          error: err instanceof Error ? err.message : String(err),
        })
      } finally {
        if (inFlight === controller) inFlight = null
      }
    }

    timer = setInterval(poll, STATUS_POLL_INTERVAL_MS)
    // Background tabs throttle timers; check right away when the donor comes back
    // from their wallet app.
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') poll()
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      stopped = true
      if (timer) clearInterval(timer)
      inFlight?.abort()
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [orderReference])

  // Notify parent of status changes
  useEffect(() => {
    if (onStatusChange) {
      onStatusChange(currentStatus)
    }
  }, [currentStatus, onStatusChange])

  // QR code is generated in the browser: a third-party QR service would see every
  // deposit address and could hand back a code for a different one.
  useEffect(() => {
    let cancelled = false
    setQrDataUrl(null)
    toDataURL(paymentData.pay_address, { width: 320, margin: 1 })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url)
      })
      .catch((err) => {
        clientLogger.error('WIDGET:NOWPAYMENTS', 'Failed to generate QR code', {
          error: err instanceof Error ? err.message : String(err),
        })
      })
    return () => {
      cancelled = true
    }
  }, [paymentData.pay_address])

  const backButton = onBack && (
    <button
      type="button"
      onClick={onBack}
      className="flex w-full items-center justify-center gap-2 rounded-lg border-2 border-gray-300 bg-white px-6 py-3 font-semibold text-gray-700 transition-all hover:border-gray-400 hover:bg-gray-50"
    >
      <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
      </svg>
      {t('backToEdit')}
    </button>
  )

  // Price quote expired: don't send the donor off to pay again — funds already sent
  // are still credited. Keep polling and point to the status page.
  if (isExpired) {
    return (
      <div className="space-y-6 p-6">
        <GlobalLoadingSpinner isLoading={isNavigating} />
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
            <svg
              className="h-8 w-8 text-amber-600"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <h2 className="mb-2 font-display text-xl font-bold text-gray-900">{t('expired')}</h2>
          <p className="text-sm text-gray-600">{t('expiredMessage')}</p>
        </div>

        <CryptoStatusIndicator status={currentStatus} />

        <button
          type="button"
          onClick={goToStatusPage}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-6 py-3 font-semibold text-white shadow-md transition-all hover:bg-emerald-700"
        >
          <span className="badge-text">{t('viewStatus')}</span>
        </button>

        {backButton}
      </div>
    )
  }

  return (
    <div className="space-y-5 p-6">
      <GlobalLoadingSpinner isLoading={isNavigating} />
      {/* Header */}
      <div className="text-center">
        <h2 className="mb-1 font-display text-xl font-bold text-gray-900">{t('title')}</h2>
        <p className="text-sm text-gray-600">{t('subtitle')}</p>
      </div>

      {/* Amount Display */}
      <div className="rounded-lg border border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50 p-4">
        <div className="space-y-2 text-center">
          <p className="text-sm text-gray-600">{t('sendExactAmount')}</p>
          <p className="font-data text-2xl font-bold text-emerald-600">
            {paymentData.pay_amount} {paymentData.pay_currency.toUpperCase()}
          </p>
          <p className="text-sm text-gray-500">≈ ${amount.toFixed(2)} USD</p>
        </div>
      </div>

      {/* Wallet Address */}
      <div className="space-y-2">
        <p className="text-sm font-medium text-gray-700">{t('toAddress')}</p>
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
          <p className="mb-2 break-all font-data text-sm text-gray-800">
            {paymentData.pay_address}
          </p>
          <CopyButton text={paymentData.pay_address} label={t('copyAddress')} />
        </div>
      </div>

      {/* QR Code */}
      {qrDataUrl && (
        <div className="space-y-2 text-center">
          <p className="text-sm font-medium text-gray-700">{t('scanQrCode')}</p>
          <div className="inline-block rounded-lg border border-gray-200 bg-white p-3 shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element -- 本地生成的 data URL，无 next/image 优化收益 */}
            <img
              src={qrDataUrl}
              alt={t('qrCodeAlt')}
              width={160}
              height={160}
              className="mx-auto"
            />
          </div>
        </div>
      )}

      {/* Status Indicator */}
      <CryptoStatusIndicator status={currentStatus} />

      {/* Countdown Timer */}
      {countdown !== null && countdown > 0 && (
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-center">
          <p className="mb-1 text-xs text-gray-500">{t('expiresIn')}</p>
          <p className="font-data text-lg font-bold text-gray-700">{formatCountdown(countdown)}</p>
        </div>
      )}

      {/* Estimated Time */}
      <p className="text-center text-sm text-gray-500">{t('estimatedTime')}</p>

      {/* Warning Box */}
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
        <div className="flex gap-3">
          <svg
            className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-600"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
          <div className="text-sm text-amber-800">
            <p className="mb-1 font-medium">{t('warning.title')}</p>
            <ul className="list-inside list-disc space-y-0.5 text-amber-700">
              <li>{t('warning.exactAmount')}</li>
              <li>{t('warning.singleTransaction')}</li>
              <li>{t('warning.correctNetwork')}</li>
              <li>{t('warning.noRefund')}</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Back Button */}
      {backButton}

      {/* Security Notice */}
      <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
        <div className="flex gap-3">
          <svg
            className="mt-0.5 h-5 w-5 flex-shrink-0 text-gray-600"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
            />
          </svg>
          <div className="text-sm text-gray-700">
            <p className="mb-1 font-medium">{t('securePayment.title')}</p>
            <p className="text-gray-600">{t('securePayment.description')}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
