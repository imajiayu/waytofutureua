'use client'

import { useTranslations } from 'next-intl'
import { useMemo } from 'react'

import ImageLightbox from '@/components/common/LazyImageLightbox'
import { SectionNav } from '@/components/projects/shared'
import ProjectProgressSection from '@/components/projects/shared/ProjectProgressSection'
import { useActiveSection } from '@/lib/hooks/useActiveSection'
import { useLightboxFromUrls } from '@/lib/hooks/useLightbox'
import { useProjectContent } from '@/lib/hooks/useProjectContent'

import {
  HeroSection,
  IntroductionSection,
  LastYearSection,
  SheltersSection,
  StoriesSection,
} from './sections'
import type { Project8Content, Project8DetailContentProps } from './types'

export default function Project8DetailContent({ project, locale }: Project8DetailContentProps) {
  const t = useTranslations('projects')
  const { data: content, loading } = useProjectContent<Project8Content>(
    `/content/projects/project-8-${locale}.json`,
    8
  )

  const hasStories = (content?.stories?.items.length ?? 0) > 0

  // 灯箱按页面上的出现顺序翻页：庇护所照片 → 孩子们的照片 → 去年的照片
  const imageUrls = useMemo(
    () =>
      content
        ? [
            ...content.shelters.items.flatMap((shelter) => shelter.photos ?? []),
            ...(content.stories?.items.flatMap((story) => (story.photo ? [story.photo] : [])) ??
              []),
            ...content.lastYear.images,
          ].map((image) => image.src)
        : undefined,
    [content]
  )
  const { lightbox, images: lightboxImages } = useLightboxFromUrls(imageUrls)
  const openImage = (src: string) => lightbox.open(imageUrls?.indexOf(src) ?? 0)

  const sections = useMemo(
    () =>
      content
        ? [
            { id: 'p8-introduction', label: t('sectionNav.introduction') },
            { id: 'p8-project-progress', label: t('sectionNav.projectProgress') },
            { id: 'p8-shelters', label: t('sectionNav.children') },
            ...(hasStories ? [{ id: 'p8-stories', label: t('sectionNav.childrenStories') }] : []),
            { id: 'p8-last-year', label: t('sectionNav.lastYear') },
          ]
        : [],
    [content, hasStories, t]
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

      <IntroductionSection content={content} locale={locale} />

      <div id="p8-project-progress">
        <ProjectProgressSection project={project} locale={locale} />
      </div>

      <SheltersSection shelters={content.shelters} onImageClick={openImage} />

      {hasStories && content.stories && (
        <StoriesSection stories={content.stories} onImageClick={openImage} />
      )}

      <LastYearSection lastYear={content.lastYear} locale={locale} onImageClick={openImage} />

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
