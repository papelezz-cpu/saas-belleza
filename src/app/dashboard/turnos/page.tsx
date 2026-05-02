import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { QueueView } from '@/components/tenant/QueueView'
import { Users } from 'lucide-react'

export default async function TurnosPage() {
  const user = await requireTenantAdmin()
  const supabase = await createClient()
  const today = new Date().toISOString().slice(0, 10)

  const [{ data: entries }, { data: services }] = await Promise.all([
    supabase.from('queue_entries').select('*').eq('tenant_id', user.tenantId!).gte('arrived_at', today).order('position', { ascending: true }),
    supabase.from('services').select('id, name, duration_minutes').eq('tenant_id', user.tenantId!).eq('is_active', true).order('name'),
  ])

  return (
    <div className="space-y-6">
      <header style={{ paddingTop: 28, paddingBottom: 4 }}>
        <p className="t-eyebrow">Turno Digital</p>
        <h1 style={{ fontFamily: 'var(--font-fraunces)', fontSize: 26, fontWeight: 600, letterSpacing: '-.01em', marginTop: 4 }}>
          Cola de espera
        </h1>
      </header>
      <QueueView entries={entries ?? []} services={services ?? []} />
    </div>
  )
}
