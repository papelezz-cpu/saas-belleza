import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { EquipoView } from '@/components/tenant/EquipoView'

export default async function EquipoPage() {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()

  const [{ data: staff }, { data: services }, { data: staffServices }] = await Promise.all([
    supabase.from('staff').select('*').eq('tenant_id', user.tenantId!).order('full_name'),
    supabase.from('services').select('id,name,duration_minutes,price').eq('tenant_id', user.tenantId!).eq('is_active', true).order('name'),
    supabase.from('staff_services').select('staff_id,service_id'),
  ])

  // Traer horarios de todos los empleados del tenant de una vez
  const staffIds = (staff ?? []).map(s => s.id)
  const { data: staffSchedules } = staffIds.length > 0
    ? await supabase.from('staff_schedules').select('*').in('staff_id', staffIds)
    : { data: [] }

  return (
    <div className="page-content">
      <EquipoView
        staff={staff ?? []}
        services={services ?? []}
        staffServices={staffServices ?? []}
        staffSchedules={(staffSchedules ?? []) as import('@/lib/supabase/types').StaffSchedule[]}
      />
    </div>
  )
}
