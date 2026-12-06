'use server'

import { revalidatePath, revalidateTag } from 'next/cache'

import { DONOR_COMMENTS_PAGE_SIZE, type DonorCommentErrorCode } from '@/lib/donor-comments'
import { logger } from '@/lib/logger'
import { checkRateLimit, getClientIP } from '@/lib/rate-limit'
import { getPublicClient } from '@/lib/supabase/action-clients'
import {
  DONOR_COMMENTS_CACHE_TAG,
  type DonorCommentsPage,
  getDonorCommentsPage,
} from '@/lib/supabase/queries'
import { donorCommentSchema } from '@/lib/validations'

// 每个 IP 每小时最多 10 次提交（含校验失败），限制猜「邮箱 + 编号」。
// 内存限流只在单实例内有效；跨实例的硬上限由数据库函数的「每邮箱 24h 3 条」兜底。
const SUBMIT_MAX_PER_IP = 10
const SUBMIT_WINDOW_MS = 60 * 60 * 1000

// submit_donor_comment() 以 RAISE EXCEPTION 的 message 作为错误码
const DB_ERROR_CODES: readonly DonorCommentErrorCode[] = [
  'invalid_input',
  'verification_failed',
  'daily_limit',
]

export type SubmitDonorCommentResult = { ok: true } | { ok: false; error: DonorCommentErrorCode }

/**
 * 发表评论。身份校验（邮箱 + 已支付捐赠编号）和每日上限都在数据库函数内完成，
 * 这里只做输入校验、按 IP 限流和错误码映射。
 */
export async function submitDonorComment(input: {
  email: string
  donationId: string
  displayName: string
  content: string
}): Promise<SubmitDonorCommentResult> {
  const parsed = donorCommentSchema.safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: 'invalid_input' }
  }

  const ip = await getClientIP()
  if (!checkRateLimit(`donor-comment:ip:${ip}`, SUBMIT_MAX_PER_IP, SUBMIT_WINDOW_MS)) {
    return { ok: false, error: 'rate_limited' }
  }

  const { email, donationId, displayName, content } = parsed.data
  const supabase = getPublicClient()
  const { error } = await supabase.rpc('submit_donor_comment', {
    p_email: email,
    p_donation_public_id: donationId,
    p_display_name: displayName,
    p_content: content,
  })

  if (error) {
    const code = DB_ERROR_CODES.find((c) => c === error.message)
    if (code) {
      return { ok: false, error: code }
    }
    logger.error('COMMENT', 'submit_donor_comment failed', {
      code: error.code,
      message: error.message,
    })
    return { ok: false, error: 'failed' }
  }

  revalidateTag(DONOR_COMMENTS_CACHE_TAG)
  revalidatePath('/[locale]/comments', 'page')
  return { ok: true }
}

/** 评论墙「加载更多」 */
export async function loadMoreDonorComments(beforeId: number): Promise<DonorCommentsPage> {
  if (!Number.isInteger(beforeId) || beforeId <= 0) {
    return { comments: [], nextCursor: null }
  }
  return getDonorCommentsPage(beforeId, DONOR_COMMENTS_PAGE_SIZE)
}
