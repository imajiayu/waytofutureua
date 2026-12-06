import { unstable_cache } from 'next/cache'

import type { ProjectFilters, ProjectStats } from '@/types'
import type { PublicDonorComment } from '@/types/dtos'

import { createAnonClient, createServerClient } from './server'

export const PROJECTS_CACHE_TAG = 'projects-with-stats'

export async function getProjectStats(projectId?: number) {
  const supabase = await createServerClient()
  let query = supabase.from('project_stats').select('*')

  if (projectId !== undefined && projectId !== null) {
    query = query.eq('id', projectId)
  }

  const { data, error } = await query

  if (error) throw error
  return projectId !== undefined && projectId !== null
    ? (data[0] as ProjectStats)
    : (data as ProjectStats[])
}

const _getAllProjectsWithStats = unstable_cache(
  async (filters?: ProjectFilters) => {
    const supabase = createAnonClient()
    let query = supabase.from('project_stats').select('*')

    if (filters?.status) {
      query = query.eq('status', filters.status)
    }

    if (filters?.is_long_term !== undefined) {
      query = query.eq('is_long_term', filters.is_long_term)
    }

    const { data, error } = await query

    if (error) throw error

    // Sort by status: active > paused > planned > completed, then by ID descending
    const sortedData = (data as ProjectStats[]).sort((a, b) => {
      const statusOrder: Record<string, number> = {
        active: 0,
        paused: 1,
        planned: 2,
        completed: 3,
      }

      const aOrder = statusOrder[a.status ?? 'paused'] ?? 999
      const bOrder = statusOrder[b.status ?? 'paused'] ?? 999
      const statusDiff = aOrder - bOrder

      if (statusDiff === 0) {
        return (b.id ?? 0) - (a.id ?? 0)
      }

      return statusDiff
    })

    return sortedData
  },
  ['projects-with-stats'],
  { revalidate: 120, tags: [PROJECTS_CACHE_TAG] },
)

export async function getAllProjectsWithStats(filters?: ProjectFilters) {
  return _getAllProjectsWithStats(filters)
}

// ============================================
// Donor comments (public wall + homepage featured)
// ============================================

export const DONOR_COMMENTS_CACHE_TAG = 'donor-comments'

export interface DonorCommentsPage {
  comments: PublicDonorComment[]
  /** 传给下一次加载的游标（最后一条的 id）；没有更多时为 null */
  nextCursor: number | null
}

/**
 * 评论墙分页：按 id 倒序（id 随发布时间递增），用 id 游标而不是 offset，
 * 避免新评论插到顶部后「加载更多」出现重复。
 */
const _getDonorCommentsPage = unstable_cache(
  async (beforeId: number | null, limit: number): Promise<DonorCommentsPage> => {
    const supabase = createAnonClient()
    let query = supabase
      .from('public_donor_comments')
      .select('*')
      .order('id', { ascending: false })
      .limit(limit + 1)

    if (beforeId !== null) {
      query = query.lt('id', beforeId)
    }

    const { data, error } = await query
    if (error) throw error

    const rows = (data ?? []) as unknown as PublicDonorComment[]
    const hasMore = rows.length > limit
    const comments = hasMore ? rows.slice(0, limit) : rows
    return {
      comments,
      nextCursor: hasMore ? comments[comments.length - 1].id : null,
    }
  },
  ['donor-comments-page'],
  { revalidate: 120, tags: [DONOR_COMMENTS_CACHE_TAG] }
)

export async function getDonorCommentsPage(beforeId: number | null, limit: number) {
  return _getDonorCommentsPage(beforeId, limit)
}

const _getFeaturedDonorComments = unstable_cache(
  async (limit: number): Promise<PublicDonorComment[]> => {
    const supabase = createAnonClient()
    const { data, error } = await supabase
      .from('public_donor_comments')
      .select('*')
      .eq('is_featured', true)
      .order('id', { ascending: false })
      .limit(limit)

    if (error) throw error
    return (data ?? []) as unknown as PublicDonorComment[]
  },
  ['donor-comments-featured'],
  { revalidate: 120, tags: [DONOR_COMMENTS_CACHE_TAG] }
)

export async function getFeaturedDonorComments(limit: number) {
  return _getFeaturedDonorComments(limit)
}
