/**
 * Market Order Paid Email Template
 */

import { EmailContent, MarketOrderPaidEmailParams } from '../../../types'
import {
  formatCurrency,
  formatShippingTo,
  formatTextRows,
  getLocalizedText,
  getMarketOrdersUrl,
} from '../../../utils'
import { createButton, createRows, createText } from '../../base/components'
import { createEmailLayout } from '../../base/layout'
import { marketOrderPaidContent } from './content'

export function generateMarketOrderPaidEmail(params: MarketOrderPaidEmailParams): EmailContent {
  const { locale, shippingName, orderReference, itemTitleI18n, quantity, totalAmount, currency } =
    params

  const t = marketOrderPaidContent[locale]
  const ordersUrl = getMarketOrdersUrl(locale)
  const itemTitle = getLocalizedText(itemTitleI18n, locale)
  const rows = [
    { label: t.orderRefLabel, value: orderReference },
    { label: t.quantityLabel, value: String(quantity) },
    { label: t.totalLabel, value: formatCurrency(totalAmount, currency) },
    { label: t.shippingToLabel, value: formatShippingTo(params, locale) },
  ]

  const html = createEmailLayout({
    title: t.title,
    preheader: itemTitle,
    locale,
    content: [
      createText(t.greeting(shippingName)),
      createText(t.intro(itemTitle)),
      createRows(rows),
      createButton(t.viewOrderButton, ordersUrl),
    ].join('\n'),
  })

  const text = [
    t.greeting(shippingName),
    t.intro(itemTitle),
    formatTextRows(rows, locale),
    `${t.viewOrderButton}\n${ordersUrl}`,
  ].join('\n\n')

  return { subject: t.subject(orderReference), html, text }
}
