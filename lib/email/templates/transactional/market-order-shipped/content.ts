/**
 * Market Order Shipped Email Content
 */

import type { AppLocale } from '@/types'

export interface MarketOrderShippedContent {
  subject: (orderRef: string) => string
  title: string
  greeting: (name: string) => string
  intro: (itemTitle: string) => string
  trackingNumberLabel: string
  carrierLabel: string
  orderRefLabel: string
  shippingToLabel: string
  photoAlt: string
  viewOrderButton: string
}

export const marketOrderShippedContent: Record<AppLocale, MarketOrderShippedContent> = {
  en: {
    subject: (orderRef) => `Your order has shipped (${orderRef})`,
    title: 'Your order has shipped',
    greeting: (name) => `Hello ${name},`,
    intro: (itemTitle) => `“${itemTitle}” is on its way to you.`,
    trackingNumberLabel: 'Tracking number',
    carrierLabel: 'Carrier',
    orderRefLabel: 'Order',
    shippingToLabel: 'Ship to',
    photoAlt: 'Photo of the shipped parcel',
    viewOrderButton: 'View my orders',
  },
  zh: {
    subject: (orderRef) => `您的订单已寄出（${orderRef}）`,
    title: '您的订单已寄出',
    greeting: (name) => `${name}，您好：`,
    intro: (itemTitle) => `「${itemTitle}」已经寄出。`,
    trackingNumberLabel: '快递单号',
    carrierLabel: '快递公司',
    orderRefLabel: '订单编号',
    shippingToLabel: '寄往',
    photoAlt: '寄出时拍的包裹照片',
    viewOrderButton: '查看我的订单',
  },
  ua: {
    subject: (orderRef) => `Ваше замовлення відправлено (${orderRef})`,
    title: 'Ваше замовлення відправлено',
    greeting: () => 'Добрий день!',
    intro: (itemTitle) => `«${itemTitle}» уже в дорозі до вас.`,
    trackingNumberLabel: 'Трек-номер',
    carrierLabel: 'Перевізник',
    orderRefLabel: 'Замовлення',
    shippingToLabel: 'Адреса доставки',
    photoAlt: 'Фото відправленої посилки',
    viewOrderButton: 'Переглянути мої замовлення',
  },
}
