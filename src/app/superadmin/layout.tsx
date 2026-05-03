import { requireSuperAdmin } from '@/lib/auth'
import { SuperadminSidebar } from '@/components/superadmin/SuperadminSidebar'

export default async function SuperadminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSuperAdmin()
  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg-primary)' }}>
      <SuperadminSidebar userEmail={user.email} />
      <main style={{ flex: 1, minWidth: 0, overflowY: 'auto' }}>
        {children}
      </main>
    </div>
  )
}
