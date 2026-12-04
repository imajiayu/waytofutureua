'use client'

import { useTranslations } from 'next-intl'
import { useMemo } from 'react'

import ImageLightbox from '@/components/common/LazyImageLightbox'
import { SectionNav } from '@/components/projects/shared'
import ProjectProgressSection from '@/components/projects/shared/ProjectProgressSection'
import { useActiveSection } from '@/lib/hooks/useActiveSection'
import { useLightboxFromUrls } from '@/lib/hooks/useLightbox'
import { useProjectContent } from '@/lib/hooks/useProjectContent'

import { HeroSection, IntroductionSection, LastYearSection } from './sections'
import type { Project8Content, Project8DetailContentProps } from './types'

export default function Project8DetailContent({ project, locale }: Project8DetailContentProps) {
  const t = useTranslations('projects')
  const { data: content, loading } = useProjectContent<Project8Content>(
    `/content/projects/project-8-${locale}.json`,
    8
  )

  const imageUrls = useMemo(() => content?.lastYear.images.map((image) => image.src), [content])
  const { lightbox, images: lightboxImages } = useLightboxFromUrls(imageUrls)

  const sections = useMemo(
    () =>
      content
        ? [
            { id: 'p8-introduction', label: t('sectionNav.introduction') },
            { id: 'p8-project-progress', label: t('sectionNav.projectProgress') },
            { id: 'p8-last-year', label: t('sectionNav.lastYear') },
          ]
        : [],
    [content, t]
  )
  const activeSectionId = useActiveSection(sections.map((s) => s.id))

  if (loading) {
    return (
      <div className="overflow-hidden rounded-xl bg-white">
        <div className="aspect-[3/2] animate-pulse bg-gray-200" />
        <div className="space-y-3 p-4 md:p-6">
          <div className="h-7 w-3/4 animate-pulse rounded bg-gray-200" />
          <div className="h-4 w-1/2 animate-pulse rounded bg-gray-200" />
        </div>
      </div>
    )
  }

  if (!content) {
    return (
      <div className="rounded-xl bg-white p-8">
        <p className="text-center text-gray-600">{t('contentNotAvailable')}</p>
      </div>
    )
  }

  return (
    <div className="space-y-3 md:space-y-4">
      <HeroSection content={content} />

      <SectionNav sections={sections} activeSectionId={activeSectionId} />

      <IntroductionSection content={content} />

      <div id="p8-project-progress">
        <ProjectProgressSection project={project} locale={locale} />
      </div>

      <LastYearSection lastYear={content.lastYear} locale={locale} onImageClick={lightbox.open} />

      {lightbox.isOpen && (
        <ImageLightbox
          images={lightboxImages}
          initialIndex={lightbox.currentIndex}
          isOpen={lightbox.isOpen}
          onClose={lightbox.close}
        />
      )}
    </div>
  )
}
