import { Link } from '@/i18n/navigation'
import { getTranslatedText } from '@/lib/i18n-utils'
import { SUPPORTED_PROJECT_IDS } from '@/lib/projects/supported'
import type { AppLocale } from '@/types'
import type { DonorCommentProject } from '@/types/dtos'

const CHIP_CLASS =
  'inline-flex items-center rounded-full border border-ukraine-blue-200 px-2.5 py-0.5 text-xs font-medium text-ukraine-blue-600'

interface DonorProjectChipProps {
  project: DonorCommentProject
  locale: AppLocale
}

/**
 * 评论者捐过的项目标签。有专属详情页的项目链接到 /donate/{id}，其余只显示名称。
 */
export default function DonorProjectChip({ project, locale }: DonorProjectChipProps) {
  const name = getTranslatedText(project.name_i18n, locale, `#${project.id}`)

  if (!SUPPORTED_PROJECT_IDS.includes(project.id)) {
    return <span className={CHIP_CLASS}>{name}</span>
  }

  return (
    <Link
      href={`/donate/${project.id}`}
      className={`${CHIP_CLASS} transition-colors hover:border-ukraine-blue-500 hover:bg-ukraine-blue-50`}
    >
      {name}
    </Link>
  )
}
