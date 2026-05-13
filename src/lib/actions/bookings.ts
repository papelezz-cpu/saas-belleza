'use server'

import { createServiceClient } from '@/lib/supabase/service'
import { createClient as createAnonClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/types'
import { sendPushToTenant } from '@/lib/push/sender'

function formatBookingTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('es-MX', {
      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
    })
  } catch {
    return ''
  }
}

/** Verifica si la fecha (YYYY-MM-DD) cae dentro de algún cierre del tenant. */
async function isDateClosed(
  supabase: ReturnType<typeof createPublicClient>,
  tenantId: string,
  scheduledAt: string,
): Promise<boolean> {
  const day = scheduledAt.slice(0, 10)
  const { data } = await supabase
    .from('tenant_closures')
    .select('id')
    .eq('tenant_id', tenantId)
    .lte('date_from', day)
    .gte('date_to', day)
    .limit(1)
  return !!data?.length
}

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

    const today = new Date().toISOString().slice(0, 10)

    const [
      { data: services, error: svcErr },
      { data: appointments, error: apptErr },
      { data: staff, error: staffErr },
      { data: staffServices, error: ssErr },
      { data: closures, error: closErr },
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
      supabase
        .from('tenant_closures')
        .select('date_from, date_to, label')
        .eq('tenant_id', tenant.id)
        .gte('date_to', today)
        .order('date_from', { ascending: true }),
    ])

    if (svcErr)   console.error('[booking] services error:', svcErr.message)
    if (apptErr)  console.error('[booking] appointments error:', apptErr.message)
    if (staffErr) console.error('[booking] staff error:', staffErr.message)
    if (ssErr)    console.error('[booking] staff_services error:', ssErr.message)
    if (closErr)  console.error('[booking] closures error:', closErr.message)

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
      closures:       closures        ?? [],
    }
  } catch (err) {
    console.error('[booking] unexpected error:', err)
    return null
  }
}

// Detecta si un empleado ya tiene una cita que se traslapa con el horario solicitado.
// Usa horas UTC para ser independiente de la zona horaria del cliente.
async function hasScheduleConflict(
  supabase: ReturnType<typeof createPublicClient>,
  tenantId: string,
  staffId: string,
  scheduledAt: string,       // ISO UTC, ej. "2025-05-12T09:00:00.000Z"
  newServiceId: string,
): Promise<boolean> {
  const dayUTC = scheduledAt.slice(0, 10) // extrae "YYYY-MM-DD" del timestamp UTC

  const [{ data: svcData }, { data: dayAppts }] = await Promise.all([
    supabase.from('services').select('duration_minutes').eq('id', newServiceId).single(),
    supabase
      .from('appointments')
      .select('scheduled_at, service_id')
      .eq('tenant_id', tenantId)
      .eq('staff_id', staffId)
      .neq('status', 'cancelada')
      .gte('scheduled_at', `${dayUTC}T00:00:00.000Z`)
      .lte('scheduled_at', `${dayUTC}T23:59:59.999Z`),
  ])

  if (!dayAppts?.length) return false

  const newDur   = svcData?.duration_minutes ?? 30
  const newStart = new Date(scheduledAt).getUTCHours() * 60 + new Date(scheduledAt).getUTCMinutes()
  const newEnd   = newStart + newDur

  // Obtener duraciones de las citas existentes en un solo query
  const existingSvcIds = [...new Set(dayAppts.map(a => a.service_id).filter(Boolean))] as string[]
  const { data: existingSvcs } = existingSvcIds.length
    ? await supabase.from('services').select('id, duration_minutes').in('id', existingSvcIds)
    : { data: [] }

  const durByServiceId = Object.fromEntries((existingSvcs ?? []).map(s => [s.id, s.duration_minutes]))

  return dayAppts.some(appt => {
    const aStart = new Date(appt.scheduled_at).getUTCHours() * 60 + new Date(appt.scheduled_at).getUTCMinutes()
    const aDur   = appt.service_id ? (durByServiceId[appt.service_id] ?? 30) : 30
    const aEnd   = aStart + aDur
    return newStart < aEnd && newEnd > aStart
  })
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

  const tenantId    = formData.get('tenant_id')    as string
  const serviceId   = formData.get('service_id')   as string
  const staffIdRaw  = (formData.get('staff_id')    as string) || null
  const scheduled_at = formData.get('scheduled_at') as string
  const name        = (formData.get('name')  as string) || null
  const phone       = (formData.get('phone') as string) || null
  const emailVal    = (formData.get('email') as string) || null
  const notes       = (formData.get('notes') as string) || null

  if (!tenantId || !serviceId || !scheduled_at || (!name && !phone)) {
    return { error: 'Ingresa al menos tu nombre o telefono.' }
  }

  const { data: tenant } = await supabase
    .from('tenants')
    .select('booking_mode')
    .eq('id', tenantId)
    .single()

  if (!tenant) return { error: 'Negocio no encontrado.' }

  const status = tenant.booking_mode === 'manual' ? 'pendiente' : 'confirmada'

  // Bloquear reservas en días de cierre
  if (await isDateClosed(supabase, tenantId, scheduled_at)) {
    return { error: 'Ese día el negocio está cerrado. Por favor elige otra fecha.' }
  }

  const staffId = staffIdRaw === 'auto' || !staffIdRaw
    ? await autoAssignStaff(supabase, tenantId, serviceId, scheduled_at)
    : staffIdRaw

  // Validar conflicto de horario en el servidor (independiente de zona horaria)
  if (staffId) {
    const conflict = await hasScheduleConflict(supabase, tenantId, staffId, scheduled_at, serviceId)
    if (conflict) return { error: 'Este horario ya fue reservado. Por favor elige otro horario.' }
  }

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

  const { data: created, error } = await supabase.from('appointments').insert({
    tenant_id:   tenantId,
    service_id:  serviceId,
    staff_id:    staffId,
    customer_id: customerId,
    scheduled_at,
    status,
    notes,
    source: 'public',
  }).select('id').single()

  if (error || !created) return { error: 'No se pudo crear la cita. Intenta de nuevo.' }

  // Push notification al tenant (best-effort, no rompe el flujo si falla)
  const { data: svc } = await supabase
    .from('services').select('name').eq('id', serviceId).maybeSingle()
  const when = formatBookingTime(scheduled_at)
  const serviceName = svc?.name ?? 'Servicio'
  const isPending = status === 'pendiente'

  await sendPushToTenant(tenantId, {
    title: isPending ? 'Solicitud de reserva pendiente' : 'Nueva reserva',
    body:  isPending
      ? `${fullName} — ${serviceName} · ${when}. Necesita tu aprobación.`
      : `${fullName} — ${serviceName} · ${when}`,
    url:   isPending ? '/dashboard/solicitudes' : '/dashboard/agenda',
    tag:   `appointment-${created.id}`,
  })

  return { success: true, status, code: created.id }
}

type PersonPayload = { name: string; phone: string; email: string; staffId: string; scheduledAt: string; serviceId: string }

export async function createGroupBooking(formData: FormData) {
  const supabase     = createPublicClient()
  const tenantId     = formData.get('tenant_id')  as string
  const groupId      = formData.get('group_id')   as string
  const personsRaw   = formData.get('persons')    as string
  const persons: PersonPayload[] = JSON.parse(personsRaw)

  if (!tenantId || !groupId || !persons?.length)
    return { error: 'Datos incompletos.' }

  const { data: tenant } = await supabase.from('tenants').select('booking_mode').eq('id', tenantId).single()
  if (!tenant) return { error: 'Negocio no encontrado.' }

  const status = (tenant.booking_mode === 'manual' ? 'pendiente' : 'confirmada') as import('@/lib/supabase/types').AppointmentStatus
  const source = (formData.get('source') as string) === 'dashboard' ? 'dashboard' as const : 'public' as const
  const inserts = []

  for (const p of persons) {
    // Bloquear si la fecha cae en un día de cierre
    if (p.scheduledAt && await isDateClosed(supabase, tenantId, p.scheduledAt)) {
      return { error: 'Una de las fechas elegidas el negocio está cerrado. Por favor elige otra fecha.' }
    }

    // Validar conflicto de horario por persona antes de crear
    if (p.staffId && p.staffId !== 'auto' && p.serviceId && p.scheduledAt) {
      const conflict = await hasScheduleConflict(supabase, tenantId, p.staffId, p.scheduledAt, p.serviceId)
      if (conflict) return { error: `Horario ${new Date(p.scheduledAt).getUTCHours().toString().padStart(2,'0')}:${new Date(p.scheduledAt).getUTCMinutes().toString().padStart(2,'0')} ya reservado. Por favor elige otro.` }
    }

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
      service_id:       p.serviceId || null,
      staff_id:         p.staffId || null,
      customer_id:      customerId,
      scheduled_at:     p.scheduledAt,
      status,
      source,
      group_booking_id: groupId,
    })
  }

  const { error } = await supabase.from('appointments').insert(inserts)
  if (error) return { error: 'No se pudo crear la reserva grupal. Intenta de nuevo.' }

  // Push solo cuando el origen es público (no cuando el equipo crea desde dashboard)
  if (source === 'public') {
    const firstWhen = formatBookingTime(persons[0]?.scheduledAt ?? '')
    const isPending = status === 'pendiente'
    await sendPushToTenant(tenantId, {
      title: isPending ? 'Solicitud de reserva grupal pendiente' : 'Nueva reserva grupal',
      body:  isPending
        ? `${persons.length} persona(s) · ${firstWhen}. Necesita tu aprobación.`
        : `${persons.length} persona(s) · ${firstWhen}`,
      url:   isPending ? '/dashboard/solicitudes' : '/dashboard/agenda',
      tag:   `group-${groupId}`,
    })
  }

  return { success: true, status, code: groupId }
}

export async function getPublicBusinessData(slug: string) {
  try {
    const supabase = createPublicClient()

    const { data: tenant, error } = await supabase
      .from('tenants')
      .select('id, name, brand_color, business_type, description, public_page_enabled, slug, address, phone, hero_image_url, instagram_url, tiktok_url, facebook_url, whatsapp_number')
      .eq('slug', slug)
      .eq('is_active', true)
      .single()

    if (error || !tenant || !tenant.public_page_enabled) return null

    const [
      { data: services },
      { data: staff },
      { data: staffSchedules },
      { data: images },
    ] = await Promise.all([
      supabase.from('services').select('id, name, description, duration_minutes, price').eq('tenant_id', tenant.id).eq('is_active', true).order('name'),
      supabase.from('staff').select('id, full_name, speciality').eq('tenant_id', tenant.id).eq('is_active', true).order('full_name'),
      supabase.from('staff_schedules').select('staff_id, day_of_week, start_time, end_time, is_working').eq('is_working', true),
      supabase.from('tenant_images').select('kind, position, image_url').eq('tenant_id', tenant.id).order('position'),
    ])

    const staffIds = (staff ?? []).map(s => s.id)
    const schedulesByStaff: Record<string, { day_of_week: number; start_time: string; end_time: string }[]> = {}
    ;(staffSchedules ?? []).filter(s => staffIds.includes(s.staff_id)).forEach(s => {
      if (!schedulesByStaff[s.staff_id]) schedulesByStaff[s.staff_id] = []
      schedulesByStaff[s.staff_id].push({ day_of_week: s.day_of_week, start_time: s.start_time, end_time: s.end_time })
    })

    return { tenant, services: services ?? [], staff: staff ?? [], schedulesByStaff, images: images ?? [] }
  } catch {
    return null
  }
}

/**
 * Resuelve un código (id de cita individual o group_booking_id) a la
 * información completa para renderizar el comprobante de reserva.
 * No requiere autenticación: cualquiera con el link puede ver el comprobante.
 */
export async function getReservaByCode(code: string) {
  if (!code) return null
  const supabase = createPublicClient()

  // Intento 1: cita individual por id
  const { data: single } = await supabase
    .from('appointments')
    .select('id, scheduled_at, status, service_id, staff_id, customer_id, tenant_id, group_booking_id')
    .eq('id', code)
    .maybeSingle()

  // Intento 2: reserva grupal por group_booking_id
  const { data: groupRows } = await supabase
    .from('appointments')
    .select('id, scheduled_at, status, service_id, staff_id, customer_id, tenant_id, group_booking_id')
    .eq('group_booking_id', code)

  const rows = single ? [single] : (groupRows ?? [])
  if (!rows.length) return null

  const tenantId    = rows[0].tenant_id
  const serviceIds  = [...new Set(rows.map(r => r.service_id).filter(Boolean) as string[])]
  const staffIds    = [...new Set(rows.map(r => r.staff_id).filter(Boolean) as string[])]
  const customerIds = [...new Set(rows.map(r => r.customer_id).filter(Boolean) as string[])]

  const [{ data: tenant }, { data: services }, { data: staff }, { data: customers }] = await Promise.all([
    supabase.from('tenants')
      .select('id, name, business_type, slug, brand_color, phone, email, address')
      .eq('id', tenantId).single(),
    serviceIds.length
      ? supabase.from('services').select('id, name, duration_minutes, price').in('id', serviceIds)
      : Promise.resolve({ data: [] as { id: string; name: string; duration_minutes: number; price: number }[] }),
    staffIds.length
      ? supabase.from('staff').select('id, full_name, speciality').in('id', staffIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string; speciality: string | null }[] }),
    customerIds.length
      ? supabase.from('customers').select('id, full_name, phone, email').in('id', customerIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string; phone: string | null; email: string | null }[] }),
  ])

  if (!tenant) return null

  const svcById  = Object.fromEntries((services  ?? []).map(s => [s.id, s]))
  const staffById= Object.fromEntries((staff     ?? []).map(s => [s.id, s]))
  const custById = Object.fromEntries((customers ?? []).map(c => [c.id, c]))

  const items = rows.map(r => ({
    id: r.id,
    scheduled_at: r.scheduled_at,
    status: r.status,
    service: r.service_id  ? svcById[r.service_id]   ?? null : null,
    staff:   r.staff_id    ? staffById[r.staff_id]   ?? null : null,
    customer:r.customer_id ? custById[r.customer_id] ?? null : null,
  })).sort((a,b) => a.scheduled_at.localeCompare(b.scheduled_at))

  return {
    code,
    isGroup: !single,
    tenant,
    items,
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
