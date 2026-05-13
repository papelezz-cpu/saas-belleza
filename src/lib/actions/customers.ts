'use server'

import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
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

export interface CustomerHistoryItem {
  id:            string
  scheduled_at:  string
  status:        string
  service_name:  string | null
  staff_name:    string | null
  amount:        number | null
  payment_method: string | null
}

/** Historial completo de citas + ingresos de un cliente, para el drawer detalle. */
export async function getCustomerHistory(customerId: string) {
  const user = await requireTenantAdmin()
  const supabase = createServiceClient()

  const { data: appointments, error: apptErr } = await supabase
    .from('appointments')
    .select('id, scheduled_at, status, service_id, staff_id')
    .eq('tenant_id', user.tenantId!)
    .eq('customer_id', customerId)
    .order('scheduled_at', { ascending: false })

  if (apptErr) return { error: 'No se pudo cargar el historial.', items: [] as CustomerHistoryItem[] }
  if (!appointments?.length) return { items: [] as CustomerHistoryItem[] }

  const apptIds   = appointments.map(a => a.id)
  const serviceIds = [...new Set(appointments.map(a => a.service_id).filter(Boolean) as string[])]
  const staffIds   = [...new Set(appointments.map(a => a.staff_id).filter(Boolean)   as string[])]

  const [{ data: services }, { data: staff }, { data: income }] = await Promise.all([
    serviceIds.length
      ? supabase.from('services').select('id, name').in('id', serviceIds)
      : Promise.resolve({ data: [] }),
    staffIds.length
      ? supabase.from('staff').select('id, full_name').in('id', staffIds)
      : Promise.resolve({ data: [] }),
    supabase.from('income_records').select('appointment_id, amount, payment_method').in('appointment_id', apptIds),
  ])

  const sMap = Object.fromEntries((services ?? []).map(s => [s.id, s.name]))
  const tMap = Object.fromEntries((staff    ?? []).map(t => [t.id, t.full_name]))
  const iMap = Object.fromEntries(
    (income ?? []).map(i => [i.appointment_id, { amount: i.amount, payment_method: i.payment_method }]),
  )

  const items: CustomerHistoryItem[] = appointments.map(a => ({
    id:             a.id,
    scheduled_at:   a.scheduled_at,
    status:         a.status,
    service_name:   a.service_id ? sMap[a.service_id] ?? null : null,
    staff_name:     a.staff_id   ? tMap[a.staff_id]   ?? null : null,
    amount:         a.id && iMap[a.id] ? iMap[a.id].amount : null,
    payment_method: a.id && iMap[a.id] ? iMap[a.id].payment_method : null,
  }))

  return { items }
}
