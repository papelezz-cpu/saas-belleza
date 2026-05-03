import { createClient } from '@/lib/supabase/server'
import { Plus, Building2, ChevronRight } from 'lucide-react'
import Link from 'next/link'

const BUSINESS_LABELS: Record<string, string> = {
  barberia: 'Barberia', manicure: 'Manicure / Pedicure',
  estetica: 'Estetica', salon: 'Salon de belleza', otro: 'Otro',
}

export default async function TenantsPage() {
  const supabase = await createClient()
  const [{ data: tenants }, { data: moduleCounts }] = await Promise.all([
    supabase.from('tenants').select('id,name,business_type,email,is_active,created_at').order('created_at', { ascending: false }),
    supabase.from('tenant_modules').select('tenant_id').eq('is_active', true),
  ])
  const moduleCountMap = (moduleCounts ?? []).reduce<Record<string, number>>((acc, m) => {
    acc[m.tenant_id] = (acc[m.tenant_id] ?? 0) + 1
    return acc
  }, {})

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <h1 className="page-title">Negocios</h1>
          <p className="page-subtitle">{tenants?.length ?? 0} negocio{tenants?.length !== 1 ? 's' : ''} registrado{tenants?.length !== 1 ? 's' : ''}</p>
        </div>
        <Link href="/superadmin/tenants/new" className="btn btn-primary">
          <Plus className="w-4 h-4" /> Nuevo negocio
        </Link>
      </div>

      {!tenants?.length ? (
        <div className="card">
          <div className="empty-state">
            <Building2 className="empty-icon w-10 h-10" />
            <p className="empty-title">Sin negocios registrados</p>
            <p className="empty-hint">Crea el primero con el boton de arriba</p>
          </div>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Negocio</th>
                  <th>Tipo</th>
                  <th>Modulos</th>
                  <th>Estado</th>
                  <th className="w-12" />
                </tr>
              </thead>
              <tbody>
                {tenants.map(t => (
                  <tr key={t.id}>
                    <td>
                      <p className="font-semibold text-gray-900 text-sm">{t.name}</p>
                      {t.email && <p className="text-xs text-gray-400 mt-0.5">{t.email}</p>}
                    </td>
                    <td className="text-gray-600">{BUSINESS_LABELS[t.business_type] ?? t.business_type}</td>
                    <td>
                      <span className="font-bold text-violet-600 tabular-nums">{moduleCountMap[t.id] ?? 0}</span>
                      <span className="text-gray-400"> / 5</span>
                    </td>
                    <td>
                      <span className={`badge ${t.is_active ? 'badge-activo' : 'badge-inactivo'}`}>
                        {t.is_active ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td>
                      <Link href={`/superadmin/tenants/${t.id}`} className="btn-icon">
                        <ChevronRight className="w-4 h-4" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
