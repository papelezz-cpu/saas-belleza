import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { CustomersList } from '@/components/tenant/CustomersList'
import { Users } from 'lucide-react'

export default async function ClientesPage() {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const { data: customers } = await supabase
    .from('customers')
    .select('*')
    .eq('tenant_id', user.tenantId!)
    .order('full_name')

  return (
    <div className="space-y-6">
      <header style={{ paddingTop: 28, paddingBottom: 4 }}>
        <p className="t-eyebrow">Clientes</p>
        <h1 style={{ fontFamily: 'var(--font-fraunces)', fontSize: 26, fontWeight: 600, letterSpacing: '-.01em', marginTop: 4 }}>
          Tu base de clientes
        </h1>
      </header>
      <CustomersList customers={customers ?? []} />
    </div>
  )
}
