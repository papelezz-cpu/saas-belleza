import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { IncomeView } from '@/components/tenant/IncomeView'
import { DollarSign } from 'lucide-react'

export default async function IngresosPage() {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const [{ data: records }, { data: services }, { data: customers }] = await Promise.all([
    supabase.from('income_records').select('*').eq('tenant_id', user.tenantId!).order('recorded_at', { ascending: false }),
    supabase.from('services').select('id, name, price').eq('tenant_id', user.tenantId!).eq('is_active', true).order('name'),
    supabase.from('customers').select('id, full_name').eq('tenant_id', user.tenantId!).order('full_name'),
  ])

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20">
            <DollarSign className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Control de ingresos</h1>
            <p className="text-muted-foreground text-sm mt-1">Registra y revisa tus cobros</p>
          </div>
        </div>
      </div>
      <IncomeView records={records ?? []} services={services ?? []} customers={customers ?? []} />
    </div>
  )
}
