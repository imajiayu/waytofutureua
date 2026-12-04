import Image from 'next/image'

import type { Project8Content } from '../types'

interface LastYearSectionProps {
  lastYear: Project8Content['lastYear']
  locale: string
  onImageClick: (index: number) => void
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
        {lastYear.images.map((image, index) => (
          <button
            key={image.src}
            type="button"
            onClick={() => onImageClick(index)}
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

      {/* 新标签页打开，避免丢失填了一半的捐赠表单 */}
      <a
        href={`/${locale}/donate/3`}
        target="_blank"
        rel="noopener"
        className="mt-4 inline-block text-ukraine-blue-500 underline underline-offset-4"
      >
        {lastYear.linkText}
      </a>
    </section>
  )
}
