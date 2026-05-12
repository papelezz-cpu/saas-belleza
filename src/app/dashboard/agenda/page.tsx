import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { AgendaView } from '@/components/tenant/AgendaView'

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ open?: string }>
}) {
  const { open } = await searchParams
  const user     = await requireTenantAdmin()
  const supabase = await createClient()

  const today = new Date().toISOString().slice(0, 10)

  const [
    { data: appointments },
    { data: publicAppointments },
    { data: customers },
    { data: services },
    { data: staff },
    { data: tenant },
    { data: queueEntries },
    { data: staffServices },
  ] = await Promise.all([
    supabase.from('appointments')
      .select('id,scheduled_at,status,notes,reminder_sent,customer_id,service_id,source,created_at,staff_id')
      .eq('tenant_id', user.tenantId!).order('scheduled_at'),
    supabase.from('appointments')
      .select('id,scheduled_at,created_at,status,notes,customer_id,service_id,staff_id')
      .eq('tenant_id', user.tenantId!).eq('source', 'public').order('created_at', { ascending: false }),
    supabase.from('customers').select('id,full_name,phone,email').eq('tenant_id', user.tenantId!).order('full_name'),
    supabase.from('services').select('id,name,duration_minutes,price').eq('tenant_id', user.tenantId!).eq('is_active', true).order('name'),
    supabase.from('staff').select('*').eq('tenant_id', user.tenantId!).eq('is_active', true).order('full_name'),
    supabase.from('tenants').select('booking_mode').eq('id', user.tenantId!).single(),
    supabase.from('queue_entries')
      .select('id,customer_name,phone,service_id,position,status,arrived_at')
      .eq('tenant_id', user.tenantId!).eq('status', 'esperando')
      .gte('arrived_at', today).order('position'),
    supabase.from('staff_services').select('staff_id,service_id'),
  ])

  return (
    <div className="page-content">
      <AgendaView
        appointments={appointments ?? []}
        publicAppointments={publicAppointments ?? []}
        customers={customers ?? []}
        services={services ?? []}
        staff={staff ?? []}
        staffServices={staffServices ?? []}
        tenantId={user.tenantId!}
        bookingMode={tenant?.booking_mode ?? 'auto'}
        queueEntries={queueEntries ?? []}
        openForm={open === '1'}
      />
    </div>
  )
}

