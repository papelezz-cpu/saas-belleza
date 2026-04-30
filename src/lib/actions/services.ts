'use server'

import { createClient } from '@/lib/supabase/server'
import { requireTenantAdmin } from '@/lib/auth'
import { revalidatePath } from 'next/cache'

export async function createService(formData: FormData) {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const name             = formData.get('name') as string
  const description      = (formData.get('description') as string) || null
  const duration_minutes = parseInt(formData.get('duration_minutes') as string) || 30
  const price            = parseFloat(formData.get('price') as string)

  if (!name || isNaN(price)) return { error: 'Nombre y precio son obligatorios.' }

  const { error } = await supabase.from('services').insert({
    tenant_id: user.tenantId!,
    name,
    description,
    duration_minutes,
    price,
  })

  if (error) return { error: 'No se pudo crear el servicio.' }

  revalidatePath('/dashboard/catalogo')
  return { success: true }
}

export async function updateService(serviceId: string, formData: FormData) {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const name             = formData.get('name') as string
  const description      = (formData.get('description') as string) || null
  const duration_minutes = parseInt(formData.get('duration_minutes') as string) || 30
  const price            = parseFloat(formData.get('price') as string)

  if (!name || isNaN(price)) return { error: 'Nombre y precio son obligatorios.' }

  const { error } = await supabase
    .from('services')
    .update({ name, description, duration_minutes, price })
    .eq('id', serviceId)
    .eq('tenant_id', user.tenantId!)

  if (error) return { error: 'No se pudo actualizar el servicio.' }

  revalidatePath('/dashboard/catalogo')
  return { success: true }
}

export async function toggleServiceStatus(serviceId: string, isActive: boolean) {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const { error } = await supabase
    .from('services')
    .update({ is_active: isActive })
    .eq('id', serviceId)
    .eq('tenant_id', user.tenantId!)

  if (error) return { error: 'No se pudo cambiar el estado.' }

  revalidatePath('/dashboard/catalogo')
  return { success: true }
}

export async function deleteService(serviceId: string) {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const { error } = await supabase
    .from('services')
    .delete()
    .eq('id', serviceId)
    .eq('tenant_id', user.tenantId!)

  if (error) return { error: 'No se pudo eliminar el servicio.' }

  revalidatePath('/dashboard/catalogo')
  return { success: true }
}
