/**
 * Market Order Completed Email Content
 */

import type { AppLocale } from '@/types'

export interface MarketOrderCompletedContent {
  subject: (orderRef: string) => string
  title: (amount: string) => string
  greeting: (name: string) => string
  intro: (itemTitle: string) => string
  proof: string
  photoAlt: string
  orderRefLabel: string
  viewOrderButton: string
}

export const marketOrderCompletedContent: Record<AppLocale, MarketOrderCompletedContent> = {
  en: {
    subject: (orderRef) => `How your money was used (order ${orderRef})`,
    title: (amount) => `How your ${amount} was used`,
    greeting: (name) => `Hello ${name},`,
    intro: (itemTitle) =>
      `Thank you again for buying “${itemTitle}”. The money you paid has been used.`,
    proof: 'Here is what it was spent on:',
    photoAlt: 'Proof of how the money was used',
    orderRefLabel: 'Order',
    viewOrderButton: 'View my orders',
  },
  zh: {
    subject: (orderRef) => `您支付款项的使用情况（订单 ${orderRef}）`,
    title: (amount) => `您支付的 ${amount} 使用情况`,
    greeting: (name) => `${name}，您好：`,
    intro: (itemTitle) => `再次感谢您购买「${itemTitle}」。您支付的款项已经使用。`,
    proof: '使用情况如下：',
    photoAlt: '资金用途凭证',
    orderRefLabel: '订单编号',
    viewOrderButton: '查看我的订单',
  },
  ua: {
    subject: (orderRef) => `На що пішли ваші кошти (замовлення ${orderRef})`,
    title: (amount) => `На що пішли ваші ${amount}`,
    greeting: () => 'Добрий день!',
    intro: (itemTitle) => `Ще раз дякуємо за замовлення «${itemTitle}». Ваші кошти використано.`,
    proof: 'Ось на що вони пішли:',
    photoAlt: 'Підтвердження використання коштів',
    orderRefLabel: 'Замовлення',
    viewOrderButton: 'Переглянути мої замовлення',
  },
}
