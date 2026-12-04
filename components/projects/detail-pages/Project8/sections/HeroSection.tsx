import Image from 'next/image'

import type { Project8Content } from '../types'

export default function HeroSection({ content }: { content: Project8Content }) {
  const { hero, title, subtitle } = content

  return (
    <header className="overflow-hidden rounded-xl bg-white">
      <Image
        src={hero.src}
        alt={hero.alt}
        width={1200}
        height={800}
        sizes="(max-width: 1024px) 100vw, 60vw"
        className="h-auto w-full"
        priority
      />
      <div className="p-4 md:p-6">
        <p className="text-sm text-gray-500">{hero.caption}</p>
        <h1 className="mt-4 font-body text-2xl leading-snug text-gray-900 md:text-3xl">{title}</h1>
        <p className="mt-2 text-base text-gray-900 md:text-lg">{subtitle}</p>
      </div>
    </header>
  )
}
