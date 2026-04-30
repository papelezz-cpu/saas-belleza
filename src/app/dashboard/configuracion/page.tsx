import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { ConfiguracionView } from '@/components/tenant/ConfiguracionView'
import { Settings } from 'lucide-react'
import { headers } from 'next/headers'

export default async function ConfiguracionPage() {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()
  const hdrs     = await headers()
  const host     = hdrs.get('host') ?? 'localhost:3000'
  const protocol = host.startsWith('localhost') ? 'http' : 'https'

  const { data: tenant } = await supabase
    .from('tenants')
    .select('id, name, slug, booking_mode, brand_color, phone, email')
    .eq('id', user.tenantId!)
    .single()

  const bookingUrl = tenant?.slug ? `${protocol}://${host}/reservar/${tenant.slug}` : null

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 mb-8">
        <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-violet-500/10 border border-violet-500/20">
          <Settings className="w-5 h-5 text-violet-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Configuración</h1>
          <p className="text-muted-foreground text-sm mt-1">Ajusta cómo funciona tu panel y tu página de reservas</p>
        </div>
      </div>

      <ConfiguracionView
        tenant={tenant ?? { id: user.tenantId!, name: '', slug: null, booking_mode: 'auto', brand_color: '#7c3aed', phone: null, email: null }}
        bookingUrl={bookingUrl}
      />
    </div>
  )
}
