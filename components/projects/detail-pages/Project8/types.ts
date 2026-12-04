import type { ProjectStats } from '@/types'

export interface Project8Image {
  src: string
  alt: string
}

export interface Shelter {
  place: string
  /** 乌克兰语原文，三种语言共用，方便核对 */
  address: string
}

export interface Project8Content {
  title: string
  subtitle: string
  hero: Project8Image & { caption: string }
  introduction: string[]
  children: {
    title: string
    inShelters: string
    shelters: Shelter[]
    others: string
  }
  lastYear: {
    title: string
    text: string
    images: Project8Image[]
    linkText: string
  }
}

export interface Project8DetailContentProps {
  project: ProjectStats
  locale: string
}
