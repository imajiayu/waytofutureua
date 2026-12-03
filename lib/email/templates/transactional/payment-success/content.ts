/**
 * Payment Success Email Content
 */

import type { AppLocale } from '@/types'

export interface PaymentSuccessContent {
  title: (amount: string) => string
  greeting: (name: string) => string
  intro: (count: number) => string
  projectLabel: string
  amountLabel: string
  totalLabel: string
  track: string
  trackingButton: string
  afterwards: string
  photoAlt: string
  photoCaption: string
}

export const paymentSuccessContent: Record<AppLocale, PaymentSuccessContent> = {
  en: {
    title: (amount) => `We received your donation of ${amount}`,
    greeting: (name) => `Hello ${name},`,
    intro: (count) =>
      count === 1
        ? 'Thank you for your donation. This is your donation ID:'
        : 'Thank you for your donation. These are your donation IDs:',
    projectLabel: 'Project',
    amountLabel: 'Amount',
    totalLabel: 'Total',
    track:
      'You can check on your donation at any time. You will need your donation ID and the email address where you received this message.',
    trackingButton: 'Check my donation',
    afterwards:
      'We will email you again when your donation has been used. Any photos or videos will be on the page linked above.',
    photoAlt: 'Hands holding a sheet of paper with a donation ID and a date',
    photoCaption:
      "When we deliver aid, we often print the donation ID on a sheet of paper and take a photo with it. This photo was taken on 9 April 2026 and shows another donor's ID.",
  },
  zh: {
    title: (amount) => `已收到您的捐款 ${amount}`,
    greeting: (name) => `${name}，您好：`,
    intro: () => '谢谢您的捐款。付款已经成功，这是您的捐赠编号：',
    projectLabel: '项目',
    amountLabel: '金额',
    totalLabel: '合计',
    track: '您可以用捐赠编号和收到本邮件的邮箱，随时查询进度。',
    trackingButton: '查询捐赠',
    afterwards: '捐款使用后，我们会再发邮件通知您。如有现场照片或视频，也可以在查询页查看。',
    photoAlt: '一双手举着印有捐赠编号和日期的纸',
    photoCaption:
      '交付时，我们常把捐赠编号印在纸上拍照。这张拍于 2026 年 4 月 9 日，纸上是另一位捐赠人的编号。',
  },
  ua: {
    title: (amount) => `Ми отримали ваш донат на ${amount}`,
    greeting: () => 'Добрий день!',
    intro: (count) =>
      count === 1
        ? 'Дякуємо. Оплата пройшла успішно. Ось ID вашого донату:'
        : 'Дякуємо. Оплата пройшла успішно. Ось ID ваших донатів:',
    projectLabel: 'Проєкт',
    amountLabel: 'Сума',
    totalLabel: 'Разом',
    track:
      'За ID та цією електронною адресою можна будь-коли перевірити, на якому етапі ваш донат.',
    trackingButton: 'Відстежити донат',
    afterwards:
      'Коли донат використають, ми напишемо вам ще раз. Якщо будуть фото або відео, вони з’являться на тій самій сторінці.',
    photoAlt: 'Руки тримають аркуш з ID донату та датою',
    photoCaption:
      'Ми часто друкуємо ID донату на аркуші й фотографуємо його під час передачі допомоги. Це фото зроблено 9 квітня 2026 року, на ньому ID іншого донату.',
  },
}
