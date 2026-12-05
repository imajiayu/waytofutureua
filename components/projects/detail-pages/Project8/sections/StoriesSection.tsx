import Image from 'next/image'

import type { Project8Content } from '../types'

interface StoriesSectionProps {
  stories: NonNullable<Project8Content['stories']>
  onImageClick: (src: string) => void
}

export default function StoriesSection({ stories, onImageClick }: StoriesSectionProps) {
  return (
    <section
      id="p8-stories"
      className="rounded-xl bg-white p-4 text-base leading-relaxed text-gray-900 md:p-6"
    >
      <h2 className="font-body text-xl">{stories.title}</h2>
      <ul>
        {stories.items.map(({ name, note, photo, text }, index) => (
          <li
            key={index}
            className="flex flex-col gap-4 border-b border-gray-200 py-5 last:border-b-0 last:pb-0 sm:flex-row"
          >
            {photo && (
              <button
                type="button"
                onClick={() => onImageClick(photo.src)}
                className="relative aspect-[4/5] w-1/2 flex-shrink-0 overflow-hidden rounded sm:w-40"
              >
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  fill
                  sizes="(max-width: 640px) 50vw, 160px"
                  className="object-cover"
                />
              </button>
            )}
            <div className="min-w-0">
              <h3 className="font-body text-lg">{name}</h3>
              {note && <p className="text-gray-600">{note}</p>}
              <div className="mt-2 space-y-3">
                {text.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
