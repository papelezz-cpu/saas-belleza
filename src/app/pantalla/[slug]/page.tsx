import { notFound } from 'next/navigation'
import { createClient as createAnonClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/types'
import { QueueDisplay } from '@/components/public/QueueDisplay'

interface Props {
  params: Promise<{ slug: string }>
}

function createPublicClient() {
  return createAnonClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  )
}

export default async function PantallaPage({ params }: Props) {
  const { slug } = await params
  const supabase = createPublicClient()

  const { data: tenant } = await supabase
    .from('tenants')
    .select('id, name, brand_color, business_type')
    .eq('slug', slug)
    .eq('is_active', true)
    .single()

  if (!tenant) notFound()

  // Verify module is active
  const { data: modules } = await supabase
    .from('tenant_modules')
    .select('module_key, is_active')
    .eq('tenant_id', tenant.id)

  const pantallaActive = modules?.some(m => m.module_key === 'pantalla' && m.is_active)
  if (!pantallaActive) notFound()

  const today = new Date().toISOString().slice(0, 10)
  const { data: entries } = await supabase
    .from('queue_entries')
    .select('id, customer_name, phone, service_id, position, status, arrived_at')
    .eq('tenant_id', tenant.id)
    .gte('arrived_at', today)
    .in('status', ['esperando', 'en_atencion'])
    .order('position')

  const { data: services } = await supabase
    .from('services')
    .select('id, name, duration_minutes')
    .eq('tenant_id', tenant.id)
    .eq('is_active', true)

  return (
    <QueueDisplay
      tenant={tenant}
      initialEntries={entries ?? []}
      services={services ?? []}
    />
  )
}
