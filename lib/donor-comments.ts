/**
 * 捐赠者评论：前后端共用的常量和类型（不依赖 zod，可安全在 client 引用）。
 * 数据库定义见 supabase/migrations/20261206120000_donor_comments.sql。
 */

export const DONOR_COMMENT_NAME_MAX = 50
export const DONOR_COMMENT_CONTENT_MAX = 1000

/** 评论墙每次加载的条数 */
export const DONOR_COMMENTS_PAGE_SIZE = 20
/** 首页精选区块最多展示的条数 */
export const FEATURED_DONOR_COMMENTS_LIMIT = 6

/**
 * 追踪页「写评论」跳转时，把邮箱 + 捐赠编号放进 sessionStorage 供评论表单预填，
 * 不经 URL 传递邮箱。
 */
export const DONOR_COMMENT_PREFILL_KEY = 'donor-comment-prefill'

export interface DonorCommentPrefill {
  email: string
  donationId: string
}

/** submitDonorComment 的错误码，对应 messages 里 donorComments.errors.* */
export const DONOR_COMMENT_ERROR_CODES = [
  'invalid_input',
  'rate_limited',
  'verification_failed',
  'daily_limit',
  'failed',
] as const

export type DonorCommentErrorCode = (typeof DONOR_COMMENT_ERROR_CODES)[number]
