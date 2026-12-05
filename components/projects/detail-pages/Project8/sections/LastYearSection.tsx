import Image from 'next/image'

import type { Project8Content } from '../types'
import LastYearLink from './LastYearLink'

interface LastYearSectionProps {
  lastYear: Project8Content['lastYear']
  locale: string
  onImageClick: (src: string) => void
}

export default function LastYearSection({ lastYear, locale, onImageClick }: LastYearSectionProps) {
  return (
    <section
      id="p8-last-year"
      className="rounded-xl bg-white p-4 text-base leading-relaxed text-gray-900 md:p-6"
    >
      <h2 className="font-body text-xl">{lastYear.title}</h2>
      <p className="mt-3">{lastYear.text}</p>

      <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
        {lastYear.images.map((image) => (
          <button
            key={image.src}
            type="button"
            onClick={() => onImageClick(image.src)}
            className="relative aspect-[2/3] overflow-hidden rounded"
          >
            <Image
              src={image.src}
              alt={image.alt}
              fill
              sizes="(max-width: 768px) 50vw, 15vw"
              className="object-cover"
            />
          </button>
        ))}
      </div>

      <LastYearLink locale={locale} text={lastYear.linkText} className="mt-4" />
    </section>
  )
}
