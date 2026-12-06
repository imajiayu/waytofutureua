import type { SupabaseClient } from '@supabase/supabase-js'

import { logger } from '@/lib/logger'
import type { Database } from '@/types/database'

/** Retries per row when a generated id collides with one generated earlier in the same batch. */
const MAX_ID_ATTEMPTS = 5

/**
 * Generate `count` donation public ids for one project, unique within the batch.
 *
 * `generate_donation_public_id` only de-duplicates against rows already committed
 * to `donations` — ids produced earlier in the same batch are still in memory and
 * invisible to it, and a collision would abort the whole multi-row INSERT on the
 * UNIQUE constraint. `seen` carries ids across calls (e.g. project rows + tip row).
 *
 * The caller's client must be able to read every donation (service_role, or an
 * admin session), otherwise the function's own check silently sees nothing.
 */
export async function generateUniquePublicIds(
  supabase: SupabaseClient<Database>,
  projectId: number,
  count: number,
  seen: Set<string> = new Set()
): Promise<string[]> {
  const ids: string[] = []

  for (let i = 0; i < count; i++) {
    let id: string | null = null

    for (let attempt = 0; attempt < MAX_ID_ATTEMPTS && !id; attempt++) {
      const { data, error } = await supabase.rpc('generate_donation_public_id', {
        project_id_input: projectId,
      })

      if (error || !data) {
        logger.error('DONATION', 'Failed to generate donation ID', { error: error?.message })
        throw error ?? new Error('Failed to generate donation ID')
      }

      if (!seen.has(data)) id = data
    }

    if (!id) {
      logger.error('DONATION', 'Exhausted donation ID attempts', { projectId, generated: seen.size })
      throw new Error('Failed to generate a unique donation ID')
    }

    seen.add(id)
    ids.push(id)
  }

  return ids
}
