import type { ProjectStats } from '@/types'

export interface Project8Image {
  src: string
  alt: string
}

export interface ShelterChild {
  /** 只写名，不写姓 */
  name: string
  gift: string
}

/**
 * 庇护所。标了可选的字段等 Alex 提供材料后再填，没有就不显示。
 */
export interface Shelter {
  /** 庇护所名称；填写后代替 place 显示在左栏 */
  name?: string
  place: string
  /** 乌克兰语原文，三种语言共用，方便核对 */
  address: string
  /** 简介 */
  about?: string[]
  /** 孩子们的合影、住处的照片 */
  photos?: Project8Image[]
  /** 孩子们的名字和想要的圣诞礼物 */
  children?: ShelterChild[]
}

export interface ChildStory {
  /** 只写名，不写姓 */
  name: string
  /** 名字下方的一行说明，如年龄、住在哪里 */
  note?: string
  photo?: Project8Image
  text: string[]
}

export interface Project8Content {
  title: string
  subtitle: string
  hero: Project8Image & { caption: string }
  introduction: string[]
  shelters: {
    title: string
    intro: string
    items: Shelter[]
    others: string
    /** 愿望清单的标题，{count} 替换为人数 */
    wishesLabel: string
  }
  /** 孩子们的故事；没有时整个区块不显示 */
  stories?: {
    title: string
    items: ChildStory[]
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
