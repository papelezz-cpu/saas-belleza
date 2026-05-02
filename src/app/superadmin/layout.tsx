import { requireSuperAdmin } from '@/lib/auth'
import { SuperadminSidebar } from '@/components/superadmin/SuperadminSidebar'

export default async function SuperadminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSuperAdmin()

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', height: '100vh', background: 'var(--bg)', overflow: 'hidden' }}>
      <SuperadminSidebar userEmail={user.email} />
      <main style={{ overflow: 'auto' }}>
        <div style={{ maxWidth: 1100, margin: '0 auto', padding: '0 32px 60px' }}>
          {children}
        </div>
      </main>
    </div>
  )
}
