/**
 * Project 3 Completed: Christmas gifts for 70 children in Dnipro.
 * 数量和金额来自 public/content/projects/project-3-supplies-*.json。
 */

import { createBroadcastContent } from '../../base/broadcast'
import {
  createButton,
  createImage,
  createRows,
  createText,
  emailImageUrl,
} from '../../base/components'

const sheet = emailImageUrl('gifts-sheet.jpg')

export default createBroadcastContent({
  en: {
    title: '70 Christmas gifts for children in Dnipro',
    preheader: 'What the children asked for, and what it cost.',
    content: `
      ${createText('For Christmas 2025 we visited two children’s shelters and a home for mothers and children in Dnipro. We collected wish lists from 70 children and bought the gifts from those lists.')}
      ${createRows([
        { label: 'Large Kinder eggs', value: '14' },
        { label: 'LEGO sets', value: '13' },
        { label: 'Nerf toy guns', value: '13' },
        { label: 'Five Nights at Freddy’s toys', value: '8' },
        { label: 'Large dolls', value: '6' },
        { label: 'Remote control cars', value: '4' },
        { label: 'Slime and makeup bag sets', value: '4' },
        { label: 'Pillow toys', value: '4' },
        { label: 'Teddy bears', value: '4' },
        { label: 'Total', value: '70', strong: true },
      ])}
      ${createText('Together they cost 48,375 hryvnias, about $1,075.')}
      ${createImage(sheet, 'A team member holds a sheet of paper with a donation ID', 'We took photos with the donation IDs. This is one of them.')}
      ${createButton('See the project', '{{project_url}}')}
    `,
  },
  zh: {
    title: '送给第聂伯罗孩子们的 70 份圣诞礼物',
    preheader: '孩子们想要什么，一共花了多少钱。',
    content: `
      ${createText('2025 年圣诞节前，我们走访了第聂伯罗的两家儿童庇护所和一家母子之家，收集了 70 个孩子的愿望清单，再照着清单买礼物。')}
      ${createRows([
        { label: '大号奇趣蛋', value: '14' },
        { label: '乐高', value: '13' },
        { label: 'Nerf 玩具枪', value: '13' },
        { label: '玩具熊的五夜后宫玩具', value: '8' },
        { label: '大娃娃', value: '6' },
        { label: '遥控汽车', value: '4' },
        { label: '史莱姆化妆包套装', value: '4' },
        { label: '玩具枕头', value: '4' },
        { label: '毛绒小熊', value: '4' },
        { label: '合计', value: '70', strong: true },
      ])}
      ${createText('一共花了 48,375 格里夫纳，约 $1,075。')}
      ${createImage(sheet, '工作人员举着印有捐赠编号的纸', '我们举着捐赠编号拍了照，这是其中一张。')}
      ${createButton('查看项目', '{{project_url}}')}
    `,
  },
  ua: {
    title: '70 різдвяних подарунків для дітей у Дніпрі',
    preheader: 'Що просили діти та скільки це коштувало.',
    content: `
      ${createText('Перед Різдвом 2025 року ми відвідали у Дніпрі два дитячі притулки та дім матері і дитини. Ми зібрали побажання 70 дітей і купили подарунки за цими списками.')}
      ${createRows([
        { label: 'Великі Kinder', value: '14' },
        { label: 'Набори LEGO', value: '13' },
        { label: 'Іграшкові пістолети Nerf', value: '13' },
        { label: 'Іграшки FNAF', value: '8' },
        { label: 'Великі ляльки', value: '6' },
        { label: 'Машинки на пульті', value: '4' },
        { label: 'Слайми з косметичками', value: '4' },
        { label: 'Подушки-іграшки', value: '4' },
        { label: 'Плюшеві ведмедики', value: '4' },
        { label: 'Разом', value: '70', strong: true },
      ])}
      ${createText('Разом вони коштували 48 375 гривень, приблизно $1075.')}
      ${createImage(sheet, 'Працівник команди тримає аркуш з ID донату', 'Ми фотографувалися з ID донатів. Це одне з таких фото.')}
      ${createButton('Переглянути проєкт', '{{project_url}}')}
    `,
  },
})
