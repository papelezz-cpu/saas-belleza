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
      <header style={{ paddingTop: 28, paddingBottom: 4 }}>
        <p className="t-eyebrow">Catálogo</p>
        <h1 style={{ fontFamily: 'var(--font-fraunces)', fontSize: 26, fontWeight: 600, letterSpacing: '-.01em', marginTop: 4 }}>
          Servicios y precios
        </h1>
      </header>
      <ServicesList services={services ?? []} />
    </div>
  )
}
