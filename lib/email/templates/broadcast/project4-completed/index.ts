import type { EmailTemplate } from '../../types'

/**
 * Project 4 Completed - Aid for Single Mother with 8 Children
 * Notify subscribers about the successful completion of the family aid project
 */
const template: EmailTemplate = {
  name: 'Aid for Single Mother Family - Completed',
  fileName: 'project4-completed',
  subject: {
    en: 'What 7 donations bought for a mother and 8 children',
    zh: '7 笔捐款买的东西，送到了一位母亲和 8 个孩子家里',
    ua: 'Що купили на 7 донатів для мами та 8 дітей',
  },
  projectId: '4',
}

export default template
