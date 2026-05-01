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
      <div className="flex items-center gap-3 mb-8">
        <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-violet-500/10 border border-violet-500/20">
          <Users2 className="w-5 h-5 text-violet-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Equipo</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Gestiona los empleados y sus servicios
          </p>
        </div>
      </div>

      <EquipoView
        staff={staff ?? []}
        services={services ?? []}
        staffServices={staffServices ?? []}
      />
    </div>
  )
}
