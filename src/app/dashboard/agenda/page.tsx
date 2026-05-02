import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { AgendaView } from '@/components/tenant/AgendaView'
import { CalendarDays } from 'lucide-react'

export default async function AgendaPage() {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()

  const [
    { data: appointments },
    { data: publicAppointments },
    { data: customers },
    { data: services },
    { data: staff },
    { data: tenant },
  ] = await Promise.all([
    supabase
      .from('appointments')
      .select('id, scheduled_at, status, notes, reminder_sent, customer_id, service_id, source, created_at, staff_id')
      .eq('tenant_id', user.tenantId!)
      .order('scheduled_at', { ascending: true }),
    supabase
      .from('appointments')
      .select('id, scheduled_at, created_at, status, notes, customer_id, service_id, staff_id')
      .eq('tenant_id', user.tenantId!)
      .eq('source', 'public')
      .order('created_at', { ascending: false }),
    supabase
      .from('customers')
      .select('id, full_name, phone, email')
      .eq('tenant_id', user.tenantId!)
      .order('full_name'),
    supabase
      .from('services')
      .select('id, name, duration_minutes, price')
      .eq('tenant_id', user.tenantId!)
      .eq('is_active', true)
      .order('name'),
    supabase
      .from('staff')
      .select('*')
      .eq('tenant_id', user.tenantId!)
      .eq('is_active', true)
      .order('full_name'),
    supabase
      .from('tenants')
      .select('booking_mode')
      .eq('id', user.tenantId!)
      .single(),
  ])

  return (
    <div className="space-y-6">
      <header style={{ paddingTop: 28, paddingBottom: 4 }}>
        <p className="t-eyebrow">Agenda</p>
        <h1 style={{ fontFamily: 'var(--font-fraunces)', fontSize: 26, fontWeight: 600, letterSpacing: '-.01em', marginTop: 4 }}>
          Citas y reservas
        </h1>
      </header>

      <AgendaView
        appointments={appointments ?? []}
        publicAppointments={publicAppointments ?? []}
        customers={customers ?? []}
        services={services ?? []}
        staff={staff ?? []}
        bookingMode={tenant?.booking_mode ?? 'auto'}
      />
    </div>
  )
}
