/**
 * Project 4 Completed: what the donations bought for a mother and 8 children.
 * 金额来自 public/content/projects/project-4-aid-*.json 的 itemsV2。
 */

import { createBroadcastContent } from '../../base/broadcast'
import {
  createButton,
  createImage,
  createRows,
  createText,
  emailImageUrl,
} from '../../base/components'

const ambulance = emailImageUrl('apr9-ambulance.jpg')
const food = emailImageUrl('apr9-food.jpg')

export default createBroadcastContent({
  en: {
    title: 'What 7 donations bought for a mother and 8 children',
    preheader: 'Delivered on 9 April 2026.',
    content: `
      ${createText('On 9 April 2026 we drove from Dnipro to the family’s new home and delivered the toys, food and fruit bought with these donations.')}
      ${createImage(ambulance, 'An ambulance with parcels and fruit inside, a team member by the open doors', 'The parcels travelled by ambulance.')}
      ${createRows([
        { label: 'Toys', value: '₴10,187.50' },
        { label: 'Food', value: '₴7,745.56' },
        { label: 'Fuel for the ambulance', value: '₴7,131.93' },
        { label: 'Fruit', value: '₴4,372.10' },
        { label: 'Total', value: '₴29,437.09', strong: true },
      ])}
      ${createText('The seven donations came to $700. Everything together cost about $713.')}
      ${createImage(food, 'Boxes of fruit, bags of food and bottles of oil on the floor', 'Fruit and food at the family’s home.')}
      ${createButton('See photos and receipts', '{{project_url}}')}
    `,
  },
  zh: {
    title: '7 笔捐款买的东西，送到了一位母亲和 8 个孩子家里',
    preheader: '2026 年 4 月 9 日送到。',
    content: `
      ${createText('2026 年 4 月 9 日，我们从第聂伯罗出发，把大家捐款买的东西送到了这家人的新家。')}
      ${createImage(ambulance, '救护车里放着包裹和水果，一名工作人员站在车门旁', '包裹是用救护车运过去的。')}
      ${createRows([
        { label: '玩具', value: '₴10,187.50' },
        { label: '食物', value: '₴7,745.56' },
        { label: '救护车汽油', value: '₴7,131.93' },
        { label: '水果', value: '₴4,372.10' },
        { label: '合计', value: '₴29,437.09', strong: true },
      ])}
      ${createText('7 笔捐款共 $700，这次一共花了约 $713。')}
      ${createImage(food, '地板上放着几箱水果、几袋食物和两桶油', '送到家里的水果和食物。')}
      ${createButton('查看照片和收据', '{{project_url}}')}
    `,
  },
  ua: {
    title: 'Що купили на 7 донатів для мами та 8 дітей',
    preheader: 'Доставлено 9 квітня 2026 року.',
    content: `
      ${createText('9 квітня 2026 року ми виїхали з Дніпра й привезли родині в новий дім усе, що купили на ці донати.')}
      ${createImage(ambulance, 'У машині швидкої лежать посилки та фрукти, біля дверей стоїть працівник команди', 'Посилки везли машиною швидкої допомоги.')}
      ${createRows([
        { label: 'Іграшки', value: '10 187,50 ₴' },
        { label: 'Продукти', value: '7 745,56 ₴' },
        { label: 'Пальне для швидкої', value: '7 131,93 ₴' },
        { label: 'Фрукти', value: '4 372,10 ₴' },
        { label: 'Разом', value: '29 437,09 ₴', strong: true },
      ])}
      ${createText('Сім донатів — це $700. Усе разом коштувало близько $713.')}
      ${createImage(food, 'На підлозі ящики фруктів, пакети з продуктами та дві пляшки олії', 'Фрукти та інші продукти в новому домі родини.')}
      ${createButton('Переглянути фото й чеки', '{{project_url}}')}
    `,
  },
})
