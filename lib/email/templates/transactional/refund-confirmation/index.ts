/**
 * Refund Confirmation Email Template
 *
 * Sent when someone asks for a refund on the tracking page. The refund itself
 * only runs after the recipient opens the link, which proves they control the
 * donor's mailbox (see lib/refund-token.ts).
 */

import { EmailContent, RefundConfirmationEmailParams } from '../../../types'
import { formatCurrency, formatTextRows } from '../../../utils'
import { createButton, createRows, createText } from '../../base/components'
import { createEmailLayout } from '../../base/layout'
import { refundConfirmationContent } from './content'

export function generateRefundConfirmationEmail(
  params: RefundConfirmationEmailParams
): EmailContent {
  const { locale, donorName, donationIds, refundAmount, currency, confirmUrl, expiresInHours } =
    params

  const t = refundConfirmationContent[locale]
  const rows = [
    { label: t.idLabel, value: donationIds.join('\n') },
    { label: t.amountLabel, value: formatCurrency(refundAmount, currency) },
  ]

  const html = createEmailLayout({
    title: t.title,
    preheader: donationIds.join(', '),
    locale,
    content: [
      createText(t.greeting(donorName)),
      createText(t.intro),
      createRows(rows),
      createButton(t.button, confirmUrl),
      createText(t.expiry(expiresInHours)),
      createText(t.ignore),
    ].join('\n'),
  })

  const text = [
    t.greeting(donorName),
    t.intro,
    formatTextRows(rows, locale),
    `${t.button}\n${confirmUrl}`,
    t.expiry(expiresInHours),
    t.ignore,
  ].join('\n\n')

  return { subject: t.title, html, text }
}
