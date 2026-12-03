/**
 * Broadcast (subscriber) emails: the shared layout plus an unsubscribe link.
 *
 * `{{project_url}}` and `{{unsubscribe_url}}` are filled in per recipient by
 * `replaceTemplateVariables`.
 */

import type { AppLocale } from '@/types'

import { EMAIL_COLORS } from '../../config'
import type { TemplateContent } from '../types'
import { createEmailLayout } from './layout'

export interface BroadcastMessage {
  title: string
  preheader: string
  content: string
}

const UNSUBSCRIBE: Record<AppLocale, [reason: string, link: string]> = {
  en: ['You are receiving this email because you subscribed to project updates.', 'Unsubscribe'],
  zh: ['您收到本邮件，是因为订阅了项目更新。', '取消订阅'],
  ua: ['Ви отримали цей лист, бо підписалися на новини проєктів.', 'Відписатися'],
}

export function createBroadcastContent(
  messages: Record<AppLocale, BroadcastMessage>
): TemplateContent {
  const render = (locale: AppLocale) => {
    const [reason, link] = UNSUBSCRIBE[locale]
    return createEmailLayout({
      ...messages[locale],
      locale,
      footerNote: `${reason} <a href="{{unsubscribe_url}}" style="color: ${EMAIL_COLORS.blue};">${link}</a>`,
    })
  }
  return { en: render('en'), zh: render('zh'), ua: render('ua') }
}
