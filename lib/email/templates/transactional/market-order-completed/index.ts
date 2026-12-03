/**
 * Market Order Completed Email Template
 *
 * Shows the buyer what the money from their order was spent on.
 */

import { EmailContent, MarketOrderCompletedEmailParams } from '../../../types'
import {
  formatCurrency,
  formatTextRows,
  getLocalizedText,
  getMarketOrdersUrl,
} from '../../../utils'
import { createButton, createImage, createRows, createText } from '../../base/components'
import { createEmailLayout } from '../../base/layout'
import { marketOrderCompletedContent } from './content'

export function generateMarketOrderCompletedEmail(
  params: MarketOrderCompletedEmailParams
): EmailContent {
  const { locale, shippingName, orderReference, itemTitleI18n } = params
  const { totalAmount, currency, proofImageUrls } = params

  const t = marketOrderCompletedContent[locale]
  const ordersUrl = getMarketOrdersUrl(locale)
  const itemTitle = getLocalizedText(itemTitleI18n, locale)
  const rows = [{ label: t.orderRefLabel, value: orderReference }]
  const hasProof = proofImageUrls.length > 0

  const html = createEmailLayout({
    title: t.title(formatCurrency(totalAmount, currency)),
    preheader: itemTitle,
    locale,
    content: [
      createText(t.greeting(shippingName)),
      createText(t.intro(itemTitle)),
      hasProof ? createText(t.proof) : '',
      ...proofImageUrls.map((url) => createImage(url, t.photoAlt)),
      createRows(rows),
      createButton(t.viewOrderButton, ordersUrl),
    ].join('\n'),
  })

  const text = [
    t.greeting(shippingName),
    t.intro(itemTitle),
    ...(hasProof ? [[t.proof, ...proofImageUrls].join('\n')] : []),
    formatTextRows(rows, locale),
    `${t.viewOrderButton}\n${ordersUrl}`,
  ].join('\n\n')

  return { subject: t.subject(orderReference), html, text }
}
