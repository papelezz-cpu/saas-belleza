'use server'

import { createClient } from '@/lib/supabase/server'
import { requireTenantAdmin } from '@/lib/auth'
import { revalidatePath } from 'next/cache'

/* ── Horario por defecto: Lun-Vie 09:00-18:00 ─────────────────── */
function defaultSchedule(staffId: string) {
  return Array.from({ length: 7 }, (_, day) => ({
    staff_id:    staffId,
    day_of_week: day,
    start_time:  '09:00',
    end_time:    '18:00',
    is_working:  day >= 1 && day <= 5, // lunes a viernes
  }))
}

/* ── Crear empleado ─────────────────────────────────────────────── */
export async function createStaff(formData: FormData) {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()

  const full_name  = formData.get('full_name')  as string
  const phone      = (formData.get('phone')      as string) || null
  const email      = (formData.get('email')      as string) || null
  const speciality = (formData.get('speciality') as string) || null

  if (!full_name) return { error: 'El nombre es obligatorio.' }

  const { data: member, error } = await supabase
    .from('staff')
    .insert({ tenant_id: user.tenantId!, full_name, phone, email, speciality })
    .select('id')
    .single()

  if (error || !member) return { error: 'No se pudo crear el empleado.' }

  // Servicios
  const serviceIds = formData.getAll('service_ids') as string[]
  if (serviceIds.length > 0) {
    await supabase.from('staff_services').insert(
      serviceIds.map(service_id => ({ staff_id: member.id, service_id }))
    )
  }

  // Horario enviado desde el formulario
  const scheduleJson = formData.get('schedule') as string | null
  if (scheduleJson) {
    try {
      const schedules = JSON.parse(scheduleJson) as { day_of_week: number; start_time: string; end_time: string; is_working: boolean }[]
      await supabase.from('staff_schedules').insert(
        schedules.map(s => ({ staff_id: member.id, ...s }))
      )
    } catch {
      // Si falla, inserta el horario por defecto
      await supabase.from('staff_schedules').insert(defaultSchedule(member.id))
    }
  } else {
    await supabase.from('staff_schedules').insert(defaultSchedule(member.id))
  }

  revalidatePath('/dashboard/equipo')
  return { success: true }
}

/* ── Actualizar empleado ─────────────────────────────────────────── */
export async function updateStaff(staffId: string, formData: FormData) {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()

  const full_name  = formData.get('full_name')  as string
  const phone      = (formData.get('phone')      as string) || null
  const email      = (formData.get('email')      as string) || null
  const speciality = (formData.get('speciality') as string) || null

  if (!full_name) return { error: 'El nombre es obligatorio.' }

  const { error } = await supabase
    .from('staff')
    .update({ full_name, phone, email, speciality })
    .eq('id', staffId)
    .eq('tenant_id', user.tenantId!)

  if (error) return { error: 'No se pudo actualizar el empleado.' }

  // Servicios
  const serviceIds = formData.getAll('service_ids') as string[]
  await supabase.from('staff_services').delete().eq('staff_id', staffId)
  if (serviceIds.length > 0) {
    await supabase.from('staff_services').insert(
      serviceIds.map(service_id => ({ staff_id: staffId, service_id }))
    )
  }

  // Horario
  const scheduleJson = formData.get('schedule') as string | null
  if (scheduleJson) {
    try {
      const schedules = JSON.parse(scheduleJson) as { day_of_week: number; start_time: string; end_time: string; is_working: boolean }[]
      await supabase.from('staff_schedules').delete().eq('staff_id', staffId)
      await supabase.from('staff_schedules').insert(
        schedules.map(s => ({ staff_id: staffId, ...s }))
      )
    } catch { /* ignorar error de parseo */ }
  }

  revalidatePath('/dashboard/equipo')
  return { success: true }
}

/* ── Toggle estado ──────────────────────────────────────────────── */
export async function toggleStaffStatus(staffId: string, isActive: boolean) {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()

  const { error } = await supabase
    .from('staff')
    .update({ is_active: isActive })
    .eq('id', staffId)
    .eq('tenant_id', user.tenantId!)

  if (error) return { error: 'No se pudo actualizar el estado.' }

  revalidatePath('/dashboard/equipo')
  return { success: true }
}

/* ── Eliminar empleado ──────────────────────────────────────────── */
export async function deleteStaff(staffId: string) {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()

  const { error } = await supabase
    .from('staff')
    .delete()
    .eq('id', staffId)
    .eq('tenant_id', user.tenantId!)

  if (error) return { error: 'No se pudo eliminar el empleado.' }

  revalidatePath('/dashboard/equipo')
  return { success: true }
}
