'use server'

import { revalidatePath, revalidateTag } from 'next/cache'

import { getAdminClient } from '@/lib/supabase/action-clients'
import { DONOR_COMMENTS_CACHE_TAG } from '@/lib/supabase/queries'
import type { AdminDonorComment } from '@/types/dtos'

function revalidateDonorComments() {
  revalidateTag(DONOR_COMMENTS_CACHE_TAG)
  revalidatePath('/admin/comments')
  revalidatePath('/[locale]', 'page')
  revalidatePath('/[locale]/comments', 'page')
}

function assertCommentId(id: number) {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Invalid comment id')
  }
}

/**
 * 获取全部评论（含已隐藏），带完整邮箱和用于校验的捐赠编号。
 */
export async function getAdminDonorComments(): Promise<AdminDonorComment[]> {
  const supabase = await getAdminClient()

  const { data, error } = await supabase
    .from('donor_comments')
    .select('*, verified_donation:donations(donation_public_id)')
    .order('id', { ascending: false })

  if (error) throw error
  return data as AdminDonorComment[]
}

async function updateDonorCommentFlag(
  id: number,
  patch: { is_hidden: boolean } | { is_featured: boolean }
) {
  assertCommentId(id)
  const supabase = await getAdminClient()

  const { data, error } = await supabase
    .from('donor_comments')
    .update(patch)
    .eq('id', id)
    .select('id')

  if (error) throw error
  if (!data || data.length === 0) throw new Error('Comment not found')

  revalidateDonorComments()
}

export async function setDonorCommentHidden(id: number, hidden: boolean) {
  await updateDonorCommentFlag(id, { is_hidden: hidden })
}

export async function setDonorCommentFeatured(id: number, featured: boolean) {
  await updateDonorCommentFlag(id, { is_featured: featured })
}

export async function deleteDonorComment(id: number) {
  assertCommentId(id)
  const supabase = await getAdminClient()

  const { data, error } = await supabase.from('donor_comments').delete().eq('id', id).select('id')

  if (error) throw error
  if (!data || data.length === 0) throw new Error('Comment not found')

  revalidateDonorComments()
}
