/**
 * Market Order Shipped Email Template
 */

import { EmailContent, MarketOrderShippedEmailParams } from '../../../types'
import {
  formatShippingTo,
  formatTextRows,
  getLocalizedText,
  getMarketOrdersUrl,
} from '../../../utils'
import { createButton, createImage, createRows, createText } from '../../base/components'
import { createEmailLayout } from '../../base/layout'
import { marketOrderShippedContent } from './content'

export function generateMarketOrderShippedEmail(
  params: MarketOrderShippedEmailParams
): EmailContent {
  const { locale, shippingName, orderReference, itemTitleI18n } = params
  const { trackingNumber, trackingCarrier, proofImageUrls } = params

  const t = marketOrderShippedContent[locale]
  const ordersUrl = getMarketOrdersUrl(locale)
  const itemTitle = getLocalizedText(itemTitleI18n, locale)
  const rows = [
    { label: t.trackingNumberLabel, value: trackingNumber },
    ...(trackingCarrier ? [{ label: t.carrierLabel, value: trackingCarrier }] : []),
    { label: t.orderRefLabel, value: orderReference },
    { label: t.shippingToLabel, value: formatShippingTo(params, locale) },
  ]

  const html = createEmailLayout({
    title: t.title,
    preheader: formatTextRows(rows.slice(0, 1), locale),
    locale,
    content: [
      createText(t.greeting(shippingName)),
      createText(t.intro(itemTitle)),
      createRows(rows),
      createButton(t.viewOrderButton, ordersUrl),
      ...proofImageUrls.map((url) => createImage(url, t.photoAlt)),
    ].join('\n'),
  })

  const text = [
    t.greeting(shippingName),
    t.intro(itemTitle),
    formatTextRows(rows, locale),
    `${t.viewOrderButton}\n${ordersUrl}`,
    ...proofImageUrls.map((url) => `${t.photoAlt}\n${url}`),
  ].join('\n\n')

  return { subject: t.subject(orderReference), html, text }
}
