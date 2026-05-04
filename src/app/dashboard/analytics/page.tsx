import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { AnalyticsView } from '@/components/tenant/AnalyticsView'

export default async function AnalyticsPage() {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()
  const now      = new Date()
  const y        = now.getFullYear()
  const m        = now.getMonth()

  // Último año de citas y registros de ingreso
  const yearStart = new Date(y - 1, m, 1).toISOString()

  const [
    { data: appointments },
    { data: incomeRecords },
    { data: services },
    { data: staff },
    { data: customers },
  ] = await Promise.all([
    supabase.from('appointments')
      .select('id,scheduled_at,status,service_id,staff_id,customer_id,source')
      .eq('tenant_id', user.tenantId!)
      .gte('scheduled_at', yearStart)
      .order('scheduled_at'),
    supabase.from('income_records')
      .select('id,amount,recorded_at,service_id,customer_id')
      .eq('tenant_id', user.tenantId!)
      .gte('recorded_at', yearStart),
    supabase.from('services')
      .select('id,name,price,duration_minutes')
      .eq('tenant_id', user.tenantId!),
    supabase.from('staff')
      .select('id,full_name,is_active')
      .eq('tenant_id', user.tenantId!),
    supabase.from('customers')
      .select('id,created_at')
      .eq('tenant_id', user.tenantId!),
  ])

  return (
    <div className="page-content">
      <AnalyticsView
        appointments={appointments ?? []}
        incomeRecords={incomeRecords ?? []}
        services={services ?? []}
        staff={staff ?? []}
        customers={customers ?? []}
      />
    </div>
  )
}
