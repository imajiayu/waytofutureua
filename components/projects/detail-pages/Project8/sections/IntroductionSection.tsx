import type { Project8Content } from '../types'

export default function IntroductionSection({ content }: { content: Project8Content }) {
  const { introduction, children } = content

  return (
    <article
      id="p8-introduction"
      className="rounded-xl bg-white p-4 text-base leading-relaxed text-gray-900 md:p-6"
    >
      <div className="space-y-4">
        {introduction.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>

      <h2 className="mt-8 font-body text-xl">{children.title}</h2>
      <p className="mt-3">{children.inShelters}</p>
      <ul className="mt-3 border-b border-gray-200">
        {children.shelters.map(({ place, address }) => (
          <li
            key={address}
            className="flex flex-col gap-x-6 border-t border-gray-200 py-2.5 sm:flex-row sm:justify-between"
          >
            <span className="flex-shrink-0">{place}</span>
            <span lang="uk" className="break-words sm:text-right">
              {address}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-4">{children.others}</p>
    </article>
  )
}
