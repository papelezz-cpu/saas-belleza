'use server'

import { createClient } from '@/lib/supabase/server'
import { requireTenantAdmin } from '@/lib/auth'
import { revalidatePath } from 'next/cache'
import type { QueueStatus, PaymentMethod } from '@/lib/supabase/types'

export async function addToQueue(formData: FormData) {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const customer_name = formData.get('customer_name') as string
  const phone         = (formData.get('phone') as string) || null
  const service_id    = (formData.get('service_id') as string) || null

  if (!customer_name) return { error: 'El nombre es obligatorio.' }

  // Calcular la siguiente posición
  const { data: last } = await supabase
    .from('queue_entries')
    .select('position')
    .eq('tenant_id', user.tenantId!)
    .in('status', ['esperando', 'en_atencion'])
    .order('position', { ascending: false })
    .limit(1)
    .single()

  const position = (last?.position ?? 0) + 1

  const { error } = await supabase.from('queue_entries').insert({
    tenant_id: user.tenantId!,
    customer_name,
    phone,
    service_id,
    position,
  })

  if (error) return { error: 'No se pudo agregar a la fila.' }

  revalidatePath('/dashboard/turnos')
  return { success: true }
}

export async function updateQueueStatus(entryId: string, status: QueueStatus) {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const { error } = await supabase
    .from('queue_entries')
    .update({ status })
    .eq('id', entryId)
    .eq('tenant_id', user.tenantId!)

  if (error) return { error: 'No se pudo actualizar el turno.' }

  revalidatePath('/dashboard/turnos')
  return { success: true }
}

export async function removeFromQueue(entryId: string) {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const { error } = await supabase
    .from('queue_entries')
    .delete()
    .eq('id', entryId)
    .eq('tenant_id', user.tenantId!)

  if (error) return { error: 'No se pudo eliminar el turno.' }

  revalidatePath('/dashboard/turnos')
  return { success: true }
}

export async function completeWithPayment(
  entryId:       string,
  paymentMethod: PaymentMethod,
  amount:        number,
  serviceId:     string | null,
) {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()

  // Buscar el appointment vinculado (creado al aceptar el turno)
  const { data: entry } = await supabase
    .from('queue_entries').select('*')
    .eq('id', entryId).eq('tenant_id', user.tenantId!).single()

  if (!entry) return { error: 'Turno no encontrado.' }

  // Buscar customer por telefono o nombre
  let customerId: string | null = null
  if (entry.phone) {
    const cleaned = entry.phone.replace(/\D/g, '')
    const { data: cust } = await supabase.from('customers').select('id')
      .eq('tenant_id', user.tenantId!)
      .or(`phone.eq.${entry.phone},phone.eq.${cleaned}`)
      .maybeSingle()
    customerId = cust?.id ?? null
  }

  // Buscar el appointment creado al aceptar (mismo customer + service, hoy)
  const today = new Date().toISOString().slice(0, 10)
  let appointmentId: string | null = null
  if (customerId) {
    const { data: appt } = await supabase.from('appointments').select('id')
      .eq('tenant_id', user.tenantId!)
      .eq('customer_id', customerId)
      .eq('source', 'dashboard')
      .gte('scheduled_at', `${today}T00:00:00`)
      .order('scheduled_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    appointmentId = appt?.id ?? null
  }

  // Registrar ingreso
  await supabase.from('income_records').insert({
    tenant_id:      user.tenantId!,
    appointment_id: appointmentId,
    service_id:     serviceId ?? entry.service_id,
    customer_id:    customerId,
    amount,
    payment_method: paymentMethod,
  })

  // Marcar turno como completado
  const { error } = await supabase.from('queue_entries')
    .update({ status: 'completado' })
    .eq('id', entryId).eq('tenant_id', user.tenantId!)

  if (error) return { error: 'No se pudo completar el turno.' }

  revalidatePath('/dashboard/turnos')
  revalidatePath('/dashboard/ingresos')
  revalidatePath('/dashboard')
  return { success: true }
}

export async function acceptQueueEntry(
  entryId:     string,
  serviceId:   string | null,
  staffId:     string | null,
  scheduledAt: string,
) {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()

  const { data: entry } = await supabase
    .from('queue_entries').select('*')
    .eq('id', entryId).eq('tenant_id', user.tenantId!).single()

  if (!entry) return { error: 'Turno no encontrado.' }

  // Buscar o crear cliente
  let customerId: string | null = null
  if (entry.phone) {
    const cleaned = entry.phone.replace(/\D/g, '')
    const { data: existing } = await supabase.from('customers').select('id')
      .eq('tenant_id', user.tenantId!)
      .or(`phone.eq.${entry.phone},phone.eq.${cleaned}`)
      .maybeSingle()
    customerId = existing?.id ?? null
    if (!customerId) {
      const { data: cr } = await supabase.from('customers')
        .insert({ tenant_id: user.tenantId!, full_name: entry.customer_name, phone: entry.phone })
        .select('id').single()
      customerId = cr?.id ?? null
    }
  } else {
    const { data: cr } = await supabase.from('customers')
      .insert({ tenant_id: user.tenantId!, full_name: entry.customer_name })
      .select('id').single()
    customerId = cr?.id ?? null
  }

  // Crear cita en el calendario para bloquear el horario
  const finalService = serviceId ?? entry.service_id
  if (finalService) {
    await supabase.from('appointments').insert({
      tenant_id:    user.tenantId!,
      customer_id:  customerId,
      service_id:   finalService,
      staff_id:     staffId,
      scheduled_at: scheduledAt,
      status:       'confirmada',
      source:       'dashboard',
    })
  }

  // Actualizar estado del turno
  const { error } = await supabase.from('queue_entries')
    .update({ status: 'en_atencion' })
    .eq('id', entryId).eq('tenant_id', user.tenantId!)

  if (error) return { error: 'No se pudo actualizar el turno.' }

  revalidatePath('/dashboard/turnos')
  revalidatePath('/dashboard/agenda')
  return { success: true }
}
