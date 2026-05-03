import { requireSuperAdmin } from '@/lib/auth'
import { SuperadminSidebar } from '@/components/superadmin/SuperadminSidebar'

export default async function SuperadminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSuperAdmin()
  return (
    <div className="flex h-screen bg-[#09090b] overflow-hidden">
      <SuperadminSidebar userEmail={user.email} />
      <main className="flex-1 overflow-y-auto">
        {children}
      </main>
    </div>
  )
}
