import type { Project8Content } from '../types'

export default function IntroductionSection({ content }: { content: Project8Content }) {
  return (
    <article
      id="p8-introduction"
      className="space-y-4 rounded-xl bg-white p-4 text-base leading-relaxed text-gray-900 md:p-6"
    >
      {content.introduction.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
    </article>
  )
}
