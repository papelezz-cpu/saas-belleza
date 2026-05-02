import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { EquipoView } from '@/components/tenant/EquipoView'
import { Users2 } from 'lucide-react'

export default async function EquipoPage() {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()

  const [{ data: staff }, { data: services }, { data: staffServices }] = await Promise.all([
    supabase
      .from('staff')
      .select('*')
      .eq('tenant_id', user.tenantId!)
      .order('full_name'),
    supabase
      .from('services')
      .select('id, name, duration_minutes, price')
      .eq('tenant_id', user.tenantId!)
      .eq('is_active', true)
      .order('name'),
    supabase
      .from('staff_services')
      .select('staff_id, service_id'),
  ])

  return (
    <div className="space-y-6">
      <header style={{ paddingTop: 28, paddingBottom: 4 }}>
        <p className="t-eyebrow">Equipo</p>
        <h1 style={{ fontFamily: 'var(--font-fraunces)', fontSize: 26, fontWeight: 600, letterSpacing: '-.01em', marginTop: 4 }}>
          Tu personal
        </h1>
      </header>

      <EquipoView
        staff={staff ?? []}
        services={services ?? []}
        staffServices={staffServices ?? []}
      />
    </div>
  )
}
