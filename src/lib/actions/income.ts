'use server'

import { createClient } from '@/lib/supabase/server'
import { requireTenantAdmin } from '@/lib/auth'
import { revalidatePath } from 'next/cache'
import type { PaymentMethod } from '@/lib/supabase/types'

export async function createIncomeRecord(formData: FormData) {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const amount         = parseFloat(formData.get('amount') as string)
  const payment_method = ((formData.get('payment_method') as string) || 'efectivo') as PaymentMethod
  const service_id     = (formData.get('service_id') as string) || null
  const customer_id    = (formData.get('customer_id') as string) || null
  const notes          = (formData.get('notes') as string) || null

  if (isNaN(amount) || amount <= 0) return { error: 'El monto debe ser mayor a 0.' }

  const { error } = await supabase.from('income_records').insert({
    tenant_id: user.tenantId!,
    amount,
    payment_method,
    service_id,
    customer_id,
    notes,
  })

  if (error) return { error: 'No se pudo registrar el ingreso.' }

  revalidatePath('/dashboard/ingresos')
  return { success: true }
}

export async function deleteIncomeRecord(recordId: string) {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const { error } = await supabase
    .from('income_records')
    .delete()
    .eq('id', recordId)
    .eq('tenant_id', user.tenantId!)

  if (error) return { error: 'No se pudo eliminar el registro.' }

  revalidatePath('/dashboard/ingresos')
  return { success: true }
}
