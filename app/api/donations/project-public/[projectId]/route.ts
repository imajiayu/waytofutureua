import { NextResponse } from 'next/server'

import { groupDonationsByOrder } from '@/lib/donation-order-groups'
import { logger } from '@/lib/logger'
import { createServerClient } from '@/lib/supabase/server'

const MAX_ROWS = 200
const MAX_ORDERS = 30

/**
 * Secure Public API for Project Donations
 *
 * Security Features:
 * - Uses database view with email obfuscation
 * - Only returns safe fields for public display
 * - No sensitive donor information exposed
 */
export async function GET(request: Request, props: { params: Promise<{ projectId: string }> }) {
  const params = await props.params
  const { projectId } = params
  const projectIdNum = parseInt(projectId)

  // Allow project ID 0 (Rehabilitation Center Support)
  if (isNaN(projectIdNum) || projectIdNum < 0) {
    return NextResponse.json({ error: 'Invalid project ID' }, { status: 400 })
  }

  try {
    // Use regular server client (RLS enforced)
    const supabase = await createServerClient()

    // Fetch from secure view with obfuscated emails
    const { data: rows, error } = await supabase
      .from('public_project_donations')
      .select('*')
      .eq('project_id', projectIdNum)
      .order('donated_at', { ascending: false })
      .limit(MAX_ROWS)

    if (error) {
      logger.error('API', 'Error fetching project donations', {
        projectId: projectIdNum,
        error: error.message,
      })
      return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }

    // One order spans one row per unit: cut on order boundaries so no order is listed half.
    const groups = groupDonationsByOrder(rows ?? [])
    // Hitting the row cap may have cut the oldest order short — drop it.
    if (rows?.length === MAX_ROWS && groups.length > 1) groups.pop()

    return NextResponse.json(groups.slice(0, MAX_ORDERS).flat())
  } catch (error) {
    logger.errorWithStack('API', 'Unexpected error in project donations', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
