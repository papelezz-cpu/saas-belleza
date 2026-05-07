'use server'

import { createClient } from '@/lib/supabase/server'
import { requireTenantAdmin } from '@/lib/auth'
import { revalidatePath } from 'next/cache'
import type { AppointmentStatus, PaymentMethod } from '@/lib/supabase/types'

export async function createAppointment(formData: FormData) {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const customer_id  = (formData.get('customer_id') as string) || null
  const service_id   = (formData.get('service_id')  as string) || null
  const staff_id     = (formData.get('staff_id')    as string) || null
  const scheduled_at = formData.get('scheduled_at') as string
  const notes        = (formData.get('notes')       as string) || null

  if (!scheduled_at) return { error: 'La fecha y hora son obligatorias.' }

  const { error } = await supabase.from('appointments').insert({
    tenant_id: user.tenantId!,
    customer_id,
    service_id,
    staff_id,
    scheduled_at,
    notes,
    status: 'pendiente',
  })

  if (error) return { error: 'No se pudo crear la cita.' }

  revalidatePath('/dashboard/agenda')
  return { success: true }
}

export async function updateAppointmentStatus(appointmentId: string, status: AppointmentStatus) {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const { error } = await supabase
    .from('appointments')
    .update({ status })
    .eq('id', appointmentId)
    .eq('tenant_id', user.tenantId!)

  if (error) return { error: 'No se pudo actualizar la cita.' }

  revalidatePath('/dashboard/agenda')
  return { success: true }
}

export async function deleteAppointment(appointmentId: string) {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const { error } = await supabase
    .from('appointments')
    .delete()
    .eq('id', appointmentId)
    .eq('tenant_id', user.tenantId!)

  if (error) return { error: 'No se pudo eliminar la cita.' }

  revalidatePath('/dashboard/agenda')
  return { success: true }
}

export async function completeAppointmentWithPayment(
  appointmentId: string,
  paymentMethod: PaymentMethod,
  amount:        number,
) {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()

  const { data: appt } = await supabase
    .from('appointments').select('service_id, customer_id')
    .eq('id', appointmentId).eq('tenant_id', user.tenantId!).single()

  if (!appt) return { error: 'Cita no encontrada.' }

  const { error } = await supabase
    .from('appointments').update({ status: 'completada' })
    .eq('id', appointmentId).eq('tenant_id', user.tenantId!)

  if (error) return { error: 'No se pudo completar la cita.' }

  await supabase.from('income_records').insert({
    tenant_id:      user.tenantId!,
    appointment_id: appointmentId,
    service_id:     appt.service_id,
    customer_id:    appt.customer_id,
    amount,
    payment_method: paymentMethod,
  })

  revalidatePath('/dashboard/agenda')
  revalidatePath('/dashboard/ingresos')
  revalidatePath('/dashboard')
  return { success: true }
}

export async function cancelAndFillFromQueue(
  appointmentId: string,
  scheduledAt:   string,
  serviceId:     string | null,
  staffId:       string | null,
  queueEntryId:  string | null,
) {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()

  const { error: cancelErr } = await supabase
    .from('appointments').update({ status: 'cancelada' })
    .eq('id', appointmentId).eq('tenant_id', user.tenantId!)
  if (cancelErr) return { error: 'No se pudo cancelar la cita.' }

  if (queueEntryId) {
    const { data: entry } = await supabase
      .from('queue_entries').select('*')
      .eq('id', queueEntryId).eq('tenant_id', user.tenantId!).single()

    if (entry) {
      let customerId: string | null = null
      if (entry.phone) {
        const cleaned = entry.phone.replace(/\D/g, '')
        const { data: ex } = await supabase.from('customers').select('id')
          .eq('tenant_id', user.tenantId!)
          .or(`phone.eq.${entry.phone},phone.eq.${cleaned}`).maybeSingle()
        customerId = ex?.id ?? null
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

      await supabase.from('appointments').insert({
        tenant_id:    user.tenantId!,
        customer_id:  customerId,
        service_id:   entry.service_id ?? serviceId,
        staff_id:     staffId,
        scheduled_at: scheduledAt,
        status:       'confirmada',
        source:       'dashboard',
      })

      await supabase.from('queue_entries')
        .update({ status: 'en_atencion' })
        .eq('id', queueEntryId).eq('tenant_id', user.tenantId!)
    }
  }

  revalidatePath('/dashboard/agenda')
  revalidatePath('/dashboard/turnos')
  return { success: true }
}

export async function createCustomerAndAppointment(formData: FormData) {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const full_name    = formData.get('new_customer_name') as string
  const phone        = (formData.get('new_customer_phone') as string) || null
  const service_id   = (formData.get('service_id') as string) || null
  const scheduled_at = formData.get('scheduled_at') as string
  const notes        = (formData.get('notes') as string) || null

  if (!full_name) return { error: 'El nombre del cliente es obligatorio.' }
  if (!scheduled_at) return { error: 'La fecha y hora son obligatorias.' }

  const { data: customer, error: custError } = await supabase
    .from('customers')
    .insert({ tenant_id: user.tenantId!, full_name, phone })
    .select('id')
    .single()

  if (custError || !customer) return { error: 'No se pudo crear el cliente.' }

  const { error: apptError } = await supabase.from('appointments').insert({
    tenant_id:   user.tenantId!,
    customer_id: customer.id,
    service_id,
    scheduled_at,
    notes,
    status: 'pendiente',
  })

  if (apptError) return { error: 'Cliente creado, pero no se pudo crear la cita.' }

  revalidatePath('/dashboard/agenda')
  revalidatePath('/dashboard/clientes')
  return { success: true }
}
