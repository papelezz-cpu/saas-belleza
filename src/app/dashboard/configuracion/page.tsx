import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { ConfiguracionView } from '@/components/tenant/ConfiguracionView'
import { headers } from 'next/headers'
import type { ModuleKey } from '@/lib/supabase/types'

export default async function ConfiguracionPage() {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()
  const hdrs     = await headers()
  const host     = hdrs.get('host') ?? 'localhost:3000'
  const protocol = host.startsWith('localhost') ? 'http' : 'https'

  const [{ data: tenant }, { data: modules }, { data: closures }] = await Promise.all([
    supabase.from('tenants')
      .select('id,name,slug,booking_mode,brand_color,phone,email,public_page_enabled')
      .eq('id', user.tenantId!).single(),
    supabase.from('tenant_modules')
      .select('module_key,is_active')
      .eq('tenant_id', user.tenantId!),
    supabase.from('tenant_closures')
      .select('id, date_from, date_to, label, created_at')
      .eq('tenant_id', user.tenantId!)
      .order('date_from', { ascending: true }),
  ])

  const activeModules = (modules ?? []).filter(m => m.is_active).map(m => m.module_key as ModuleKey)
  const publicUrl  = tenant?.slug ? `${protocol}://${host}/${tenant.slug}` : null
  const bookingUrl = tenant?.slug ? `${protocol}://${host}/${tenant.slug}/reservar` : null

  return (
    <div className="page-content">
      <ConfiguracionView
        tenant={tenant ?? { id: user.tenantId!, name: '', slug: null, booking_mode: 'auto', brand_color: '#7c3aed', phone: null, email: null, public_page_enabled: false }}
        bookingUrl={bookingUrl}
        publicUrl={publicUrl}
        activeModules={activeModules}
        closures={closures ?? []}
      />
    </div>
  )
}

