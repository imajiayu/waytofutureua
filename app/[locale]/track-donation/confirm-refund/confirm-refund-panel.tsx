'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { confirmRefund, type RefundConfirmationSummary } from '@/app/actions/track-donation'
import { AlertTriangleIcon, CheckCircle2Icon } from '@/components/icons'
import { Link } from '@/i18n/navigation'
import { getTranslatedText } from '@/lib/i18n-utils'
import { clientLogger } from '@/lib/logger-client'
import type { AppLocale } from '@/types'

type ResultStatus = 'refunded' | 'refund_processing' | 'refunding'

interface Props {
  token: string
  locale: string
  summary: RefundConfirmationSummary | null
  loadError: string | null
}

export default function ConfirmRefundPanel({ token, locale, summary, loadError }: Props) {
  const t = useTranslations('trackDonation')
  const [submitting, setSubmitting] = useState(false)
  const [resultStatus, setResultStatus] = useState<ResultStatus | null>(null)
  const [error, setError] = useState<string | null>(loadError)

  async function handleConfirm() {
    setSubmitting(true)
    setError(null)
    try {
      const result = await confirmRefund({ token })
      if ('success' in result && result.success) {
        setResultStatus(result.status as ResultStatus)
      } else if ('error' in result && result.error) {
        setError(result.error)
      }
    } catch (err) {
      clientLogger.error('API', 'Refund confirmation failed', {
        error: err instanceof Error ? err.message : String(err),
      })
      setError('serverError')
    } finally {
      setSubmitting(false)
    }
  }

  const done = resultStatus !== null

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="mb-6 flex items-start gap-4">
        <div
          className={`flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full ${
            done ? 'bg-life-100' : 'bg-orange-100'
          }`}
        >
          {done ? (
            <CheckCircle2Icon className="h-6 w-6 text-life-700" />
          ) : (
            <AlertTriangleIcon className="h-6 w-6 text-orange-600" />
          )}
        </div>
        <div>
          <h1 className="mb-2 font-display text-2xl font-bold text-gray-900">
            {done ? t(`confirmRefund.result.${resultStatus}`) : t('confirmRefund.title')}
          </h1>
          {!done && summary && (
            <p className="text-sm text-gray-600">{t('confirmRefund.description')}</p>
          )}
        </div>
      </div>

      {summary && !done && (
        <dl className="mb-6 divide-y divide-gray-100 border-y border-gray-100 text-sm">
          {summary.projectNames.length > 0 && (
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-gray-500">{t('confirmRefund.projects')}</dt>
              <dd className="text-right text-gray-900">
                {summary.projectNames.map((name, i) => (
                  <div key={i}>{getTranslatedText(name, locale as AppLocale)}</div>
                ))}
              </dd>
            </div>
          )}
          <div className="flex justify-between gap-4 py-3">
            <dt className="text-gray-500">{t('confirmRefund.donationIds')}</dt>
            <dd className="text-right font-mono text-gray-900">
              {summary.donationIds.map((id) => (
                <div key={id}>{id}</div>
              ))}
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-3">
            <dt className="text-gray-500">{t('confirmRefund.amount')}</dt>
            <dd className="font-semibold text-gray-900">
              {summary.currency} {summary.refundAmount.toFixed(2)}
            </dd>
          </div>
        </dl>
      )}

      {done && (
        <p className="mb-6 text-sm text-gray-600">
          {t(`confirmRefund.resultDetail.${resultStatus}`)}
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          <span className="shrink-0">✕</span>
          {t(`errors.${error}`)}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {summary && !done && (
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className="flex items-center gap-2 rounded-lg bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && (
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
            )}
            <span className="badge-text">
              {submitting ? t('form.processing') : t('confirmRefund.confirm')}
            </span>
          </button>
        )}
        <Link
          href="/track-donation"
          className="rounded-lg border-2 border-gray-300 px-5 py-2 text-sm font-semibold text-gray-700 transition-colors hover:border-ukraine-blue-300 hover:bg-ukraine-blue-50"
        >
          <span className="badge-text">{t('confirmRefund.backToTrack')}</span>
        </Link>
      </div>
    </div>
  )
}
