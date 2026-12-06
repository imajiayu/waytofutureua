'use server'

import { canViewResult, type DonationStatus } from '@/lib/donation-status'
import { logger } from '@/lib/logger'
import { getInternalClient } from '@/lib/supabase/action-clients'
import { STORAGE_BUCKETS } from '@/lib/supabase/storage-buckets'

// Offline donations allow up to 100 units in one order (offlineDonationSchema).
const MAX_IDS_PER_REQUEST = 100

export interface DonationResultFile {
  name: string
  originalUrl: string
  thumbnailUrl: string | null
  isImage: boolean
  isVideo: boolean
  size: number
  contentType: string
}

export interface DonationResultFiles {
  donationPublicId: string
  files: DonationResultFile[]
  error: string | null
}

type InternalClient = ReturnType<typeof getInternalClient>

async function listResultFiles(
  supabase: InternalClient,
  donationPublicId: string
): Promise<Omit<DonationResultFiles, 'donationPublicId'>> {
  const bucket = supabase.storage.from(STORAGE_BUCKETS.donationResults)
  const [{ data: files, error: storageError }, { data: thumbnailFiles }] = await Promise.all([
    bucket.list(donationPublicId, { sortBy: { column: 'name', order: 'asc' } }),
    bucket.list(`${donationPublicId}/.thumbnails`, { sortBy: { column: 'name', order: 'asc' } }),
  ])

  if (storageError) {
    logger.error('STORAGE', 'Failed to list donation result files', {
      donationId: donationPublicId,
      error: storageError.message,
    })
    return { error: 'storageFailed', files: [] }
  }

  // 过滤掉 .thumbnails 文件夹和其他隐藏文件（如 .emptyFolderPlaceholder）
  const originalFiles = (files ?? []).filter((file) => file.name && !file.name.startsWith('.'))
  if (originalFiles.length === 0) {
    return { error: 'noImage', files: [] }
  }

  const fileObjects = originalFiles.map((file, index) => {
    const {
      data: { publicUrl },
    } = bucket.getPublicUrl(`${donationPublicId}/${file.name}`)

    const fileTimestamp = file.name.split('.')[0]
    let thumbnailUrl = null

    if (thumbnailFiles && thumbnailFiles.length > 0) {
      let matchingThumb = thumbnailFiles.find((thumb) =>
        thumb.name.startsWith(fileTimestamp + '_thumb.')
      )

      if (!matchingThumb && index < thumbnailFiles.length) {
        matchingThumb = thumbnailFiles[index]
      }

      if (!matchingThumb && thumbnailFiles.length === 1 && originalFiles.length === 1) {
        matchingThumb = thumbnailFiles[0]
      }

      if (matchingThumb) {
        thumbnailUrl = bucket.getPublicUrl(`${donationPublicId}/.thumbnails/${matchingThumb.name}`)
          .data.publicUrl
      }
    }

    const isImage =
      file.metadata?.mimetype?.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp)$/i.test(file.name)
    const isVideo = file.metadata?.mimetype?.startsWith('video/') || /\.(mp4|mov)$/i.test(file.name)

    return {
      name: file.name,
      originalUrl: publicUrl,
      thumbnailUrl,
      isImage,
      isVideo,
      size: file.metadata?.size || 0,
      contentType: file.metadata?.mimetype || '',
    }
  })

  return { files: fileObjects, error: null }
}

/**
 * Result files (with thumbnails) for one or more donations, e.g. every completed
 * unit of one payment order. One entry per requested ID, in request order; a
 * per-ID `error` means that donation has nothing to show.
 */
export async function getPublicDonationResultFiles(
  donationPublicIds: string[]
): Promise<{ error: string | null; results: DonationResultFiles[] }> {
  const ids = [...new Set(donationPublicIds.map((id) => id?.trim()).filter(Boolean))]
  if (ids.length === 0 || ids.length > MAX_IDS_PER_REQUEST) {
    return { error: 'invalidDonationId', results: [] }
  }

  try {
    const supabase = getInternalClient()

    const { data: donations, error: donationError } = await supabase
      .from('donations')
      .select('donation_public_id, donation_status')
      .in('donation_public_id', ids)

    if (donationError) {
      logger.error('STORAGE', 'Failed to load donations for result files', {
        donationIds: ids,
        error: donationError.message,
      })
      return { error: 'serverError', results: [] }
    }

    const statusById = new Map(
      (donations ?? []).map((d) => [d.donation_public_id, d.donation_status as DonationStatus])
    )

    const results = await Promise.all(
      ids.map(async (donationPublicId): Promise<DonationResultFiles> => {
        const status = statusById.get(donationPublicId)
        if (!status) return { donationPublicId, error: 'donationNotFound', files: [] }
        if (!canViewResult(status)) {
          return { donationPublicId, error: 'notCompleted', files: [] }
        }
        return { donationPublicId, ...(await listResultFiles(supabase, donationPublicId)) }
      })
    )

    return { error: null, results }
  } catch (error) {
    logger.errorWithStack('STORAGE', 'getPublicDonationResultFiles failed', error, {
      donationIds: ids,
    })
    return { error: 'serverError', results: [] }
  }
}
