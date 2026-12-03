/**
 * Payment Success Email Template
 *
 * Sent right after a successful payment. The donation ID is the one thing the
 * donor has to keep, so it comes first and largest.
 */

import { DonationItem, EmailContent, PaymentSuccessEmailParams } from '../../../types'
import { formatCurrency, formatTextRows, getLocalizedText, getTrackingUrl } from '../../../utils'
import {
  createButton,
  createDonationNumber,
  createHeading,
  createImage,
  createRows,
  createText,
  emailImageUrl,
} from '../../base/components'
import { createEmailLayout } from '../../base/layout'
import { paymentSuccessContent } from './content'

/** Group an order's donations by project, keeping their order. */
function groupByProject(donations: DonationItem[], projectName: (d: DonationItem) => string) {
  const groups = new Map<string, DonationItem[]>()
  for (const donation of donations) {
    const name = projectName(donation)
    groups.set(name, [...(groups.get(name) ?? []), donation])
  }
  return [...groups]
}

export function generatePaymentSuccessEmail(params: PaymentSuccessEmailParams): EmailContent {
  const { locale, donorName, donations, totalAmount, currency } = params

  const t = paymentSuccessContent[locale]
  const trackingUrl = getTrackingUrl(locale)
  const total = formatCurrency(totalAmount, currency)
  const title = t.title(total)
  const ids = donations.map((d) => d.donationPublicId)

  const groups = groupByProject(donations, (d) => getLocalizedText(d.projectNameI18n, locale)).map(
    ([name, items]) => ({
      name,
      rows: items.map((d) => ({
        label: d.donationPublicId,
        value: formatCurrency(d.amount, currency),
      })),
    })
  )

  const details =
    donations.length === 1
      ? [
          createDonationNumber(ids[0]),
          createRows([
            { label: t.projectLabel, value: groups[0].name },
            { label: t.amountLabel, value: total },
          ]),
        ]
      : [
          ...groups.flatMap(({ name, rows }) => [createHeading(name), createRows(rows)]),
          createRows([{ label: t.totalLabel, value: total, strong: true }]),
        ]

  const html = createEmailLayout({
    title,
    preheader: ids.join(', '),
    locale,
    content: [
      createText(t.greeting(donorName)),
      createText(t.intro(donations.length)),
      ...details,
      createText(t.track),
      createButton(t.trackingButton, trackingUrl),
      createText(t.afterwards),
      createImage(emailImageUrl('number-sheet.jpg'), t.photoAlt, t.photoCaption),
    ].join('\n'),
  })

  const text = [
    t.greeting(donorName),
    t.intro(donations.length),
    ...groups.map(({ name, rows }) => `${name}\n${formatTextRows(rows, locale)}`),
    formatTextRows([{ label: t.totalLabel, value: total }], locale),
    `${t.track}\n${trackingUrl}`,
    t.afterwards,
  ].join('\n\n')

  return { subject: title, html, text }
}
