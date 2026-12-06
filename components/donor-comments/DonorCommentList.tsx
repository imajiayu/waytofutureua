'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { loadMoreDonorComments } from '@/app/actions/donor-comments'
import { clientLogger } from '@/lib/logger-client'
import type { DonorCommentsPage } from '@/lib/supabase/queries'
import type { AppLocale } from '@/types'

import DonorCommentCard from './DonorCommentCard'

interface DonorCommentListProps {
  initialPage: DonorCommentsPage
  locale: AppLocale
}

/**
 * 评论墙列表。首屏数据由服务端传入；页面用首条 id 作为 key，
 * 有新评论时整个列表重新挂载，不必手动合并状态。
 */
export default function DonorCommentList({ initialPage, locale }: DonorCommentListProps) {
  const t = useTranslations('donorComments.list')
  const [comments, setComments] = useState(initialPage.comments)
  const [cursor, setCursor] = useState(initialPage.nextCursor)
  const [loading, setLoading] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)

  async function handleLoadMore() {
    if (cursor === null || loading) return
    setLoading(true)
    setLoadFailed(false)
    try {
      const page = await loadMoreDonorComments(cursor)
      setComments((prev) => [...prev, ...page.comments])
      setCursor(page.nextCursor)
    } catch (err) {
      clientLogger.error('API', 'Failed to load donor comments', {
        error: err instanceof Error ? err.message : String(err),
      })
      setLoadFailed(true)
    } finally {
      setLoading(false)
    }
  }

  if (comments.length === 0) {
    return <p className="py-10 text-center text-gray-500">{t('empty')}</p>
  }

  return (
    <div>
      <div className="divide-y divide-gray-200">
        {comments.map((comment) => (
          <DonorCommentCard key={comment.id} comment={comment} locale={locale} />
        ))}
      </div>

      {cursor !== null && (
        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={handleLoadMore}
            disabled={loading}
            className="rounded-lg border border-gray-300 px-6 py-2 text-sm font-medium text-gray-700 transition-colors hover:border-ukraine-blue-500 hover:text-ukraine-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span className="badge-text">{loading ? t('loading') : t('loadMore')}</span>
          </button>
          {loadFailed && <p className="mt-2 text-sm text-red-600">{t('loadFailed')}</p>}
        </div>
      )}
    </div>
  )
}
