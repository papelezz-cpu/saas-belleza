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
    <div className="flex h-screen bg-background">
      <TenantSidebar
        tenantName={tenant?.name ?? 'Mi negocio'}
        brandColor={tenant?.brand_color ?? '#7c3aed'}
        activeModules={activeModules}
        userEmail={user.email}
        fullName={user.fullName}
        pendingCount={pendingCount ?? 0}
      />
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-6xl mx-auto px-6 py-8">
          {children}
        </div>
      </main>
    </div>
  )
}
