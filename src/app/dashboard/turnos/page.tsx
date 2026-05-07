import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { QueueView } from '@/components/tenant/QueueView'

export default async function TurnosPage() {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()

  const today    = new Date().toISOString().slice(0, 10)
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)

  const [{ data: entries }, { data: services }, { data: staff }] = await Promise.all([
    supabase.from('queue_entries').select('*').eq('tenant_id', user.tenantId!).gte('arrived_at', today).order('position'),
    supabase.from('services').select('id,name,duration_minutes,price').eq('tenant_id', user.tenantId!).eq('is_active', true).order('name'),
    supabase.from('staff').select('id,full_name').eq('tenant_id', user.tenantId!).eq('is_active', true),
  ])

  const staffIds = (staff ?? []).map(s => s.id)

  const [{ data: appointments }, { data: staffSchedules }, { data: staffServices }] =
    staffIds.length > 0
      ? await Promise.all([
          supabase.from('appointments').select('scheduled_at,service_id,staff_id,status')
            .eq('tenant_id', user.tenantId!).neq('status', 'cancelada')
            .gte('scheduled_at', `${today}T00:00:00`).lt('scheduled_at', `${tomorrow}T00:00:00`),
          supabase.from('staff_schedules').select('*').in('staff_id', staffIds),
          supabase.from('staff_services').select('staff_id,service_id'),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }]

  return (
    <div className="page-content">
      <QueueView
        entries={entries ?? []}
        services={services ?? []}
        appointments={appointments ?? []}
        staff={staff ?? []}
        staffSchedules={staffSchedules ?? []}
        staffServices={staffServices ?? []}
      />
    </div>
  )
}
