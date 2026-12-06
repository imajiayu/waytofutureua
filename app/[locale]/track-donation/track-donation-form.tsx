'use client'

import dynamic from 'next/dynamic'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef, useState } from 'react'

import { requestRefund, trackDonations } from '@/app/actions/track-donation'
import { SearchIcon } from '@/components/icons'
import GlobalLoadingSpinner from '@/components/layout/GlobalLoadingSpinner'
import { usePathname, useRouter } from '@/i18n/navigation'
import { canRequestRefund, SUCCESS_STATUSES } from '@/lib/donation-status'
import { DONOR_COMMENT_PREFILL_KEY, type DonorCommentPrefill } from '@/lib/donor-comments'
import { useBodyScrollLock } from '@/lib/hooks/useBodyScrollLock'
import { clientLogger } from '@/lib/logger-client'

import OrderGroupCard from './components/OrderGroupCard'
import RefundConfirmationDialog from './components/RefundConfirmationDialog'
import SearchForm from './components/SearchForm'
import type { TrackDonation } from './components/types'

// 结果查看器懒加载：仅在用户点击「查看结果」(viewResultDonationId) 后渲染，非首屏。
const DonationResultViewer = dynamic(
  () => import('@/components/donation-display/DonationResultViewer'),
  { ssr: false, loading: () => null }
)

type Props = {
  locale: string
}

export default function TrackDonationForm({ locale }: Props) {
  const t = useTranslations('trackDonation')
  const searchParams = useSearchParams()

  // 从 URL 参数初始化表单值
  const [email, setEmail] = useState(searchParams.get('email') || '')
  const [donationId, setDonationId] = useState(searchParams.get('id') || '')
  const [donations, setDonations] = useState<TrackDonation[] | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [confirmRefundId, setConfirmRefundId] = useState<string | null>(null)
  const [viewResultDonationId, setViewResultDonationId] = useState<string | null>(null)
  const [refundErrors, setRefundErrors] = useState<Record<string, string>>({})
  const [refundNotices, setRefundNotices] = useState<Record<string, string>>({})
  const [refundRequesting, setRefundRequesting] = useState<Record<string, boolean>>({})
  // The email that produced the current results. Refunds and the comment prefill use
  // this, not the input box, which the user may have edited since.
  const [queriedEmail, setQueriedEmail] = useState('')
  const router = useRouter()
  const pathname = usePathname()
  const [isNavigating, setIsNavigating] = useState(false)

  useEffect(() => {
    setIsNavigating(false)
  }, [pathname])

  // 用于追踪上次自动查询的参数，避免重复查询
  const lastAutoQueryParams = useRef<{ email: string; id: string } | null>(null)
  // 每次查询递增；只采用最新一次查询的结果，先发后到的旧响应直接丢弃
  const queryIdRef = useRef(0)

  const runQuery = useCallback(
    async (queryEmail: string, queryId: string): Promise<boolean> => {
      const requestId = ++queryIdRef.current
      setError('')
      setDonations(null)
      setRefundErrors({})
      setRefundNotices({})
      setLoading(true)

      try {
        const result = await trackDonations({ email: queryEmail, donationId: queryId })
        if (requestId !== queryIdRef.current) return false
        if (result.error) {
          setError(t(`errors.${result.error}`))
          return false
        }
        setDonations((result.donations ?? []) as TrackDonation[])
        setQueriedEmail(queryEmail)
        return true
      } catch {
        if (requestId === queryIdRef.current) setError(t('errors.serverError'))
        return false
      } finally {
        if (requestId === queryIdRef.current) setLoading(false)
      }
    },
    [t]
  )

  // URL 带参数时自动查询（首次加载或参数变化时）。只依赖 searchParams：
  // 手动查询会先清空结果，若这里也依赖 donations，就会用 URL 里的旧参数再查一遍。
  useEffect(() => {
    const urlEmail = searchParams.get('email')
    const urlId = searchParams.get('id')

    if (!urlEmail || !urlId) return

    if (
      lastAutoQueryParams.current?.email === urlEmail &&
      lastAutoQueryParams.current?.id === urlId
    ) {
      return
    }

    lastAutoQueryParams.current = { email: urlEmail, id: urlId }
    runQuery(urlEmail, urlId)
  }, [searchParams, runQuery])

  // Lock body scroll when confirmation dialog is open
  useBodyScrollLock(!!confirmRefundId)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    const trimmedEmail = email.trim()
    const trimmedId = donationId.trim()

    if (!trimmedEmail) {
      setError(t('errors.emailRequired'))
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError(t('errors.emailInvalid'))
      return
    }
    if (!trimmedId) {
      setError(t('errors.donationIdRequired'))
      return
    }

    const ok = await runQuery(trimmedEmail, trimmedId)
    if (ok) {
      // 先记下参数，再改 URL：replaceState 会触发 searchParams 变化，effect 据此跳过重复查询
      lastAutoQueryParams.current = { email: trimmedEmail, id: trimmedId }
      // 查询成功后更新 URL，这样切换语言时能保留查询参数
      const url = new URL(window.location.href)
      url.searchParams.set('email', trimmedEmail)
      url.searchParams.set('id', trimmedId)
      window.history.replaceState({}, '', url.toString())
    }
  }

  async function handleRequestRefund(orderReference: string) {
    // Prove ownership with a refundable (paid/confirmed/delivering) donation of this order
    const refundableDonation = donations?.find(
      (d) => d.order_reference === orderReference && canRequestRefund(d.donation_status)
    )
    setConfirmRefundId(null)
    if (!refundableDonation) {
      setRefundErrors((prev) => ({ ...prev, [orderReference]: t('errors.cannotRefundCompleted') }))
      return
    }

    setError('')
    setRefundErrors((prev) => {
      const next = { ...prev }
      delete next[orderReference]
      return next
    })
    setRefundRequesting((prev) => ({ ...prev, [orderReference]: true }))

    // 退款不会在这里发生：服务端只向捐赠登记的邮箱发确认链接，点击链接后才办理
    try {
      const result = await requestRefund({
        donationPublicId: refundableDonation.donation_public_id,
        email: queriedEmail,
        locale,
      })
      if ('error' in result) {
        setRefundErrors((prev) => ({ ...prev, [orderReference]: t(`errors.${result.error}`) }))
      } else {
        setRefundNotices((prev) => ({ ...prev, [orderReference]: t('refundEmailSent') }))
      }
    } catch (err) {
      clientLogger.error('API', 'Refund request failed', {
        error: err instanceof Error ? err.message : String(err),
      })
      setRefundErrors((prev) => ({ ...prev, [orderReference]: t('errors.serverError') }))
    } finally {
      setRefundRequesting((prev) => {
        const next = { ...prev }
        delete next[orderReference]
        return next
      })
    }
  }

  // 评论入口：用已支付成功的那笔捐赠预填评论表单（未支付的编号无法通过评论校验）
  const commentableDonation = donations?.find((d) => SUCCESS_STATUSES.includes(d.donation_status))

  function handleWriteComment() {
    if (!commentableDonation) return
    const prefill: DonorCommentPrefill = {
      email: queriedEmail,
      donationId: commentableDonation.donation_public_id,
    }
    try {
      sessionStorage.setItem(DONOR_COMMENT_PREFILL_KEY, JSON.stringify(prefill))
    } catch {
      // sessionStorage 不可用时只跳转，不预填
    }
    setIsNavigating(true)
    router.push('/comments')
  }

  // Group donations by order_reference (only when results exist)
  const orderEntries = donations
    ? Object.entries(
        donations.reduce(
          (acc, donation) => {
            const orderRef = donation.order_reference
            if (!acc[orderRef]) acc[orderRef] = []
            acc[orderRef].push(donation)
            return acc
          },
          {} as Record<string, TrackDonation[]>
        )
      )
    : []

  return (
    <div className="pb-20">
      <GlobalLoadingSpinner isLoading={isNavigating} />
      <SearchForm
        email={email}
        setEmail={setEmail}
        donationId={donationId}
        setDonationId={setDonationId}
        error={error}
        setError={setError}
        loading={loading}
        onSubmit={handleSubmit}
      />

      {/* Results Section */}
      {donations && donations.length > 0 && (
        <div className="space-y-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-gray-900">
              {t('results.title', { count: orderEntries.length })}
            </h2>
          </div>

          <div className="grid gap-4">
            {orderEntries.map(([orderReference, orderDonations]) => (
              <OrderGroupCard
                key={orderReference}
                orderReference={orderReference}
                orderDonations={orderDonations}
                locale={locale}
                onRequestRefund={setConfirmRefundId}
                onViewResult={setViewResultDonationId}
                refundError={refundErrors[orderReference]}
                refundNotice={refundNotices[orderReference]}
                refundRequesting={!!refundRequesting[orderReference]}
              />
            ))}
          </div>

          {commentableDonation && (
            <div className="flex flex-col gap-3 border-t border-gray-200 pt-6 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-gray-600">{t('commentPrompt')}</p>
              <button
                type="button"
                onClick={handleWriteComment}
                className="flex-shrink-0 rounded-lg border-2 border-ukraine-blue-500 px-5 py-2 text-sm font-semibold text-ukraine-blue-600 transition-colors hover:bg-ukraine-blue-50"
              >
                <span className="badge-text">{t('actions.writeComment')}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* No Results */}
      {donations && donations.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-gray-300 bg-white p-12 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gray-100">
            <SearchIcon className="h-8 w-8 text-gray-400" />
          </div>
          <h3 className="mb-2 font-display text-lg font-semibold text-gray-900">
            {t('noDonationsFound')}
          </h3>
          <p className="text-gray-600">{t('errors.donationNotFound')}</p>
        </div>
      )}

      {confirmRefundId && donations && (
        <RefundConfirmationDialog
          orderReference={confirmRefundId}
          donations={donations}
          locale={locale}
          onConfirm={handleRequestRefund}
          onCancel={() => setConfirmRefundId(null)}
        />
      )}

      {/* Result Viewer Modal */}
      {viewResultDonationId && (
        <DonationResultViewer
          donationPublicIds={[viewResultDonationId]}
          onClose={() => setViewResultDonationId(null)}
        />
      )}
    </div>
  )
}
