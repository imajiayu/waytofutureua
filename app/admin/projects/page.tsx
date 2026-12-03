import { redirect } from 'next/navigation'

import { getAdminProjects } from '@/app/actions/admin'
import ProjectsTable from '@/components/admin/ProjectsTable'
import { getAdminUser } from '@/lib/supabase/admin-auth'
import { getProjectStats } from '@/lib/supabase/queries'
import type { ProjectStats } from '@/types'

export default async function AdminProjectsPage() {
  const user = await getAdminUser()
  if (!user) {
    redirect('/admin/login')
  }

  const [projects, stats] = await Promise.all([
    getAdminProjects(),
    getProjectStats() as Promise<ProjectStats[]>,
  ])

  // Kept separate from the project rows: the edit form submits the whole row
  // back to `projects`, which has no total_raised column.
  const totalRaisedById = Object.fromEntries(stats.map((s) => [s.id, s.total_raised ?? 0]))

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="font-body text-2xl font-bold text-gray-900">Projects</h1>
      </div>
      <ProjectsTable initialProjects={projects} totalRaisedById={totalRaisedById} />
    </div>
  )
}
