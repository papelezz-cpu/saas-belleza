import { requireSuperAdmin } from '@/lib/auth'
import { SuperadminSidebar } from '@/components/superadmin/SuperadminSidebar'

export default async function SuperadminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSuperAdmin()
  return (
    <div className="flex min-h-screen bg-[#f5f6fa]">
      <SuperadminSidebar userEmail={user.email} />
      <main className="flex-1 min-w-0">
        {children}
      </main>
    </div>
  )
}
