import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { QueueView } from '@/components/tenant/QueueView'

export default async function TurnosPage() {
  const user = await requireTenantAdmin()
  const supabase = await createClient()
  const today = new Date().toISOString().slice(0, 10)
  const [{ data: entries }, { data: services }] = await Promise.all([
    supabase.from('queue_entries').select('*').eq('tenant_id', user.tenantId!).gte('arrived_at', today).order('position'),
    supabase.from('services').select('id,name,duration_minutes').eq('tenant_id', user.tenantId!).eq('is_active', true).order('name'),
  ])
  return (
    <div className="page-content">
      <QueueView entries={entries ?? []} services={services ?? []} />
    </div>
  )
}

