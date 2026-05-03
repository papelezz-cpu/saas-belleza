import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { ServicesList } from '@/components/tenant/ServicesList'

export default async function CatalogoPage() {
  const user = await requireTenantAdmin()
  const supabase = await createClient()
  const { data: services } = await supabase.from('services').select('*').eq('tenant_id', user.tenantId!)
    .order('is_active', { ascending: false }).order('name')
  return (
    <div className="page-content">
      <ServicesList services={services ?? []} />
    </div>
  )
}

