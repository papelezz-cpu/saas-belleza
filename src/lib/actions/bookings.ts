'use server'

import { createServiceClient } from '@/lib/supabase/service'
import { createClient as createAnonClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/types'

// Cliente anon para lecturas públicas (RLS habilitado)
function createPublicClient() {
  return createAnonClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  )
}

export async function getBookingPageData(slug: string) {
  try {
    const supabase = createPublicClient()

    const { data: tenant, error: tenantError } = await supabase
      .from('tenants')
      .select('id, name, brand_color, booking_mode, business_type, slug, public_page_enabled')
      .eq('slug', slug)
      .eq('is_active', true)
      .single()

    if (tenantError || !tenant) {
      console.error('[booking] tenant error:', tenantError?.message, 'slug:', slug)
      return null
    }

    const [
      { data: services, error: svcErr },
      { data: appointments, error: apptErr },
      { data: staff, error: staffErr },
      { data: staffServices, error: ssErr },
    ] = await Promise.all([
      supabase
        .from('services')
        .select('id, name, description, duration_minutes, price')
        .eq('tenant_id', tenant.id)
        .eq('is_active', true)
        .order('name'),
      supabase
        .from('appointments')
        .select('scheduled_at, service_id, staff_id')
        .eq('tenant_id', tenant.id)
        .neq('status', 'cancelada')
        .gte('scheduled_at', new Date().toISOString()),
      supabase
        .from('staff')
        .select('id, full_name, speciality')
        .eq('tenant_id', tenant.id)
        .eq('is_active', true)
        .order('full_name'),
      supabase
        .from('staff_services')
        .select('staff_id, service_id'),
    ])

    if (svcErr)   console.error('[booking] services error:', svcErr.message)
    if (apptErr)  console.error('[booking] appointments error:', apptErr.message)
    if (staffErr) console.error('[booking] staff error:', staffErr.message)
    if (ssErr)    console.error('[booking] staff_services error:', ssErr.message)

    // Traer horarios de los empleados activos
    const staffIds = (staff ?? []).map(s => s.id)
    const { data: staffSchedules } = staffIds.length > 0
      ? await supabase.from('staff_schedules').select('*').in('staff_id', staffIds)
      : { data: [] }

    return {
      tenant,
      services:       services        ?? [],
      appointments:   appointments    ?? [],
      staff:          staff           ?? [],
      staffServices:  staffServices   ?? [],
      staffSchedules: staffSchedules  ?? [],
    }
  } catch (err) {
    console.error('[booking] unexpected error:', err)
    return null
  }
}

// Auto-asignación: empleado con menos citas ese día que ofrezca el servicio
async function autoAssignStaff(
  supabase: ReturnType<typeof createPublicClient>,
  tenantId:    string,
  serviceId:   string,
  scheduledAt: string,
): Promise<string | null> {
  const date = scheduledAt.slice(0, 10)

  const { data: eligible } = await supabase
    .from('staff_services')
    .select('staff_id')
    .eq('service_id', serviceId)

  if (!eligible?.length) return null

  const staffIds = eligible.map((e) => e.staff_id)

  // Verificar cuáles están activos
  const { data: activeStaff } = await supabase
    .from('staff')
    .select('id')
    .eq('tenant_id', tenantId)
    .eq('is_active', true)
    .in('id', staffIds)

  const activeIds = (activeStaff ?? []).map((s) => s.id)
  if (!activeIds.length) return null

  // Contar citas del día por empleado
  const { data: todayCitas } = await supabase
    .from('appointments')
    .select('staff_id')
    .eq('tenant_id', tenantId)
    .neq('status', 'cancelada')
    .gte('scheduled_at', `${date}T00:00:00`)
    .lte('scheduled_at', `${date}T23:59:59`)
    .in('staff_id', activeIds)

  const counts: Record<string, number> = {}
  activeIds.forEach((id) => { counts[id] = 0 })
  todayCitas?.forEach((c) => {
    if (c.staff_id && counts[c.staff_id] !== undefined) counts[c.staff_id]++
  })

  return activeIds.reduce((best, id) =>
    counts[id] < counts[best] ? id : best
  , activeIds[0])
}

export async function createPublicAppointment(formData: FormData) {
  const supabase = createPublicClient()

  const tenantId   = formData.get('tenant_id')  as string
  const serviceId  = formData.get('service_id') as string
  const staffIdRaw = (formData.get('staff_id')  as string) || null
  const date       = formData.get('date')        as string
  const time       = formData.get('time')        as string
  const name       = (formData.get('name')  as string) || null
  const phone      = (formData.get('phone') as string) || null
  const emailVal   = (formData.get('email') as string) || null
  const notes      = (formData.get('notes') as string) || null

  if (!tenantId || !serviceId || !date || !time || (!name && !phone)) {
    return { error: 'Ingresa al menos tu nombre o telefono.' }
  }

  const scheduled_at = `${date}T${time}:00`

  const { data: tenant } = await supabase
    .from('tenants')
    .select('booking_mode')
    .eq('id', tenantId)
    .single()

  if (!tenant) return { error: 'Negocio no encontrado.' }

  const status = tenant.booking_mode === 'manual' ? 'pendiente' : 'confirmada'

  const staffId = staffIdRaw === 'auto' || !staffIdRaw
    ? await autoAssignStaff(supabase, tenantId, serviceId, scheduled_at)
    : staffIdRaw

  const fullName = name ?? 'Cliente'
  let customerId: string | null = null

  if (phone) {
    const { data: existing } = await supabase
      .from('customers')
      .select('id')
      .eq('tenant_id', tenantId)
      .eq('phone', phone)
      .maybeSingle()

    customerId = existing?.id ?? null
    if (!customerId) {
      const { data: created } = await supabase
        .from('customers')
        .insert({ tenant_id: tenantId, full_name: fullName, phone, email: emailVal })
        .select('id')
        .single()
      customerId = created?.id ?? null
    } else if (emailVal) {
      // Actualizar email si el cliente ya existia y ahora tiene correo
      await supabase.from('customers').update({ email: emailVal }).eq('id', customerId)
    }
  } else {
    const { data: created } = await supabase
      .from('customers')
      .insert({ tenant_id: tenantId, full_name: fullName, email: emailVal })
      .select('id')
      .single()
    customerId = created?.id ?? null
  }

  const { error } = await supabase.from('appointments').insert({
    tenant_id:   tenantId,
    service_id:  serviceId,
    staff_id:    staffId,
    customer_id: customerId,
    scheduled_at,
    status,
    notes,
    source: 'public',
  })

  if (error) return { error: 'No se pudo crear la cita. Intenta de nuevo.' }

  return { success: true, status }
}

type PersonPayload = { name: string; phone: string; email: string; staffId: string; scheduledAt: string }

export async function createGroupBooking(formData: FormData) {
  const supabase     = createPublicClient()
  const tenantId     = formData.get('tenant_id')  as string
  const serviceId    = formData.get('service_id') as string
  const groupId      = formData.get('group_id')   as string
  const personsRaw   = formData.get('persons')    as string
  const persons: PersonPayload[] = JSON.parse(personsRaw)

  if (!tenantId || !serviceId || !groupId || !persons?.length)
    return { error: 'Datos incompletos.' }

  const { data: tenant } = await supabase.from('tenants').select('booking_mode').eq('id', tenantId).single()
  if (!tenant) return { error: 'Negocio no encontrado.' }

  const status = (tenant.booking_mode === 'manual' ? 'pendiente' : 'confirmada') as import('@/lib/supabase/types').AppointmentStatus
  const inserts = []

  for (const p of persons) {
    let customerId: string | null = null

    if (p.phone) {
      const cleaned = p.phone.replace(/\D/g, '')
      const { data: ex } = await supabase.from('customers').select('id')
        .eq('tenant_id', tenantId)
        .or(`phone.eq.${p.phone},phone.eq.${cleaned}`)
        .maybeSingle()
      customerId = ex?.id ?? null
      if (!customerId) {
        const { data: cr } = await supabase.from('customers')
          .insert({ tenant_id: tenantId, full_name: p.name || 'Cliente', phone: p.phone, email: p.email || null })
          .select('id').single()
        customerId = cr?.id ?? null
      }
    } else if (p.name) {
      const { data: cr } = await supabase.from('customers')
        .insert({ tenant_id: tenantId, full_name: p.name, email: p.email || null })
        .select('id').single()
      customerId = cr?.id ?? null
    }

    inserts.push({
      tenant_id:        tenantId,
      service_id:       serviceId,
      staff_id:         p.staffId || null,
      customer_id:      customerId,
      scheduled_at:     p.scheduledAt,
      status,
      source:           'public' as const,
      group_booking_id: groupId,
    })
  }

  const { error } = await supabase.from('appointments').insert(inserts)
  if (error) return { error: 'No se pudo crear la reserva grupal. Intenta de nuevo.' }

  return { success: true, status }
}

export async function getPublicBusinessData(slug: string) {
  try {
    const supabase = createPublicClient()

    const { data: tenant, error } = await supabase
      .from('tenants')
      .select('id, name, brand_color, business_type, description, public_page_enabled, slug')
      .eq('slug', slug)
      .eq('is_active', true)
      .single()

    if (error || !tenant || !tenant.public_page_enabled) return null

    const [
      { data: services },
      { data: staff },
      { data: staffSchedules },
    ] = await Promise.all([
      supabase.from('services').select('id, name, description, duration_minutes, price').eq('tenant_id', tenant.id).eq('is_active', true).order('name'),
      supabase.from('staff').select('id, full_name, speciality').eq('tenant_id', tenant.id).eq('is_active', true).order('full_name'),
      supabase.from('staff_schedules').select('staff_id, day_of_week, start_time, end_time, is_working').eq('is_working', true),
    ])

    const staffIds = (staff ?? []).map(s => s.id)
    const schedulesByStaff: Record<string, { day_of_week: number; start_time: string; end_time: string }[]> = {}
    ;(staffSchedules ?? []).filter(s => staffIds.includes(s.staff_id)).forEach(s => {
      if (!schedulesByStaff[s.staff_id]) schedulesByStaff[s.staff_id] = []
      schedulesByStaff[s.staff_id].push({ day_of_week: s.day_of_week, start_time: s.start_time, end_time: s.end_time })
    })

    return { tenant, services: services ?? [], staff: staff ?? [], schedulesByStaff }
  } catch {
    return null
  }
}

/**
 * Busca un cliente por teléfono para precargar el formulario de reserva.
 * Usa el service client para acceder aunque el cliente no esté autenticado.
 * Solo retorna nombre y email — sin datos sensibles.
 */
export async function lookupCustomerByPhone(
  tenantId: string,
  phone: string,
): Promise<{ full_name: string; email: string } | null> {
  if (!phone || phone.replace(/\D/g, '').length < 7) return null

  try {
    const supabase = createServiceClient()
    const cleaned  = phone.replace(/\D/g, '')

    const { data } = await supabase
      .from('customers')
      .select('full_name, email')
      .eq('tenant_id', tenantId)
      .or(`phone.eq.${phone},phone.eq.${cleaned},phone.ilike.%${cleaned}%`)
      .limit(1)
      .maybeSingle()

    if (!data) return null
    return { full_name: data.full_name, email: data.email ?? '' }
  } catch {
    return null
  }
}
