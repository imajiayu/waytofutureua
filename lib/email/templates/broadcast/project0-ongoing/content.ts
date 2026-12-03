/**
 * Project 0 Ongoing: the rehabilitation center still needs donations.
 * 账目来自 public/content/projects/project-0-*.json（2025 年 1 至 9 月）。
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

const fitting = emailImageUrl('rehab-fitting.jpg')
const motorcycle = emailImageUrl('rehab-motorcycle.jpg')

export default createBroadcastContent({
  en: {
    title: 'Fitting prostheses by flashlight',
    preheader: 'The rehabilitation center in Dnipro is free for wounded soldiers and civilians.',
    content: `
      ${createText('During the worst blackouts, the Way to Health rehabilitation center in Dnipro kept fitting wounded people with prostheses, using flashlights and generators.')}
      ${createImage(fitting, 'A specialist measures a prosthetic leg')}
      ${createText('The center opened in August 2022. Rehabilitation is free for wounded soldiers and civilians, and the center has treated more than 1,600 patients.')}
      ${createImage(motorcycle, 'A man with a prosthetic leg on a motorcycle', 'With his prosthesis, this patient can ride a motorcycle again.')}
      ${createHeading('The center’s accounts, January to September 2025 (in hryvnias)')}
      ${createRows([
        { label: 'Spent', value: '9,876,312' },
        { label: 'Paid by the government', value: '4,094,633' },
        { label: 'Donations', value: '2,473,138' },
        { label: 'Not covered', value: '3,308,541', strong: true },
      ])}
      ${createText('Any amount helps.')}
      ${createButton('Donate to this project', '{{project_url}}', 'donate')}
    `,
  },
  zh: {
    title: '停电时，他们打着手电筒给伤员装假肢',
    preheader: '第聂伯罗的这家康复中心，免费为受伤的军人和平民做康复。',
    content: `
      ${createText('停电最严重的时候，第聂伯罗的「健康之路」康复中心靠手电筒和发电机继续工作，让伤员按时装上假肢。')}
      ${createImage(fitting, '工作人员在量一条假肢')}
      ${createText('中心 2022 年 8 月开业，免费为受伤的军人和平民做康复，已经接待了 1,600 多名患者。')}
      ${createImage(motorcycle, '装了假肢的患者坐在摩托车上', '装上假肢后，这位患者重新骑上了摩托车。')}
      ${createHeading('2025 年 1 至 9 月收支（格里夫纳）')}
      ${createRows([
        { label: '支出', value: '9,876,312' },
        { label: '政府补偿', value: '4,094,633' },
        { label: '收到的捐赠', value: '2,473,138' },
        { label: '缺口', value: '3,308,541', strong: true },
      ])}
      ${createText('如果您愿意支持，金额不限。')}
      ${createButton('给这个项目捐款', '{{project_url}}', 'donate')}
    `,
  },
  ua: {
    title: 'Протези при світлі ліхтариків',
    preheader:
      'Реабілітаційний центр у Дніпрі безкоштовно приймає поранених військових і цивільних.',
    content: `
      ${createText('Під час найтяжчих відключень світла реабілітаційний центр «Шлях до здоров’я» у Дніпрі не припиняв ставити пораненим протези. Працювали з ліхтариками та генераторами.')}
      ${createImage(fitting, 'Фахівець вимірює протез ноги')}
      ${createText('Центр відкрився у серпні 2022 року. Реабілітація для поранених військових і цивільних безкоштовна, тут уже прийняли понад 1600 пацієнтів.')}
      ${createImage(motorcycle, 'Чоловік із протезом ноги на мотоциклі', 'З протезом цей пацієнт знову їздить на мотоциклі.')}
      ${createHeading('Рахунки центру за січень–вересень 2025 року, у гривнях')}
      ${createRows([
        { label: 'Витрати', value: '9 876 312' },
        { label: 'Компенсація від держави', value: '4 094 633' },
        { label: 'Благодійні внески', value: '2 473 138' },
        { label: 'Бракує', value: '3 308 541', strong: true },
      ])}
      ${createText('Підтримати проєкт можна будь-якою сумою.')}
      ${createButton('Підтримати проєкт', '{{project_url}}', 'donate')}
    `,
  },
})
