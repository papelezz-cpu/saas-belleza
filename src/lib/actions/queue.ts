'use server'

import { createClient } from '@/lib/supabase/server'
import { requireTenantAdmin } from '@/lib/auth'
import { revalidatePath } from 'next/cache'
import type { QueueStatus } from '@/lib/supabase/types'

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
