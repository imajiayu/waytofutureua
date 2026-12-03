/**
 * Base email layout shared by every transactional and broadcast email.
 *
 * 白底单栏，最宽 560px，手机上自动收窄。Outlook 不认 max-width，
 * 用条件注释给它一张固定宽度的表格。
 */

import type { AppLocale } from '@/types'

import { EMAIL_COLORS, EMAIL_FONT } from '../../config'
import { escapeHtml, HTML_LANG } from '../../utils'
import { createFooter, createHeader } from './components'

interface EmailLayoutParams {
  title: string
  /** Inbox preview text shown after the subject line */
  preheader: string
  content: string
  locale: AppLocale
  /** Extra last line in the footer (HTML), e.g. an unsubscribe link */
  footerNote?: string
}

/** Keeps inboxes from filling the preview line with the start of the body. */
const PREHEADER_FILLER = '&#847;&zwnj;&nbsp;'.repeat(100)

export function createEmailLayout({
  title,
  preheader,
  content,
  locale,
  footerNote,
}: EmailLayoutParams): string {
  const { ink, line } = EMAIL_COLORS

  return `
<!DOCTYPE html>
<html lang="${HTML_LANG[locale]}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #ffffff; -webkit-text-size-adjust: 100%;">
  <div style="display: none; max-height: 0; overflow: hidden; mso-hide: all;">${escapeHtml(preheader)}${PREHEADER_FILLER}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff">
    <tr>
      <td align="center" style="padding: 28px 20px 40px;">
        <!--[if mso]><table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 560px;">
          <tr>
            <td align="left">
              ${createHeader(locale)}
              <h1 style="margin: 28px 0 16px; font-family: ${EMAIL_FONT}; font-size: 26px; line-height: 1.35; font-weight: bold; color: ${ink};">${escapeHtml(title)}</h1>
              ${content}
            </td>
          </tr>
          <tr>
            <td align="left" style="padding-top: 20px; border-top: 1px solid ${line};">
    ${createFooter(locale, footerNote)}
            </td>
          </tr>
        </table>
        <!--[if mso]></td></tr></table><![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim()
}
