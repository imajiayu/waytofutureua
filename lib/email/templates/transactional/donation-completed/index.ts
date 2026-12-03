/**
 * Donation Completed Email Template
 *
 * Sent when an admin marks a donation as completed. The photo from the project
 * is the point of this email, so it comes right after the greeting.
 */

import { DonationCompletedEmailParams, EmailContent } from '../../../types'
import { formatCurrency, formatTextRows, getLocalizedText, getTrackingUrl } from '../../../utils'
import { createButton, createImage, createRows, createText } from '../../base/components'
import { createEmailLayout } from '../../base/layout'
import { donationCompletedContent } from './content'

export function generateDonationCompletedEmail(params: DonationCompletedEmailParams): EmailContent {
  const { locale, donorName, projectNameI18n, donationIds, totalAmount, currency, resultImageUrl } =
    params

  const t = donationCompletedContent[locale]
  const trackingUrl = getTrackingUrl(locale)
  const projectName = getLocalizedText(projectNameI18n, locale)
  const amount = formatCurrency(totalAmount, currency)
  const title = t.title(amount)
  const intro = resultImageUrl ? t.withPhoto(projectName) : t.withoutPhoto(projectName)
  const rows = [
    { label: t.idLabel, value: donationIds.join('\n') },
    { label: t.projectLabel, value: projectName },
    { label: t.amountLabel, value: amount },
  ]

  const html = createEmailLayout({
    title,
    preheader: donationIds.join(', '),
    locale,
    content: [
      createText(t.greeting(donorName)),
      createText(intro),
      resultImageUrl ? createImage(resultImageUrl, t.photoAlt) : '',
      createRows(rows),
      createButton(t.trackingButton, trackingUrl),
      createText(t.thanks),
    ].join('\n'),
  })

  const text = [
    t.greeting(donorName),
    resultImageUrl ? `${intro}\n${resultImageUrl}` : intro,
    formatTextRows(rows, locale),
    `${t.trackingButton}\n${trackingUrl}`,
    t.thanks,
  ].join('\n\n')

  return { subject: title, html, text }
}
