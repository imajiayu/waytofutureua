import type { Project8Content } from '../types'
import LastYearLink from './LastYearLink'

interface IntroductionSectionProps {
  content: Project8Content
  locale: string
}

export default function IntroductionSection({ content, locale }: IntroductionSectionProps) {
  return (
    <article
      id="p8-introduction"
      className="space-y-4 rounded-xl bg-white p-4 text-base leading-relaxed text-gray-900 md:p-6"
    >
      {content.introduction.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
      <LastYearLink locale={locale} text={content.lastYear.linkText} />
    </article>
  )
}
