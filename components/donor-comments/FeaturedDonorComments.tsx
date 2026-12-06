import { getLocale, getTranslations } from 'next-intl/server'

import { ArrowRightIcon } from '@/components/icons'
import { Link } from '@/i18n/navigation'
import { FEATURED_DONOR_COMMENTS_LIMIT } from '@/lib/donor-comments'
import { logger } from '@/lib/logger'
import { getFeaturedDonorComments } from '@/lib/supabase/queries'
import { type AppLocale, isAppLocale } from '@/types'
import type { PublicDonorComment } from '@/types/dtos'

import DonorCommentCard from './DonorCommentCard'

/**
 * 首页精选评论：只展示管理员标为精选的评论；没有精选时整个区块不渲染。
 */
export default async function FeaturedDonorComments() {
  let comments: PublicDonorComment[]
  try {
    comments = await getFeaturedDonorComments(FEATURED_DONOR_COMMENTS_LIMIT)
  } catch (err) {
    // 评论区块不应拖垮首页
    logger.error('COMMENT', 'Failed to load featured donor comments', {
      error: err instanceof Error ? err.message : String(err),
    })
    return null
  }

  if (comments.length === 0) return null

  const t = await getTranslations('donorComments.featured')
  const rawLocale = await getLocale()
  const locale: AppLocale = isAppLocale(rawLocale) ? rawLocale : 'en'

  return (
    <section className="py-12 md:py-16">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <h2 className="text-center font-display text-3xl font-bold text-gray-900 sm:text-4xl">
          {t('title')}
        </h2>

        <div className="mt-8 grid grid-cols-1 gap-x-12 md:grid-cols-2">
          {comments.map((comment) => (
            <div key={comment.id} className="border-t border-gray-200">
              <DonorCommentCard comment={comment} locale={locale} />
            </div>
          ))}
        </div>

        <div className="mt-6 text-center">
          <Link
            href="/comments"
            className="inline-flex items-center gap-1 text-sm font-semibold text-ukraine-blue-600 hover:text-ukraine-blue-700"
          >
            {t('viewAll')}
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  )
}
