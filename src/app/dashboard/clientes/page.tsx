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
      <div className="flex items-center gap-3">
        <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-indigo-50">
          <Users className="w-5 h-5 text-indigo-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Clientes</h1>
          <p className="text-gray-500 text-sm">
            {customers?.length ?? 0} cliente{customers?.length !== 1 ? 's' : ''} registrado{customers?.length !== 1 ? 's' : ''}
          </p>
        </div>
      </div>

      <CustomersList customers={customers ?? []} />
    </div>
  )
}
