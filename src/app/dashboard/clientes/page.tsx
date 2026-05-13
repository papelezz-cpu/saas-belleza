import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { CustomersList, type EnrichedCustomer, type Segment } from '@/components/tenant/CustomersList'

const DAY = 24 * 60 * 60 * 1000

function computeSegment(visits: number, lastVisitIso: string | null, createdAtIso: string): Segment {
  const now = Date.now()
  const lastMs = lastVisitIso ? new Date(lastVisitIso).getTime() : null
  const createdMs = new Date(createdAtIso).getTime()

  // Inactivo: tuvo al menos una visita pero hace más de 90 días
  if (lastMs && (now - lastMs) > 90 * DAY) return 'inactivo'

  // Nuevo: 1 o menos visitas Y fue creado hace menos de 30 días
  if (visits <= 1 && (now - createdMs) < 30 * DAY) return 'nuevo'

  if (visits >= 5) return 'frecuente'
  return 'regular'
}

export default async function ClientesPage() {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const [{ data: customers }, { data: appointments }, { data: income }, { data: services }] = await Promise.all([
    supabase.from('customers').select('*').eq('tenant_id', user.tenantId!).order('full_name'),
    supabase.from('appointments')
      .select('id, customer_id, scheduled_at, status, service_id')
      .eq('tenant_id', user.tenantId!)
      .neq('status', 'cancelada'),
    supabase.from('income_records')
      .select('customer_id, amount')
      .eq('tenant_id', user.tenantId!),
    supabase.from('services').select('id, name').eq('tenant_id', user.tenantId!),
  ])

  const serviceMap = Object.fromEntries((services ?? []).map(s => [s.id, s.name]))

  // Agregar por customer_id
  const byCustomer = new Map<string, {
    visits: number
    last: string | null
    spent: number
    serviceCounts: Record<string, number>
  }>()

  for (const a of appointments ?? []) {
    if (!a.customer_id) continue
    const e = byCustomer.get(a.customer_id) ?? { visits: 0, last: null, spent: 0, serviceCounts: {} }
    e.visits += 1
    if (!e.last || a.scheduled_at > e.last) e.last = a.scheduled_at
    if (a.service_id) {
      e.serviceCounts[a.service_id] = (e.serviceCounts[a.service_id] ?? 0) + 1
    }
    byCustomer.set(a.customer_id, e)
  }
  for (const i of income ?? []) {
    if (!i.customer_id) continue
    const e = byCustomer.get(i.customer_id) ?? { visits: 0, last: null, spent: 0, serviceCounts: {} }
    e.spent += Number(i.amount) || 0
    byCustomer.set(i.customer_id, e)
  }

  const enriched: EnrichedCustomer[] = (customers ?? []).map(c => {
    const agg = byCustomer.get(c.id)
    const visits = agg?.visits ?? 0
    const last = agg?.last ?? null
    const spent = agg?.spent ?? 0
    let favoriteServiceId: string | null = null
    let max = 0
    for (const [svcId, count] of Object.entries(agg?.serviceCounts ?? {})) {
      if (count > max) { max = count; favoriteServiceId = svcId }
    }

    return {
      id:          c.id,
      full_name:   c.full_name,
      phone:       c.phone,
      email:       c.email,
      notes:       c.notes,
      created_at:  c.created_at,
      visits,
      last_visit:  last,
      total_spent: spent,
      favorite_service: favoriteServiceId ? serviceMap[favoriteServiceId] ?? null : null,
      segment:     computeSegment(visits, last, c.created_at),
    }
  })

  return (
    <div className="page-content">
      <CustomersList customers={enriched} />
    </div>
  )
}
