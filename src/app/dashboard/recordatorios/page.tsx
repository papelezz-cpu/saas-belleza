import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { RecordatoriosView } from '@/components/tenant/RecordatoriosView'

export default async function RecordatoriosPage() {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()
  const now      = new Date()
  const tomorrow = new Date(now.getTime() + 48 * 3600000)

  const [{ data: config }, { data: logs }, { data: upcoming }, { data: customers }, { data: services }] = await Promise.all([
    supabase.from('reminder_configs').select('*').eq('tenant_id', user.tenantId!).single(),
    supabase.from('reminder_logs').select('*').eq('tenant_id', user.tenantId!).order('sent_at', { ascending: false }).limit(20),
    supabase.from('appointments').select('id,scheduled_at,customer_id,service_id')
      .eq('tenant_id', user.tenantId!)
      .in('status', ['confirmada', 'pendiente'])
      .gte('scheduled_at', now.toISOString())
      .lte('scheduled_at', tomorrow.toISOString())
      .order('scheduled_at'),
    supabase.from('customers').select('id,full_name,phone,email').eq('tenant_id', user.tenantId!),
    supabase.from('services').select('id,name').eq('tenant_id', user.tenantId!),
  ])

  return (
    <div className="page-content">
      <RecordatoriosView
        tenantId={user.tenantId!}
        config={config as any}
        logs={(logs ?? []) as any}
        upcoming={upcoming ?? []}
        customers={customers ?? []}
        services={services ?? []}
      />
    </div>
  )
}
