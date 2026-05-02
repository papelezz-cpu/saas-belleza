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
      <header style={{ paddingTop: 28, paddingBottom: 4 }}>
        <p className="t-eyebrow">Configuración</p>
        <h1 style={{ fontFamily: 'var(--font-fraunces)', fontSize: 26, fontWeight: 600, letterSpacing: '-.01em', marginTop: 4 }}>
          Tu negocio
        </h1>
      </header>

      <ConfiguracionView
        tenant={tenant ?? { id: user.tenantId!, name: '', slug: null, booking_mode: 'auto', brand_color: '#7c3aed', phone: null, email: null }}
        bookingUrl={bookingUrl}
      />
    </div>
  )
}
