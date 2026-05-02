import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { ServicesList } from '@/components/tenant/ServicesList'
import { BookOpen } from 'lucide-react'

export default async function CatalogoPage() {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const { data: services } = await supabase
    .from('services')
    .select('*')
    .eq('tenant_id', user.tenantId!)
    .order('is_active', { ascending: false })
    .order('name')

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/20">
            <BookOpen className="w-5 h-5 text-sky-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Catálogo de servicios</h1>
            <p className="text-muted-foreground text-sm mt-1">Gestiona tus servicios y precios</p>
          </div>
        </div>
      </div>
      <ServicesList services={services ?? []} />
    </div>
  )
}
