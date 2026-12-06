'use client'

import { useState } from 'react'

import {
  deleteDonorComment,
  setDonorCommentFeatured,
  setDonorCommentHidden,
} from '@/app/actions/admin'
import AdminBaseModal from '@/components/admin/AdminBaseModal'
import AdminButton from '@/components/admin/ui/AdminButton'
import FilterBar from '@/components/admin/ui/FilterBar'
import EmptyState from '@/components/ui/EmptyState'
import { useTableFilters } from '@/lib/hooks/useTableFilters'
import { formatDateTime } from '@/lib/i18n-utils'
import type { AdminDonorComment } from '@/types/dtos'

interface DonorCommentsTableProps {
  initialComments: AdminDonorComment[]
}

interface CommentFilters {
  status: 'all' | 'visible' | 'hidden' | 'featured'
  search: string
}

const SELECT_CLASS =
  'w-full rounded-md border border-gray-300 px-3 py-2 focus:border-blue-500 focus:ring-blue-500'

export default function DonorCommentsTable({ initialComments }: DonorCommentsTableProps) {
  const [comments, setComments] = useState(initialComments)
  const [pendingId, setPendingId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<AdminDonorComment | null>(null)

  const { filters, setFilters, filtered } = useTableFilters<AdminDonorComment, CommentFilters>(
    comments,
    { status: 'all', search: '' },
    (c, f) => {
      if (f.status === 'visible' && c.is_hidden) return false
      if (f.status === 'hidden' && !c.is_hidden) return false
      if (f.status === 'featured' && !c.is_featured) return false
      if (f.search) {
        const q = f.search.toLowerCase()
        const haystack = [
          c.donor_email,
          c.display_name,
          c.content,
          c.verified_donation?.donation_public_id ?? '',
        ]
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(q)) return false
      }
      return true
    }
  )

  const hiddenCount = comments.filter((c) => c.is_hidden).length
  const featuredCount = comments.filter((c) => c.is_featured).length

  async function runAction(id: number, action: () => Promise<void>, apply: () => void) {
    setPendingId(id)
    setError('')
    try {
      await action()
      apply()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed')
    } finally {
      setPendingId(null)
    }
  }

  function toggleHidden(c: AdminDonorComment) {
    const next = !c.is_hidden
    runAction(
      c.id,
      () => setDonorCommentHidden(c.id, next),
      () => setComments((prev) => prev.map((x) => (x.id === c.id ? { ...x, is_hidden: next } : x)))
    )
  }

  function toggleFeatured(c: AdminDonorComment) {
    const next = !c.is_featured
    runAction(
      c.id,
      () => setDonorCommentFeatured(c.id, next),
      () =>
        setComments((prev) => prev.map((x) => (x.id === c.id ? { ...x, is_featured: next } : x)))
    )
  }

  function handleDelete(c: AdminDonorComment) {
    setConfirmDelete(null)
    runAction(
      c.id,
      () => deleteDonorComment(c.id),
      () => setComments((prev) => prev.filter((x) => x.id !== c.id))
    )
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-gray-200 bg-white p-4 shadow">
          <div className="mb-1 text-sm text-gray-500">Total</div>
          <div className="text-2xl font-bold text-gray-900">{comments.length}</div>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-4 shadow">
          <div className="mb-1 text-sm text-gray-500">Hidden</div>
          <div className="text-2xl font-bold text-gray-900">{hiddenCount}</div>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-4 shadow">
          <div className="mb-1 text-sm text-gray-500">Featured on homepage</div>
          <div className="text-2xl font-bold text-gray-900">{featuredCount}</div>
        </div>
      </div>

      <FilterBar>
        <div className="md:col-span-2">
          <label className="mb-1 block text-sm font-medium text-gray-700">Search</label>
          <input
            type="text"
            value={filters.search}
            onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
            placeholder="Email, name, content or donation ID..."
            className={SELECT_CLASS}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
          <select
            value={filters.status}
            onChange={(e) =>
              setFilters((p) => ({ ...p, status: e.target.value as CommentFilters['status'] }))
            }
            className={SELECT_CLASS}
          >
            <option value="all">All</option>
            <option value="visible">Visible</option>
            <option value="hidden">Hidden</option>
            <option value="featured">Featured</option>
          </select>
        </div>
      </FilterBar>

      {error && <div className="rounded bg-red-50 p-3 text-sm text-red-800">{error}</div>}

      <p className="text-sm text-gray-500">
        Comments are public as soon as they are posted. A comment is also left off the public wall
        while its author has no paid donation (e.g. after a full refund).
      </p>

      {filtered.length === 0 ? (
        <EmptyState message="No comments found" />
      ) : (
        <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white shadow">
          {filtered.map((c) => {
            const busy = pendingId === c.id
            return (
              <li key={c.id} className={`p-4 ${c.is_hidden ? 'bg-gray-50' : ''}`}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="font-semibold text-gray-900">{c.display_name}</span>
                  <span className="text-gray-600">{c.donor_email}</span>
                  <span className="font-data text-gray-500">
                    {c.verified_donation?.donation_public_id ?? '(donation deleted)'}
                  </span>
                  <span className="text-gray-400">{formatDateTime(c.created_at)}</span>
                  {c.is_hidden && (
                    <span className="rounded bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-700">
                      Hidden
                    </span>
                  )}
                  {c.is_featured && (
                    <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                      Featured
                    </span>
                  )}
                </div>

                <p
                  className={`mt-2 whitespace-pre-line break-words text-sm ${c.is_hidden ? 'text-gray-500' : 'text-gray-800'}`}
                >
                  {c.content}
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  <AdminButton
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => toggleHidden(c)}
                  >
                    {c.is_hidden ? 'Unhide' : 'Hide'}
                  </AdminButton>
                  <AdminButton
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onClick={() => toggleFeatured(c)}
                  >
                    {c.is_featured ? 'Unfeature' : 'Feature on homepage'}
                  </AdminButton>
                  <AdminButton
                    size="sm"
                    variant="danger"
                    disabled={busy}
                    onClick={() => setConfirmDelete(c)}
                  >
                    Delete
                  </AdminButton>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {confirmDelete && (
        <AdminBaseModal
          title="Delete comment"
          maxWidth="3xl"
          onClose={() => setConfirmDelete(null)}
        >
          <p className="text-sm text-gray-700">
            Permanently delete this comment by <strong>{confirmDelete.display_name}</strong>? This
            cannot be undone. Use “Hide” instead if you may want it back.
          </p>
          <p className="mt-3 whitespace-pre-line break-words rounded bg-gray-50 p-3 text-sm text-gray-600">
            {confirmDelete.content}
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <AdminButton variant="secondary" onClick={() => setConfirmDelete(null)}>
              Cancel
            </AdminButton>
            <AdminButton variant="danger" onClick={() => handleDelete(confirmDelete)}>
              Delete
            </AdminButton>
          </div>
        </AdminBaseModal>
      )}
    </div>
  )
}
