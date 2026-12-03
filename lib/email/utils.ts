/**
 * Email Utility Functions
 */

import { BASE_URL } from '@/lib/constants'
import type { AppLocale } from '@/types'

import { I18nText } from './types'

/** `ua` is our locale name; the language code for Ukrainian is `uk`. */
export const HTML_LANG: Record<AppLocale, string> = { en: 'en', zh: 'zh-CN', ua: 'uk' }

/**
 * Get localized text from i18n object
 */
export function getLocalizedText(i18nText: I18nText | null | undefined, locale: AppLocale): string {
  if (!i18nText) return ''
  return i18nText[locale] || i18nText.en || ''
}

/**
 * Format currency amount
 */
export function formatCurrency(amount: number, currency: string): string {
  const value = amount.toFixed(2)
  if (currency === 'USD') return `$${value}`
  if (currency === 'CNY') return `¥${value}`
  return `${value} ${currency}`
}

/**
 * "Name, City, Country" for a market order. The country is stored as an ISO code.
 */
export function formatShippingTo(
  order: { shippingName: string; shippingCity: string; shippingCountry: string },
  locale: AppLocale
): string {
  const names = new Intl.DisplayNames([HTML_LANG[locale]], { type: 'region' })
  let country = order.shippingCountry
  try {
    country = names.of(country) ?? country
  } catch {
    // Not an ISO code: show it as stored
  }
  return [order.shippingName, order.shippingCity, country].join(locale === 'zh' ? '，' : ', ')
}

/**
 * Rows for the plain-text part, one "label: value" per line
 */
export function formatTextRows(
  rows: { label: string; value: string }[],
  locale: AppLocale
): string {
  const colon = locale === 'zh' ? '：' : ': '
  return rows.map(({ label, value }) => `${label}${colon}${value}`).join('\n')
}

/**
 * Escape HTML special characters
 */
export function escapeHtml(text: string | null | undefined): string {
  if (!text) return ''
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  }
  return text.replace(/[&<>"']/g, (char) => map[char])
}

/**
 * Get tracking URL for donation
 */
export function getTrackingUrl(locale: AppLocale): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || BASE_URL
  return `${baseUrl}/${locale}/track-donation`
}

/**
 * Get market orders URL for buyer
 */
export function getMarketOrdersUrl(locale: AppLocale): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || BASE_URL
  return `${baseUrl}/${locale}/market/orders`
}
