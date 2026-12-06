import { sendEmail } from '../send'
import { generateRefundConfirmationEmail } from '../templates/transactional/refund-confirmation'
import { RefundConfirmationEmailParams } from '../types'

export async function sendRefundConfirmationEmail(params: RefundConfirmationEmailParams) {
  const { subject, html, text } = generateRefundConfirmationEmail(params)
  return sendEmail({
    to: params.to,
    locale: params.locale,
    subject,
    html,
    text,
    category: 'EMAIL',
    label: 'refund confirmation',
  })
}
