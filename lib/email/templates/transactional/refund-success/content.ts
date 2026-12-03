/**
 * Refund Success Email Content
 */

import type { AppLocale } from '@/types'

export interface RefundSuccessContent {
  title: (amount: string) => string
  greeting: (name: string) => string
  intro: string
  idLabel: string
  amountLabel: string
  arrival: string
}

export const refundSuccessContent: Record<AppLocale, RefundSuccessContent> = {
  en: {
    title: (amount) => `Your refund of ${amount} has been sent`,
    greeting: (name) => `Hello ${name},`,
    intro: 'We have refunded your donation.',
    idLabel: 'Donation ID',
    amountLabel: 'Refunded',
    arrival: 'How soon the money arrives depends on your bank or payment service.',
  },
  zh: {
    title: (amount) => `${amount} 已退款`,
    greeting: (name) => `${name}，您好：`,
    intro: '我们已经为您办理退款，捐赠编号和金额如下：',
    idLabel: '捐赠编号',
    amountLabel: '退款金额',
    arrival: '到账时间以您的银行或支付平台为准。',
  },
  ua: {
    title: (amount) => `Повернуто ${amount}`,
    greeting: () => 'Добрий день!',
    intro: 'Ми повернули гроші за ваш донат.',
    idLabel: 'ID донату',
    amountLabel: 'Повернуто',
    arrival: 'Коли надійдуть гроші, залежить від вашого банку або платіжного сервісу.',
  },
}
