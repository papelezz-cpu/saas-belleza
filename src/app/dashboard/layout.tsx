import { requireTenantAdmin } from '@/lib/auth'
import { getActiveModules } from '@/lib/modules'
import { TenantSidebar } from '@/components/tenant/TenantSidebar'
import { TopHeader } from '@/components/tenant/TopHeader'
import { createClient } from '@/lib/supabase/server'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()

  const [activeModules, { data: tenant }, { count: pendingCount }] = await Promise.all([
    getActiveModules(user.tenantId!),
    supabase.from('tenants').select('name, brand_color').eq('id', user.tenantId!).single(),
    supabase.from('appointments').select('*', { count: 'exact', head: true })
      .eq('tenant_id', user.tenantId!).eq('source', 'public').eq('status', 'pendiente'),
  ])

  return (
    <div
      style={{
        display: 'flex',
        height: '100vh',
        overflow: 'hidden',
        background: 'var(--bg-primary)',
        transition: 'background .25s ease',
      }}
    >
      <TenantSidebar
        tenantName={tenant?.name ?? 'Mi negocio'}
        brandColor={tenant?.brand_color ?? '#C6A15B'}
        activeModules={activeModules}
        userEmail={user.email}
        fullName={user.fullName}
        pendingCount={pendingCount ?? 0}
      />

      {/* Main area */}
      <div style={{
        flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column',
        height: '100vh', overflow: 'hidden',
      }}>
        {/* Top header (desktop only) */}
        <div className="desktop-only" style={{ flexShrink: 0 }}>
          <TopHeader
            fullName={user.fullName}
            userEmail={user.email}
            pendingCount={pendingCount ?? 0}
          />
        </div>

        {/* Page content */}
        <main
          style={{
            flex: 1,
            overflowY: 'auto',
            /* mobile: space for top header + bottom nav */
            paddingTop: 0,
          }}
          className="mobile-only-pt"
        >
          {children}
        </main>
      </div>

      <style>{`
        @media (max-width: 767px) {
          .mobile-only-pt { padding-top: 54px; padding-bottom: 60px; }
        }
      `}</style>
    </div>
  )
}
