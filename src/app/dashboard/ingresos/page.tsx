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
      <header style={{ paddingTop: 28, paddingBottom: 4 }}>
        <p className="t-eyebrow">Ingresos</p>
        <h1 style={{ fontFamily: 'var(--font-fraunces)', fontSize: 26, fontWeight: 600, letterSpacing: '-.01em', marginTop: 4 }}>
          Reporte de ventas
        </h1>
      </header>
      <IncomeView records={records ?? []} services={services ?? []} customers={customers ?? []} />
    </div>
  )
}
