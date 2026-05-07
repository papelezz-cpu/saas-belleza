import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/types'

interface Props {
  params: Promise<{ slug: string }>
}

function anon() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  )
}

export default async function PantallaPage({ params }: Props) {
  const { slug } = await params
  const db       = anon()

  const { data: tenant, error } = await db
    .from('tenants')
    .select('id, name, brand_color, business_type')
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle()

  return (
    <div style={{ background: '#0a0a0a', color: '#fff', height: '100vh', padding: 40, fontFamily: 'monospace' }}>
      <p>slug: {slug}</p>
      <p>tenant: {JSON.stringify(tenant)}</p>
      <p>error: {JSON.stringify(error)}</p>
      <p>SUPABASE_URL set: {!!process.env.NEXT_PUBLIC_SUPABASE_URL ? 'SI' : 'NO'}</p>
    </div>
  )
}
