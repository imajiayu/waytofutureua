import Image from 'next/image'

import type { Project8Content, Shelter } from '../types'

interface SheltersSectionProps {
  shelters: Project8Content['shelters']
  onImageClick: (src: string) => void
}

export default function SheltersSection({ shelters, onImageClick }: SheltersSectionProps) {
  return (
    <section
      id="p8-shelters"
      className="rounded-xl bg-white p-4 text-base leading-relaxed text-gray-900 md:p-6"
    >
      <h2 className="font-body text-xl">{shelters.title}</h2>
      <p className="mt-3">{shelters.intro}</p>
      <ul className="mt-3 border-b border-gray-200">
        {shelters.items.map((shelter) => (
          <ShelterItem
            key={shelter.address}
            shelter={shelter}
            wishesLabel={shelters.wishesLabel}
            onImageClick={onImageClick}
          />
        ))}
      </ul>
      <p className="mt-4">{shelters.others}</p>
    </section>
  )
}

interface ShelterItemProps {
  shelter: Shelter
  wishesLabel: string
  onImageClick: (src: string) => void
}

function ShelterItem({ shelter, wishesLabel, onImageClick }: ShelterItemProps) {
  const { name, place, address, about, photos, children } = shelter

  return (
    <li className="border-t border-gray-200 py-2.5">
      <div className="flex flex-col gap-x-6 sm:flex-row sm:justify-between">
        <span className="flex-shrink-0">{name ?? place}</span>
        <span lang="uk" className="break-words sm:text-right">
          {address}
        </span>
      </div>

      {about && about.length > 0 && (
        <div className="mt-3 space-y-3">
          {about.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
      )}

      {photos && photos.length > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-2 md:grid-cols-4">
          {photos.map((photo) => (
            <button
              key={photo.src}
              type="button"
              onClick={() => onImageClick(photo.src)}
              className="relative aspect-[4/3] overflow-hidden rounded"
            >
              <Image
                src={photo.src}
                alt={photo.alt}
                fill
                sizes="(max-width: 768px) 33vw, 15vw"
                className="object-cover"
              />
            </button>
          ))}
        </div>
      )}

      {children && children.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-ukraine-blue-500 underline underline-offset-4">
            {wishesLabel.replace('{count}', String(children.length))}
          </summary>
          <ul className="mt-2 grid gap-x-6 sm:grid-cols-2">
            {children.map(({ name: childName, gift }, index) => (
              // 同一个庇护所里可能有重名的孩子
              <li key={index} className="flex gap-2 py-1">
                <span className="flex-shrink-0">{childName}</span>
                <span className="text-gray-600">{gift}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  )
}
