import type { EmailTemplate } from '../../types'

/**
 * Project 3 Completed - Christmas Gift Program Success
 * Notify subscribers about the successful completion of the Christmas gift project
 */
const template: EmailTemplate = {
  name: 'Christmas Gift Project Completed',
  fileName: 'project3-completed',
  subject: {
    en: '70 Christmas gifts for children in Dnipro',
    zh: '送给第聂伯罗孩子们的 70 份圣诞礼物',
    ua: '70 різдвяних подарунків для дітей у Дніпрі',
  },
  projectId: '3',
}

export default template
