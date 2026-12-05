import { cn } from '@/lib/utils'

interface LastYearLinkProps {
  locale: string
  text: string
  className?: string
}

/** 2025 年圣诞礼物项目（ID 3）的链接 */
export default function LastYearLink({ locale, text, className }: LastYearLinkProps) {
  return (
    // 新标签页打开，避免丢失填了一半的捐赠表单
    <a
      href={`/${locale}/donate/3`}
      target="_blank"
      rel="noopener"
      className={cn('inline-block text-ukraine-blue-500 underline underline-offset-4', className)}
    >
      {text}
    </a>
  )
}
