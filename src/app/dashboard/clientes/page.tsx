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
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-violet-500/10 border border-violet-500/20">
            <Users className="w-5 h-5 text-violet-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Clientes</h1>
            <p className="text-muted-foreground text-sm mt-1">
              {customers?.length ?? 0} cliente{customers?.length !== 1 ? 's' : ''} registrado{customers?.length !== 1 ? 's' : ''}
            </p>
          </div>
        </div>
      </div>
      <CustomersList customers={customers ?? []} />
    </div>
  )
}
