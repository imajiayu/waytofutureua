/**
 * Grouping of public donation rows by payment order.
 *
 * Non-aggregated projects store one row per unit, so a single payment can span
 * many rows. `public_project_donations.order_id` is `md5(COALESCE(order_reference, ''))`:
 * every row whose order_reference is NULL hashes to md5('') — those rows are
 * unrelated payments and each must stay on its own.
 */

const NULL_ORDER_ID = 'd41d8cd98f00b204e9800998ecf8427e' // md5('')

interface OrderRow {
  id: number | null
  order_id: string | null
}

export function getOrderGroupKey(row: OrderRow): string {
  if (!row.order_id || row.order_id === NULL_ORDER_ID) return `row-${row.id}`
  return row.order_id
}

/** Groups keep first-seen order, and rows keep their order within a group. */
export function groupDonationsByOrder<T extends OrderRow>(rows: T[]): T[][] {
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    const key = getOrderGroupKey(row)
    const group = groups.get(key)
    if (group) group.push(row)
    else groups.set(key, [row])
  }
  return [...groups.values()]
}
