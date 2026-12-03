/**
 * Project 5 Completed: five hot meal distributions in Dnipro.
 * 日期和地点来自 public/content/projects/project-5-*.json 的 events。
 */

import { createBroadcastContent } from '../../base/broadcast'
import {
  createButton,
  createHeading,
  createImage,
  createRows,
  createText,
  emailImageUrl,
} from '../../base/components'

const pot = emailImageUrl('meals-pot.jpg')
const queue = emailImageUrl('meals-queue.jpg')

export default createBroadcastContent({
  en: {
    title: 'Five days of hot meals in Dnipro',
    preheader: 'Volunteers cooked and served on the street from March to May 2026.',
    content: `
      ${createText('When the power goes out in Dnipro, electric stoves and elevators stop working. Many older people who live alone cannot cook. From March to May 2026, volunteers cooked and served hot meals on the street five times.')}
      ${createImage(pot, 'A gloved hand fills a container with hot pasta')}
      ${createHeading('Where and when')}
      ${createRows([
        { label: '7 March', value: 'Kalynova Street' },
        { label: '20 March', value: 'Berezynska Street' },
        { label: '28 March', value: 'Kalynova Street' },
        { label: '10 April', value: 'Berezynska Street' },
        { label: '9 May', value: 'Kalynova Street' },
      ])}
      ${createImage(queue, 'People queue for food on a square, seen from behind', 'The queue at one of the distributions.')}
      ${createText('Three donations to this project came to $700. The receipts are on the project page.')}
      ${createButton('See photos and receipts', '{{project_url}}')}
    `,
  },
  zh: {
    title: '第聂伯罗街头的 5 次热餐',
    preheader: '2026 年 3 月到 5 月，志愿者在街头做饭、分餐。',
    content: `
      ${createText('第聂伯罗一停电，电炉和电梯就不能用，许多独居老人没法做饭。2026 年 3 月到 5 月，志愿者在街头做了 5 次热餐，分给附近居民。')}
      ${createImage(pot, '戴手套的手把热面装进餐盒')}
      ${createHeading('时间和地点')}
      ${createRows([
        { label: '3 月 7 日', value: '卡利诺瓦街' },
        { label: '3 月 20 日', value: '别列津斯卡街' },
        { label: '3 月 28 日', value: '卡利诺瓦街' },
        { label: '4 月 10 日', value: '别列津斯卡街' },
        { label: '5 月 9 日', value: '卡利诺瓦街' },
      ])}
      ${createImage(queue, '居民在广场上排队领餐的背影', '其中一次分餐时的队伍。')}
      ${createText('这个项目收到 3 笔捐款，共 $700。收据都在项目页面上。')}
      ${createButton('查看照片和收据', '{{project_url}}')}
    `,
  },
  ua: {
    title: 'П’ять роздач гарячих обідів у Дніпрі',
    preheader: 'З березня до травня 2026 року волонтери готували й роздавали обіди просто неба.',
    content: `
      ${createText('Коли у Дніпрі зникає світло, не працюють електроплити та ліфти. Багато самотніх літніх людей не можуть приготувати їжу. З березня до травня 2026 року волонтери п’ять разів готували й роздавали гарячі обіди просто неба.')}
      ${createImage(pot, 'Рука в рукавичці накладає гарячі макарони в контейнер')}
      ${createHeading('Де і коли')}
      ${createRows([
        { label: '7 березня', value: 'вулиця Калинова' },
        { label: '20 березня', value: 'вулиця Березинська' },
        { label: '28 березня', value: 'вулиця Калинова' },
        { label: '10 квітня', value: 'вулиця Березинська' },
        { label: '9 травня', value: 'вулиця Калинова' },
      ])}
      ${createImage(queue, 'Люди стоять у черзі по їжу, вид зі спини', 'Черга під час однієї з роздач.')}
      ${createText('Три донати на цей проєкт склали $700. Чеки є на сторінці проєкту.')}
      ${createButton('Переглянути фото й чеки', '{{project_url}}')}
    `,
  },
})
