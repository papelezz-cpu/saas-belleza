'use server'

import { createClient } from '@/lib/supabase/server'
import { requireTenantAdmin } from '@/lib/auth'
import { revalidatePath } from 'next/cache'

export async function createCustomer(formData: FormData) {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const full_name = formData.get('full_name') as string
  const phone     = (formData.get('phone') as string) || null
  const email     = (formData.get('email') as string) || null
  const notes     = (formData.get('notes') as string) || null

  if (!full_name) return { error: 'El nombre es obligatorio.' }

  const { error } = await supabase.from('customers').insert({
    tenant_id: user.tenantId!,
    full_name,
    phone,
    email,
    notes,
  })

  if (error) return { error: 'No se pudo crear el cliente.' }

  revalidatePath('/dashboard/clientes')
  return { success: true }
}

export async function updateCustomer(customerId: string, formData: FormData) {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const full_name = formData.get('full_name') as string
  const phone     = (formData.get('phone') as string) || null
  const email     = (formData.get('email') as string) || null
  const notes     = (formData.get('notes') as string) || null

  if (!full_name) return { error: 'El nombre es obligatorio.' }

  const { error } = await supabase
    .from('customers')
    .update({ full_name, phone, email, notes })
    .eq('id', customerId)
    .eq('tenant_id', user.tenantId!)

  if (error) return { error: 'No se pudo actualizar el cliente.' }

  revalidatePath('/dashboard/clientes')
  return { success: true }
}

export async function deleteCustomer(customerId: string) {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const { error } = await supabase
    .from('customers')
    .delete()
    .eq('id', customerId)
    .eq('tenant_id', user.tenantId!)

  if (error) return { error: 'No se pudo eliminar el cliente.' }

  revalidatePath('/dashboard/clientes')
  return { success: true }
}
