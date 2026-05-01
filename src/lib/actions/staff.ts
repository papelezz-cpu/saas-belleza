'use server'

import { createClient } from '@/lib/supabase/server'
import { requireTenantAdmin } from '@/lib/auth'
import { revalidatePath } from 'next/cache'

export async function createStaff(formData: FormData) {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()

  const full_name   = formData.get('full_name')  as string
  const phone       = (formData.get('phone')      as string) || null
  const email       = (formData.get('email')      as string) || null
  const speciality  = (formData.get('speciality') as string) || null

  if (!full_name) return { error: 'El nombre es obligatorio.' }

  const { data: member, error } = await supabase
    .from('staff')
    .insert({ tenant_id: user.tenantId!, full_name, phone, email, speciality })
    .select('id')
    .single()

  if (error || !member) return { error: 'No se pudo crear el empleado.' }

  // Asignar servicios seleccionados
  const serviceIds = formData.getAll('service_ids') as string[]
  if (serviceIds.length > 0) {
    await supabase.from('staff_services').insert(
      serviceIds.map((service_id) => ({ staff_id: member.id, service_id }))
    )
  }

  revalidatePath('/dashboard/equipo')
  return { success: true }
}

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

  // Reemplazar servicios
  const serviceIds = formData.getAll('service_ids') as string[]
  await supabase.from('staff_services').delete().eq('staff_id', staffId)
  if (serviceIds.length > 0) {
    await supabase.from('staff_services').insert(
      serviceIds.map((service_id) => ({ staff_id: staffId, service_id }))
    )
  }

  revalidatePath('/dashboard/equipo')
  return { success: true }
}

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
