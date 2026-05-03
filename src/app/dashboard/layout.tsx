import { requireTenantAdmin } from '@/lib/auth'
import { getActiveModules } from '@/lib/modules'
import { TenantSidebar } from '@/components/tenant/TenantSidebar'
import { createClient } from '@/lib/supabase/server'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()

  const [activeModules, { data: tenant }, { count: pendingCount }] = await Promise.all([
    getActiveModules(user.tenantId!),
    supabase.from('tenants').select('name, brand_color, booking_mode').eq('id', user.tenantId!).single(),
    supabase.from('appointments').select('*', { count: 'exact', head: true })
      .eq('tenant_id', user.tenantId!).eq('source', 'public').eq('status', 'pendiente'),
  ])

  return (
    <div className="flex min-h-screen bg-[#f5f6fa]">
      <TenantSidebar
        tenantName={tenant?.name ?? 'Mi negocio'}
        brandColor={tenant?.brand_color ?? '#7c3aed'}
        activeModules={activeModules}
        userEmail={user.email}
        fullName={user.fullName}
        pendingCount={pendingCount ?? 0}
      />
      {/* En mobile hay header fijo de 56px arriba y nav fijo de 56px abajo */}
      <main className="flex-1 min-w-0 pt-14 pb-16 md:pt-0 md:pb-0">
        {children}
      </main>
    </div>
  )
}
