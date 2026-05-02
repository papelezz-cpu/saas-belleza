import { requireTenantAdmin } from '@/lib/auth'
import { getActiveModules } from '@/lib/modules'
import { TenantSidebar } from '@/components/tenant/TenantSidebar'
import { createClient } from '@/lib/supabase/server'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()

  const [activeModules, { data: tenant }, { count: pendingCount }] = await Promise.all([
    getActiveModules(user.tenantId!),
    supabase
      .from('tenants')
      .select('name, brand_color, booking_mode')
      .eq('id', user.tenantId!)
      .single(),
    supabase
      .from('appointments')
      .select('*', { count: 'exact', head: true })
      .eq('tenant_id', user.tenantId!)
      .eq('source', 'public')
      .eq('status', 'pendiente'),
  ])

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', height: '100vh', background: 'var(--bg)', overflow: 'hidden' }}>
      <TenantSidebar
        tenantName={tenant?.name ?? 'Mi negocio'}
        brandColor={tenant?.brand_color ?? '#c5a572'}
        activeModules={activeModules}
        userEmail={user.email}
        fullName={user.fullName}
        pendingCount={pendingCount ?? 0}
      />
      <main style={{ overflow: 'auto', position: 'relative' }}>
        <div style={{ maxWidth: 1100, margin: '0 auto', padding: '0 32px 60px' }}>
          {children}
        </div>
      </main>
    </div>
  )
}
