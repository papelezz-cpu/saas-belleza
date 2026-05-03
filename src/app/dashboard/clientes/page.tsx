import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { CustomersList } from '@/components/tenant/CustomersList'

export default async function ClientesPage() {
  const user = await requireTenantAdmin()
  const supabase = await createClient()
  const { data: customers } = await supabase.from('customers').select('*').eq('tenant_id', user.tenantId!).order('full_name')
  return (
    <div className="page-content">
      <CustomersList customers={customers ?? []} />
    </div>
  )
}

