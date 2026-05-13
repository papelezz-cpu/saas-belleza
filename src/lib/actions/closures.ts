'use server'

import { requireTenantAdmin } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { revalidatePath } from 'next/cache'

export interface AffectedAppointment {
  id:            string
  scheduled_at:  string
  customer_name: string | null
  customer_email:string | null
  service_name:  string | null
  staff_name:    string | null
}

function rangeUtcBounds(dateFrom: string, dateTo: string) {
  return {
    fromIso: `${dateFrom}T00:00:00.000Z`,
    toIso:   `${dateTo}T23:59:59.999Z`,
  }
}

/** Lista todos los cierres del tenant. */
export async function listClosures() {
  const user = await requireTenantAdmin()
  const supabase = createServiceClient()

  const { data, error } = await supabase
    .from('tenant_closures')
    .select('id, date_from, date_to, label, created_at')
    .eq('tenant_id', user.tenantId!)
    .order('date_from', { ascending: true })

  if (error) return { error: 'No se pudieron cargar los cierres.', data: [] }
  return { data: data ?? [] }
}

/**
 * Devuelve las citas no canceladas que caen dentro del rango [dateFrom, dateTo].
 * Lo usa el modal de confirmación antes de crear el cierre.
 */
export async function getAffectedAppointments(
  dateFrom: string,
  dateTo:   string,
): Promise<{ error?: string; data: AffectedAppointment[] }> {
  const user = await requireTenantAdmin()
  const supabase = createServiceClient()

  if (!dateFrom || !dateTo || dateTo < dateFrom) {
    return { error: 'Rango de fechas inválido.', data: [] }
  }

  const { fromIso, toIso } = rangeUtcBounds(dateFrom, dateTo)
  const nowIso = new Date().toISOString()
  const lowerBound = fromIso > nowIso ? fromIso : nowIso

  const { data, error } = await supabase
    .from('appointments')
    .select('id, scheduled_at, customer_id, service_id, staff_id')
    .eq('tenant_id', user.tenantId!)
    .not('status', 'in', '("cancelada","completada")')
    .gte('scheduled_at', lowerBound)
    .lte('scheduled_at', toIso)
    .order('scheduled_at', { ascending: true })

  if (error) {
    console.error('[closures] getAffectedAppointments failed:', error.message, error.code)
    return { error: `No se pudieron consultar las citas: ${error.message}`, data: [] }
  }
  if (!data?.length) return { data: [] }

  // Enriquecer con nombre de cliente, servicio y staff
  const customerIds = [...new Set(data.map(d => d.customer_id).filter(Boolean) as string[])]
  const serviceIds  = [...new Set(data.map(d => d.service_id).filter(Boolean) as string[])]
  const staffIds    = [...new Set(data.map(d => d.staff_id).filter(Boolean) as string[])]

  const [{ data: customers }, { data: services }, { data: staff }] = await Promise.all([
    customerIds.length
      ? supabase.from('customers').select('id, full_name, email').in('id', customerIds)
      : Promise.resolve({ data: [] }),
    serviceIds.length
      ? supabase.from('services').select('id, name').in('id', serviceIds)
      : Promise.resolve({ data: [] }),
    staffIds.length
      ? supabase.from('staff').select('id, full_name').in('id', staffIds)
      : Promise.resolve({ data: [] }),
  ])

  const cMap = Object.fromEntries((customers ?? []).map(c => [c.id, c]))
  const sMap = Object.fromEntries((services  ?? []).map(s => [s.id, s]))
  const tMap = Object.fromEntries((staff     ?? []).map(t => [t.id, t]))

  const enriched: AffectedAppointment[] = data.map(a => ({
    id:             a.id,
    scheduled_at:   a.scheduled_at,
    customer_name:  a.customer_id ? cMap[a.customer_id]?.full_name ?? null : null,
    customer_email: a.customer_id ? cMap[a.customer_id]?.email ?? null     : null,
    service_name:   a.service_id  ? sMap[a.service_id]?.name      ?? null  : null,
    staff_name:     a.staff_id    ? tMap[a.staff_id]?.full_name   ?? null  : null,
  }))

  return { data: enriched }
}

/**
 * Crea el cierre y cancela TODAS las citas afectadas en un solo flujo.
 * Se asume que el cliente ya mostró el modal de confirmación.
 */
export async function createClosure(formData: FormData) {
  const user = await requireTenantAdmin()
  const supabase = createServiceClient()

  const dateFrom = (formData.get('date_from') as string)?.trim()
  const dateTo   = (formData.get('date_to')   as string)?.trim() || dateFrom
  const label    = ((formData.get('label')    as string) || '').trim() || null

  if (!dateFrom || !dateTo || dateTo < dateFrom) {
    return { error: 'Rango de fechas inválido.' }
  }

  // Insertar cierre
  const { error: insErr } = await supabase
    .from('tenant_closures')
    .insert({
      tenant_id: user.tenantId!,
      date_from: dateFrom,
      date_to:   dateTo,
      label,
    })

  if (insErr) {
    console.error('[closures] insert failed:', insErr.message, insErr.code)
    return { error: `No se pudo registrar el cierre: ${insErr.message}` }
  }

  // Cancelar solo citas futuras del rango. Las pasadas se dejan tal cual:
  // no tiene sentido cancelar algo que ya ocurrió (o que el tenant nunca marcó).
  const { fromIso, toIso } = rangeUtcBounds(dateFrom, dateTo)
  const nowIso = new Date().toISOString()
  const lowerBound = fromIso > nowIso ? fromIso : nowIso

  const { error: cancelErr, count } = await supabase
    .from('appointments')
    .update({ status: 'cancelada' }, { count: 'exact' })
    .eq('tenant_id', user.tenantId!)
    .not('status', 'in', '("cancelada","completada")')
    .gte('scheduled_at', lowerBound)
    .lte('scheduled_at', toIso)

  if (cancelErr) {
    console.error('[closures] cancel failed:', cancelErr.message, cancelErr.code)
    return { error: `Cierre creado pero algunas citas no se cancelaron: ${cancelErr.message}` }
  }

  revalidatePath('/dashboard/configuracion')
  revalidatePath('/dashboard/agenda')
  revalidatePath('/dashboard/solicitudes')

  return { success: true, cancelled: count ?? 0 }
}

/** Elimina un cierre. No restaura citas previamente canceladas. */
export async function deleteClosure(closureId: string) {
  const user = await requireTenantAdmin()
  const supabase = createServiceClient()

  const { error } = await supabase
    .from('tenant_closures')
    .delete()
    .eq('id', closureId)
    .eq('tenant_id', user.tenantId!)

  if (error) return { error: 'No se pudo eliminar el cierre.' }

  revalidatePath('/dashboard/configuracion')
  return { success: true }
}
