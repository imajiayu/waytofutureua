/**
 * Reusable email building blocks.
 *
 * 样式只用邮件客户端都支持的写法：表格布局、内联样式、纯色、系统字体。
 * 金色按钮只用于「去捐款」，其余按钮用标志蓝。
 * 所有组件都接收纯文本，转义在组件里做。
 */

import type { AppLocale } from '@/types'

import { EMAIL_COLORS, EMAIL_FONT, ORG_BRANDING } from '../../config'
import { escapeHtml, getLocalizedText } from '../../utils'

const { ink, muted, line, blue, gold } = EMAIL_COLORS

/** Body paragraph. */
export function createText(text: string): string {
  return `<p style="margin: 0 0 16px; font-family: ${EMAIL_FONT}; font-size: 16px; line-height: 1.65; color: ${ink};">${escapeHtml(text)}</p>`
}

/** Section heading inside the body. */
export function createHeading(text: string): string {
  return `<h2 style="margin: 32px 0 10px; font-family: ${EMAIL_FONT}; font-size: 19px; line-height: 1.4; font-weight: bold; color: ${ink};">${escapeHtml(text)}</h2>`
}

/** Single donation ID, set large like the number sheets used on site. */
export function createDonationNumber(id: string): string {
  return `<p style="margin: 0 0 20px; font-family: ${EMAIL_FONT}; font-size: 38px; line-height: 1.25; font-weight: bold; color: ${ink};">${escapeHtml(id)}</p>`
}

export interface EmailRow {
  label: string
  /** May contain line breaks */
  value: string
  /** Emphasise the row, e.g. a total line */
  strong?: boolean
}

/** Two-column list: label on the left, value on the right. */
export function createRows(rows: EmailRow[]): string {
  const cell = `padding: 10px 0; border-top: 1px solid ${line}; font-family: ${EMAIL_FONT}; font-size: 16px; line-height: 1.5; color: ${ink};`
  const body = rows
    .map(
      ({ label, value, strong }) => `
      <tr>
        <td valign="top" style="${cell} padding-right: 16px; white-space: nowrap;${strong ? ' font-weight: bold;' : ''}">${escapeHtml(label)}</td>
        <td valign="top" align="right" style="${cell} word-break: break-word;${strong ? ' font-weight: bold;' : ''}">${escapeHtml(value).replace(/\n/g, '<br>')}</td>
      </tr>`
    )
    .join('')

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 0 0 20px; border-bottom: 1px solid ${line};">${body}
    </table>`
}

/** `donate` is reserved for links that lead to a payment. */
export function createButton(text: string, url: string, kind: 'default' | 'donate' = 'default') {
  const background = kind === 'donate' ? gold : blue
  const color = kind === 'donate' ? ink : '#ffffff'

  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 8px 0 24px;">
      <tr>
        <td bgcolor="${background}" style="background-color: ${background}; border-radius: 4px; mso-padding-alt: 13px 24px;">
          <a href="${url}" style="display: inline-block; padding: 13px 24px; font-family: ${EMAIL_FONT}; font-size: 16px; line-height: 1.3; font-weight: bold; color: ${color}; text-decoration: none;">${escapeHtml(text)}</a>
        </td>
      </tr>
    </table>`
}

/** Full-width photo with an optional visible caption. */
export function createImage(src: string, alt: string, caption?: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 0 0 24px;">
      <tr>
        <td><img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" width="560" style="display: block; width: 100%; max-width: 560px; height: auto; border: 0; font-family: ${EMAIL_FONT}; font-size: 14px; line-height: 1.5; color: ${muted};" /></td>
      </tr>${
        caption
          ? `
      <tr>
        <td style="padding-top: 8px; font-family: ${EMAIL_FONT}; font-size: 14px; line-height: 1.55; color: ${muted};">${escapeHtml(caption)}</td>
      </tr>`
          : ''
      }
    </table>`
}

/** URL of an image stored in public/images/email. */
export function emailImageUrl(file: string): string {
  return `${ORG_BRANDING.websiteUrl}/images/email/${file}`
}

/** Logo linking to the site. */
export function createHeader(locale: AppLocale): string {
  return `<a href="${ORG_BRANDING.websiteUrl}/${locale}" style="text-decoration: none;"><img src="${emailImageUrl('logo.png')}" alt="Way to Future UA" width="120" style="display: block; width: 120px; height: auto; border: 0; font-family: ${EMAIL_FONT}; font-size: 18px; font-weight: bold; color: ${blue};" /></a>`
}

/**
 * Organisation details. `note` is an optional last line (already HTML),
 * e.g. the unsubscribe link of a broadcast.
 */
export function createFooter(locale: AppLocale, note?: string): string {
  const { contactEmail, registrationCode, name } = ORG_BRANDING
  const mail = `<a href="mailto:${contactEmail}" style="color: ${blue};">${contactEmail}</a>`
  const org = getLocalizedText(name, locale)

  const t = {
    en: {
      org: `Way to Future UA, a charity in Dnipro, Ukraine. Registration code ${registrationCode}.`,
      contact: `Please don't reply to this email. If you have a question, write to ${mail}.`,
    },
    zh: {
      org: `${org}（Way to Future UA）是第聂伯罗的慈善基金会，登记号 ${registrationCode}。`,
      contact: `如有疑问，请联系 ${mail}。请勿直接回复本邮件。`,
    },
    ua: {
      org: `Благодійний фонд «Шлях до майбутнього ЮА», Дніпро. Код ЄДРПОУ ${registrationCode}.`,
      contact: `Будь ласка, не відповідайте на цей лист. Якщо маєте запитання, пишіть на ${mail}.`,
    },
  }[locale]

  return [t.org, t.contact, note]
    .filter(Boolean)
    .map(
      (html) =>
        `<p style="margin: 0 0 6px; font-family: ${EMAIL_FONT}; font-size: 14px; line-height: 1.6; color: ${muted};">${html}</p>`
    )
    .join('\n    ')
}
