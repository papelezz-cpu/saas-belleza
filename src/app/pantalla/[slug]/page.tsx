import { notFound } from 'next/navigation'
import { createServiceClient } from '@/lib/supabase/service'
import { QueueDisplay } from '@/components/public/QueueDisplay'

interface Props {
  params: Promise<{ slug: string }>
}

export default async function PantallaPage({ params }: Props) {
  const { slug } = await params
  const db       = createServiceClient()

  const { data: tenant } = await db
    .from('tenants')
    .select('id, name, brand_color, business_type')
    .eq('slug', slug)
    .eq('is_active', true)
    .single()

  if (!tenant) notFound()

  const { data: mod } = await db
    .from('tenant_modules')
    .select('is_active')
    .eq('tenant_id', tenant.id)
    .eq('module_key', 'pantalla')
    .single()

  if (!mod?.is_active) notFound()

  const today = new Date().toISOString().slice(0, 10)

  const [{ data: entries }, { data: services }] = await Promise.all([
    db.from('queue_entries')
      .select('id, customer_name, phone, service_id, position, status, arrived_at')
      .eq('tenant_id', tenant.id)
      .gte('arrived_at', today)
      .in('status', ['esperando', 'en_atencion'])
      .order('position'),
    db.from('services')
      .select('id, name, duration_minutes')
      .eq('tenant_id', tenant.id)
      .eq('is_active', true),
  ])

  return (
    <QueueDisplay
      tenant={tenant}
      initialEntries={entries ?? []}
      services={services ?? []}
    />
  )
}
