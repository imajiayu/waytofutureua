import { redirect } from 'next/navigation'

import { getAdminDonorComments } from '@/app/actions/admin'
import DonorCommentsTable from '@/components/admin/DonorCommentsTable'
import { getAdminUser } from '@/lib/supabase/admin-auth'

export default async function AdminCommentsPage() {
  const user = await getAdminUser()
  if (!user) {
    redirect('/admin/login')
  }

  const comments = await getAdminDonorComments()

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-body text-2xl font-bold text-gray-900">Donor Comments</h1>
        <p className="mt-1 text-sm text-gray-500">
          Site-wide comments posted by verified donors. Hide or delete inappropriate ones; featured
          comments appear on the homepage.
        </p>
      </div>
      <DonorCommentsTable initialComments={comments} />
    </div>
  )
}
