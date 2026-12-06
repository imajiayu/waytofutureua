import { useTranslations } from 'next-intl'

import { CheckCircle2Icon } from '@/components/icons'
import { formatDate } from '@/lib/i18n-utils'
import type { AppLocale } from '@/types'
import type { PublicDonorComment } from '@/types/dtos'

import DonorProjectChip from './DonorProjectChip'

interface DonorCommentCardProps {
  comment: PublicDonorComment
  locale: AppLocale
}

/**
 * 单条评论：名字 + 已验证标记 + 日期，正文按纯文本显示，下方列出捐赠项目。
 * 不显示任何邮箱信息（避免为「邮箱 + 公开捐赠编号」冒名退款提供线索）。
 */
export default function DonorCommentCard({ comment, locale }: DonorCommentCardProps) {
  const t = useTranslations('donorComments.list')

  return (
    <article className="py-6">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="break-all font-body text-base font-semibold text-gray-900">
            {comment.display_name}
          </h3>
          <span className="inline-flex items-center gap-1 text-xs text-ukraine-blue-600">
            <CheckCircle2Icon className="h-3.5 w-3.5" />
            {t('verified')}
          </span>
        </div>
        <time dateTime={comment.created_at} className="text-sm text-gray-500">
          {formatDate(comment.created_at, locale)}
        </time>
      </header>

      <p className="mt-3 whitespace-pre-line break-words leading-relaxed text-gray-800">
        {comment.content}
      </p>

      {comment.projects.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-gray-500">{t('donatedTo')}</span>
          {comment.projects.map((project) => (
            <DonorProjectChip key={project.id} project={project} locale={locale} />
          ))}
        </div>
      )}
    </article>
  )
}
