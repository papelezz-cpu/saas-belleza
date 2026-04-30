import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { QueueView } from '@/components/tenant/QueueView'
import { Users } from 'lucide-react'

export default async function TurnosPage() {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const today = new Date().toISOString().slice(0, 10)

  const [{ data: entries }, { data: services }] = await Promise.all([
    supabase
      .from('queue_entries')
      .select('*')
      .eq('tenant_id', user.tenantId!)
      .gte('arrived_at', today)
      .order('position', { ascending: true }),
    supabase
      .from('services')
      .select('id, name, duration_minutes')
      .eq('tenant_id', user.tenantId!)
      .eq('is_active', true)
      .order('name'),
  ])

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-indigo-50">
          <Users className="w-5 h-5 text-indigo-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Turno Digital</h1>
          <p className="text-gray-500 text-sm">Cola de espera del día</p>
        </div>
      </div>

      <QueueView entries={entries ?? []} services={services ?? []} />
    </div>
  )
}
