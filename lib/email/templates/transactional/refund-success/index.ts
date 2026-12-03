/**
 * Refund Success Email Template
 *
 * A refund covers a whole order, which can span two projects, so the email
 * lists donation IDs instead of naming a project.
 */

import { EmailContent, RefundSuccessEmailParams } from '../../../types'
import { formatCurrency, formatTextRows } from '../../../utils'
import { createRows, createText } from '../../base/components'
import { createEmailLayout } from '../../base/layout'
import { refundSuccessContent } from './content'

export function generateRefundSuccessEmail(params: RefundSuccessEmailParams): EmailContent {
  const { locale, donorName, donationIds, refundAmount, currency } = params

  const t = refundSuccessContent[locale]
  const amount = formatCurrency(refundAmount, currency)
  const title = t.title(amount)
  const rows = [
    { label: t.idLabel, value: donationIds.join('\n') },
    { label: t.amountLabel, value: amount },
  ]

  const html = createEmailLayout({
    title,
    preheader: donationIds.join(', '),
    locale,
    content: [
      createText(t.greeting(donorName)),
      createText(t.intro),
      createRows(rows),
      createText(t.arrival),
    ].join('\n'),
  })

  const text = [t.greeting(donorName), t.intro, formatTextRows(rows, locale), t.arrival].join(
    '\n\n'
  )

  return { subject: title, html, text }
}
