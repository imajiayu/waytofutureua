/**
 * Email System Configuration
 */

import { BASE_URL } from '@/lib/constants'

import { OrgBranding } from './types'

// Organization Branding Configuration
export const ORG_BRANDING: OrgBranding = {
  name: {
    en: 'WAY TO FUTURE UA',
    zh: '乌克兰未来之路',
    ua: 'ШЛЯХ ДО МАЙБУТНЬОГО UA',
  },
  websiteUrl: BASE_URL,
  contactEmail: 'contact@waytofutureua.org.ua',
  registrationCode: '44947699',
  socialLinks: {
    // TODO: Add actual social media links if available
    // facebook: 'https://facebook.com/waytofutureua',
    // twitter: 'https://twitter.com/waytofutureua',
    // instagram: 'https://instagram.com/waytofutureua',
  },
}

/** 纯色、浅底。颜色各有分工，不要当装饰用。 */
export const EMAIL_COLORS = {
  ink: '#16191C', // 正文和标题
  muted: '#5A646D', // 图注和页脚
  line: '#D9DEE2', // 分隔线
  blue: '#076CB3', // 标志蓝：链接和普通按钮
  gold: '#F5B800', // 只用于「去捐款」按钮
} as const

/** 先用 Arial 排西文和数字，汉字落到各系统自带的黑体。 */
export const EMAIL_FONT =
  "Arial, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', sans-serif"
