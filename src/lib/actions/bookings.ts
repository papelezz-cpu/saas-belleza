'use server'

import { createServiceClient } from '@/lib/supabase/service'

export async function getBookingPageData(slug: string) {
  const supabase = createServiceClient()

  const { data: tenant } = await supabase
    .from('tenants')
    .select('id, name, brand_color, booking_mode, business_type')
    .eq('slug', slug)
    .eq('is_active', true)
    .single()

  if (!tenant) return null

  const [{ data: services }, { data: appointments }] = await Promise.all([
    supabase
      .from('services')
      .select('id, name, description, duration_minutes, price')
      .eq('tenant_id', tenant.id)
      .eq('is_active', true)
      .order('name'),
    supabase
      .from('appointments')
      .select('scheduled_at, service_id')
      .eq('tenant_id', tenant.id)
      .neq('status', 'cancelada')
      .gte('scheduled_at', new Date().toISOString()),
  ])

  return { tenant, services: services ?? [], appointments: appointments ?? [] }
}

export async function createPublicAppointment(formData: FormData) {
  const supabase = createServiceClient()

  const tenantId  = formData.get('tenant_id')  as string
  const serviceId = formData.get('service_id') as string
  const date      = formData.get('date')        as string
  const time      = formData.get('time')        as string
  const name      = formData.get('name')        as string
  const phone     = (formData.get('phone') as string) || null
  const notes     = (formData.get('notes') as string) || null

  if (!tenantId || !serviceId || !date || !time || !name) {
    return { error: 'Faltan datos obligatorios.' }
  }

  const scheduled_at = `${date}T${time}:00`

  const { data: tenant } = await supabase
    .from('tenants')
    .select('booking_mode')
    .eq('id', tenantId)
    .single()

  if (!tenant) return { error: 'Negocio no encontrado.' }

  const status = tenant.booking_mode === 'manual' ? 'pendiente' : 'confirmada'

  // Buscar cliente existente por teléfono, o crear uno nuevo
  let customerId: string | null = null
  if (phone) {
    const { data: existing } = await supabase
      .from('customers')
      .select('id')
      .eq('tenant_id', tenantId)
      .eq('phone', phone)
      .single()

    if (existing) {
      customerId = existing.id
    } else {
      const { data: created } = await supabase
        .from('customers')
        .insert({ tenant_id: tenantId, full_name: name, phone })
        .select('id')
        .single()
      customerId = created?.id ?? null
    }
  } else {
    const { data: created } = await supabase
      .from('customers')
      .insert({ tenant_id: tenantId, full_name: name })
      .select('id')
      .single()
    customerId = created?.id ?? null
  }

  const { error } = await supabase.from('appointments').insert({
    tenant_id:   tenantId,
    service_id:  serviceId,
    customer_id: customerId,
    scheduled_at,
    status,
    notes,
    source: 'public',
  })

  if (error) return { error: 'No se pudo crear la cita. Intenta de nuevo.' }

  return { success: true, status }
}
