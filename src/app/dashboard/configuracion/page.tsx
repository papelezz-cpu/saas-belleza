import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { ConfiguracionView } from '@/components/tenant/ConfiguracionView'
import { headers } from 'next/headers'

export default async function ConfiguracionPage() {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()
  const hdrs     = await headers()
  const host     = hdrs.get('host') ?? 'localhost:3000'
  const protocol = host.startsWith('localhost') ? 'http' : 'https'
  const { data: tenant } = await supabase.from('tenants')
    .select('id,name,slug,booking_mode,brand_color,phone,email').eq('id', user.tenantId!).single()
  const bookingUrl = tenant?.slug ? `${protocol}://${host}/reservar/${tenant.slug}` : null
  return (
    <div className="page-content">
      <ConfiguracionView
        tenant={tenant ?? { id: user.tenantId!, name: '', slug: null, booking_mode: 'auto', brand_color: '#7c3aed', phone: null, email: null }}
        bookingUrl={bookingUrl}
      />
    </div>
  )
}

