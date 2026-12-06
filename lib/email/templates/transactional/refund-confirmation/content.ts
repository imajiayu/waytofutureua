/**
 * Refund Confirmation Email Content
 */

import type { AppLocale } from '@/types'

export interface RefundConfirmationContent {
  title: string
  greeting: (name: string) => string
  intro: string
  idLabel: string
  amountLabel: string
  button: string
  expiry: (hours: number) => string
  ignore: string
}

export const refundConfirmationContent: Record<AppLocale, RefundConfirmationContent> = {
  en: {
    title: 'Please confirm your refund request',
    greeting: (name) => `Hello ${name},`,
    intro:
      'We received a request to refund the donation below. Nothing has been refunded yet: the refund starts only after you confirm.',
    idLabel: 'Donation ID',
    amountLabel: 'Amount to refund',
    button: 'Confirm refund',
    expiry: (hours) => `This link works for ${hours} hours.`,
    ignore: 'If you did not ask for a refund, ignore this email. Your donation stays as it is.',
  },
  zh: {
    title: '请确认退款申请',
    greeting: (name) => `${name}，您好：`,
    intro: '我们收到了以下捐赠的退款申请。目前尚未退款，您确认后才会办理。',
    idLabel: '捐赠编号',
    amountLabel: '申请退款金额',
    button: '确认退款',
    expiry: (hours) => `此链接 ${hours} 小时内有效。`,
    ignore: '如果这不是您本人的申请，请忽略这封邮件，您的捐赠不会受到影响。',
  },
  ua: {
    title: 'Підтвердіть запит на повернення коштів',
    greeting: () => 'Добрий день!',
    intro:
      'Ми отримали запит на повернення коштів за донат нижче. Гроші ще не повернуто: повернення почнеться лише після вашого підтвердження.',
    idLabel: 'ID донату',
    amountLabel: 'Сума до повернення',
    button: 'Підтвердити повернення',
    expiry: (hours) => `Посилання діє ${hours} год.`,
    ignore:
      'Якщо ви не надсилали цей запит, просто проігноруйте лист. З вашим донатом нічого не станеться.',
  },
}
