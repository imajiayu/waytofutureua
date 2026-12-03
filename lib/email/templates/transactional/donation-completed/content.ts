/**
 * Donation Completed Email Content
 */

import type { AppLocale } from '@/types'

export interface DonationCompletedContent {
  title: (amount: string) => string
  greeting: (name: string) => string
  withPhoto: (projectName: string) => string
  withoutPhoto: (projectName: string) => string
  photoAlt: string
  idLabel: string
  projectLabel: string
  amountLabel: string
  trackingButton: string
  thanks: string
}

export const donationCompletedContent: Record<AppLocale, DonationCompletedContent> = {
  en: {
    title: (amount) => `Your ${amount} donation has been used`,
    greeting: (name) => `Hello ${name},`,
    withPhoto: (projectName) =>
      `Your donation to “${projectName}” has been used. Here is a photo from the project:`,
    withoutPhoto: (projectName) =>
      `Your donation to “${projectName}” has been used. You can see the details on our website with your donation ID and email address.`,
    photoAlt: 'Photo from the project',
    idLabel: 'Donation ID',
    projectLabel: 'Project',
    amountLabel: 'Amount',
    trackingButton: 'See donation details',
    thanks: 'Thank you for your help.',
  },
  zh: {
    title: (amount) => `您的捐款 ${amount} 已使用`,
    greeting: (name) => `${name}，您好：`,
    withPhoto: (projectName) => `您的捐款已用于「${projectName}」项目，以下是现场照片：`,
    withoutPhoto: (projectName) =>
      `您的捐款已用于「${projectName}」项目。您可以用捐赠编号和收到本邮件的邮箱查看记录。`,
    photoAlt: '这笔捐赠的现场照片',
    idLabel: '捐赠编号',
    projectLabel: '项目',
    amountLabel: '金额',
    trackingButton: '查看捐赠记录',
    thanks: '谢谢您的帮助。',
  },
  ua: {
    title: (amount) => `Ваш донат на ${amount} використано`,
    greeting: () => 'Добрий день!',
    withPhoto: (projectName) => `Ми використали ваш донат на проєкт «${projectName}». Ось фото:`,
    withoutPhoto: (projectName) =>
      `Ми використали ваш донат на проєкт «${projectName}». Деталі можна переглянути за ID донату та цією електронною адресою.`,
    photoAlt: 'Фото результату вашого донату',
    idLabel: 'ID донату',
    projectLabel: 'Проєкт',
    amountLabel: 'Сума',
    trackingButton: 'Переглянути деталі',
    thanks: 'Дякуємо за вашу допомогу.',
  },
}
