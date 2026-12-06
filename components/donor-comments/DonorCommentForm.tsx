'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'

import { submitDonorComment } from '@/app/actions/donor-comments'
import { useRouter } from '@/i18n/navigation'
import {
  DONOR_COMMENT_CONTENT_MAX,
  DONOR_COMMENT_NAME_MAX,
  DONOR_COMMENT_PREFILL_KEY,
  type DonorCommentErrorCode,
  type DonorCommentPrefill,
} from '@/lib/donor-comments'
import { clientLogger } from '@/lib/logger-client'

const INPUT_CLASS =
  'w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 outline-none transition-colors placeholder:text-gray-400 focus:border-ukraine-blue-500 focus:ring-1 focus:ring-ukraine-blue-500'
const LABEL_CLASS = 'mb-1 block text-sm font-medium text-gray-700'

/** 读取追踪页写入的预填数据（只用一次，读完即删） */
function readPrefill(): DonorCommentPrefill | null {
  try {
    const raw = sessionStorage.getItem(DONOR_COMMENT_PREFILL_KEY)
    if (!raw) return null
    sessionStorage.removeItem(DONOR_COMMENT_PREFILL_KEY)
    const parsed = JSON.parse(raw) as Partial<DonorCommentPrefill>
    if (typeof parsed.email !== 'string' || typeof parsed.donationId !== 'string') return null
    return { email: parsed.email, donationId: parsed.donationId }
  } catch {
    return null
  }
}

export default function DonorCommentForm() {
  const t = useTranslations('donorComments')
  const router = useRouter()

  const [email, setEmail] = useState('')
  const [donationId, setDonationId] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [content, setContent] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorCode, setErrorCode] = useState<DonorCommentErrorCode | null>(null)
  const [posted, setPosted] = useState(false)

  useEffect(() => {
    const prefill = readPrefill()
    if (prefill) {
      setEmail(prefill.email)
      setDonationId(prefill.donationId)
    }
  }, [])

  function clearStatus() {
    if (errorCode) setErrorCode(null)
    if (posted) setPosted(false)
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (submitting) return

    setSubmitting(true)
    setErrorCode(null)
    setPosted(false)

    try {
      const result = await submitDonorComment({ email, donationId, displayName, content })
      if (result.ok) {
        // 保留邮箱、编号和名字，方便再写一条；只清空正文
        setContent('')
        setPosted(true)
        router.refresh()
      } else {
        setErrorCode(result.error)
      }
    } catch (err) {
      clientLogger.error('FORM', 'Donor comment submit failed', {
        error: err instanceof Error ? err.message : String(err),
      })
      setErrorCode('failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <h2 className="font-body text-lg font-semibold text-gray-900">{t('form.title')}</h2>
        <p className="mt-1 text-sm leading-relaxed text-gray-600">{t('form.hint')}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="comment-email" className={LABEL_CLASS}>
            {t('form.email')}
          </label>
          <input
            id="comment-email"
            type="email"
            autoComplete="email"
            required
            maxLength={255}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value)
              clearStatus()
            }}
            placeholder={t('form.emailPlaceholder')}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label htmlFor="comment-donation-id" className={LABEL_CLASS}>
            {t('form.donationId')}
          </label>
          <input
            id="comment-donation-id"
            type="text"
            autoComplete="off"
            required
            maxLength={50}
            value={donationId}
            onChange={(e) => {
              setDonationId(e.target.value)
              clearStatus()
            }}
            placeholder={t('form.donationIdPlaceholder')}
            className={INPUT_CLASS}
          />
        </div>
      </div>

      <div>
        <label htmlFor="comment-name" className={LABEL_CLASS}>
          {t('form.displayName')}
        </label>
        <input
          id="comment-name"
          type="text"
          autoComplete="nickname"
          required
          maxLength={DONOR_COMMENT_NAME_MAX}
          value={displayName}
          onChange={(e) => {
            setDisplayName(e.target.value)
            clearStatus()
          }}
          placeholder={t('form.displayNamePlaceholder')}
          className={INPUT_CLASS}
        />
      </div>

      <div>
        <div className="flex items-baseline justify-between">
          <label htmlFor="comment-content" className={LABEL_CLASS}>
            {t('form.content')}
          </label>
          <span className="text-xs text-gray-400">
            {t('form.charCount', { count: content.length, max: DONOR_COMMENT_CONTENT_MAX })}
          </span>
        </div>
        <textarea
          id="comment-content"
          required
          rows={5}
          maxLength={DONOR_COMMENT_CONTENT_MAX}
          value={content}
          onChange={(e) => {
            setContent(e.target.value)
            clearStatus()
          }}
          placeholder={t('form.contentPlaceholder')}
          className={`${INPUT_CLASS} resize-y`}
        />
      </div>

      <p className="text-xs text-gray-500">{t('form.publishNotice')}</p>

      {errorCode && (
        <p role="alert" className="text-sm text-red-600">
          {t(`errors.${errorCode}`)}
        </p>
      )}
      {posted && (
        <p role="status" className="text-sm text-green-700">
          {t('form.success')}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="rounded-lg bg-ukraine-blue-500 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-ukraine-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? t('form.submitting') : t('form.submit')}
      </button>
    </form>
  )
}
