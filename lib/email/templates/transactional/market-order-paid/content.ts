/**
 * Market Order Paid Email Content
 */

import type { AppLocale } from '@/types'

export interface MarketOrderPaidContent {
  subject: (orderRef: string) => string
  title: string
  greeting: (name: string) => string
  intro: (itemTitle: string) => string
  orderRefLabel: string
  quantityLabel: string
  totalLabel: string
  shippingToLabel: string
  viewOrderButton: string
}

export const marketOrderPaidContent: Record<AppLocale, MarketOrderPaidContent> = {
  en: {
    subject: (orderRef) => `Payment received for order ${orderRef}`,
    title: 'We received your payment',
    greeting: (name) => `Hello ${name},`,
    intro: (itemTitle) =>
      `Thank you for buying “${itemTitle}”. We will email you a tracking number when your order ships.`,
    orderRefLabel: 'Order',
    quantityLabel: 'Quantity',
    totalLabel: 'Total',
    shippingToLabel: 'Ship to',
    viewOrderButton: 'View my orders',
  },
  zh: {
    subject: (orderRef) => `已收到您的付款（订单 ${orderRef}）`,
    title: '已收到您的付款',
    greeting: (name) => `${name}，您好：`,
    intro: (itemTitle) => `感谢您购买「${itemTitle}」。寄出后，我们会将快递单号发给您。`,
    orderRefLabel: '订单编号',
    quantityLabel: '数量',
    totalLabel: '合计',
    shippingToLabel: '寄往',
    viewOrderButton: '查看我的订单',
  },
  ua: {
    subject: (orderRef) => `Ми отримали вашу оплату (замовлення ${orderRef})`,
    title: 'Ми отримали вашу оплату',
    greeting: () => 'Добрий день!',
    intro: (itemTitle) =>
      `Дякуємо за замовлення «${itemTitle}». Коли відправимо посилку, надішлемо вам трек-номер.`,
    orderRefLabel: 'Замовлення',
    quantityLabel: 'Кількість',
    totalLabel: 'Разом',
    shippingToLabel: 'Адреса доставки',
    viewOrderButton: 'Переглянути мої замовлення',
  },
}
