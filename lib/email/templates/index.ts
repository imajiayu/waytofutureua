// ==================== 静态模板注册表 ====================
// 在 Vercel serverless 环境中，fs 模块无法正常工作
// 因此需要静态注册所有可用的模板和内容
//
// 添加新模板步骤：
// 1. 在 broadcast/{template-name}/ 创建 index.ts（名称、主题）和 content.ts（三语正文）
// 2. 在下方导入，加到 REGISTERED_TEMPLATES 和 TEMPLATE_CONTENTS

import { logger } from '@/lib/logger'

import project0Ongoing from './broadcast/project0-ongoing'
import project0OngoingContent from './broadcast/project0-ongoing/content'
import project3Completed from './broadcast/project3-completed'
import project3CompletedContent from './broadcast/project3-completed/content'
import project4Completed from './broadcast/project4-completed'
import project4CompletedContent from './broadcast/project4-completed/content'
import project5Completed from './broadcast/project5-completed'
import project5CompletedContent from './broadcast/project5-completed/content'
import type { EmailTemplate, TemplateContent } from './types'

const REGISTERED_TEMPLATES: EmailTemplate[] = [
  project0Ongoing,
  project3Completed,
  project4Completed,
  project5Completed,
]

// 三种语言的内容
const TEMPLATE_CONTENTS: Record<string, TemplateContent> = {
  'project0-ongoing': project0OngoingContent,
  'project3-completed': project3CompletedContent,
  'project4-completed': project4CompletedContent,
  'project5-completed': project5CompletedContent,
}

/**
 * 获取所有可用的邮件模板
 * 使用静态注册表（兼容 Vercel serverless）
 * @returns 模板列表（name + fileName）
 */
export function getAvailableTemplates(): { name: string; fileName: string }[] {
  return REGISTERED_TEMPLATES.map((t) => ({
    name: t.name,
    fileName: t.fileName,
  }))
}

/**
 * 加载指定的邮件模板定义
 * 使用静态注册表查找
 * @param fileName - 模板文件夹名称
 * @returns 模板定义或 null
 */
export function getEmailTemplate(fileName: string): EmailTemplate | null {
  const template = REGISTERED_TEMPLATES.find((t) => t.fileName === fileName)
  if (!template) {
    logger.error('EMAIL', 'Template not found', { fileName })
    return null
  }
  return template
}

/**
 * 加载模板的 HTML 内容（三种语言）
 * 使用静态导入的内容（兼容 Vercel serverless）
 * @param templateName - 模板名称
 * @returns 三种语言的内容
 */
export function loadTemplateContent(templateName: string): TemplateContent | null {
  const content = TEMPLATE_CONTENTS[templateName]
  if (!content) {
    logger.error('EMAIL', 'Template content not found', { templateName })
    return null
  }
  return content
}

/**
 * 替换模板变量
 * @param content - HTML 内容
 * @param variables - 变量映射（如 { unsubscribe_url: "..." }）
 * @returns 替换后的内容
 */
export function replaceTemplateVariables(
  content: string,
  variables: Record<string, string>
): string {
  let result = content

  // 替换所有 {{variable_name}} 格式的变量
  Object.entries(variables).forEach(([key, value]) => {
    const regex = new RegExp(`{{\\s*${key}\\s*}}`, 'g')
    result = result.replace(regex, value)
  })

  return result
}

/**
 * 获取完整的邮件模板（定义 + 内容）
 * @param fileName - 模板文件夹名称
 * @returns 模板定义和内容，或 null
 */
export function getCompleteEmailTemplate(fileName: string): {
  template: EmailTemplate
  content: TemplateContent
} | null {
  const template = getEmailTemplate(fileName)
  if (!template) return null

  // 直接使用 fileName 作为文件夹名加载内容
  const content = loadTemplateContent(fileName)
  if (!content) return null

  return { template, content }
}

export type { EmailTemplate, TemplateContent } from './types'
