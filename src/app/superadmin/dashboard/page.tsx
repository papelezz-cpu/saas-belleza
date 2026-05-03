import { createClient } from '@/lib/supabase/server'
import { Building2, CheckCircle2, XCircle, Layers } from 'lucide-react'
import Link from 'next/link'
import { MODULE_LABELS } from '@/lib/module-config'

export default async function SuperadminDashboardPage() {
  const supabase = await createClient()

  const [
    { count: totalTenants },
    { count: activeTenants },
    { data: recentTenants },
    { data: moduleCounts },
  ] = await Promise.all([
    supabase.from('tenants').select('*', { count: 'exact', head: true }),
    supabase.from('tenants').select('*', { count: 'exact', head: true }).eq('is_active', true),
    supabase.from('tenants').select('id,name,business_type,is_active,created_at').order('created_at', { ascending: false }).limit(5),
    supabase.from('tenant_modules').select('module_key').eq('is_active', true),
  ])

  const moduleUsage = (moduleCounts ?? []).reduce<Record<string, number>>((acc, row) => {
    acc[row.module_key] = (acc[row.module_key] ?? 0) + 1
    return acc
  }, {})

  const stats = [
    { label: 'Total negocios',   value: totalTenants ?? 0,                          icon: Building2,    iconCls: 'text-violet-600 bg-violet-50 border-violet-100' },
    { label: 'Activos',          value: activeTenants ?? 0,                         icon: CheckCircle2, iconCls: 'text-emerald-600 bg-emerald-50 border-emerald-100' },
    { label: 'Inactivos',        value: (totalTenants ?? 0) - (activeTenants ?? 0), icon: XCircle,      iconCls: 'text-red-500 bg-red-50 border-red-100' },
    { label: 'Modulos activos',  value: moduleCounts?.length ?? 0,                  icon: Layers,       iconCls: 'text-sky-500 bg-sky-50 border-sky-100' },
  ]

  const BUSINESS_LABELS: Record<string, string> = {
    barberia: 'Barberia', manicure: 'Manicure', estetica: 'Estetica', salon: 'Salon', otro: 'Otro',
  }

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">Vista general del sistema</p>
        </div>
      </div>

      {/* KPIs */}
      <div className="kpi-grid">
        {stats.map(({ label, value, icon: Icon, iconCls }) => (
          <div key={label} className="kpi-card">
            <div className="flex items-start justify-between mb-2">
              <p className="kpi-label">{label}</p>
              <div className={`w-8 h-8 rounded-lg border flex items-center justify-center ${iconCls}`}>
                <Icon className="w-4 h-4" />
              </div>
            </div>
            <p className="kpi-value">{value}</p>
          </div>
        ))}
      </div>

      {/* Grid */}
      <div className="grid lg:grid-cols-2 gap-5">
        {/* Negocios recientes */}
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <p className="text-sm font-semibold text-gray-900">Negocios recientes</p>
            <Link href="/superadmin/tenants" className="text-xs text-violet-600 hover:text-violet-700 font-medium transition-colors">
              Ver todos
            </Link>
          </div>
          {!recentTenants?.length ? (
            <div className="empty-state py-10">
              <p className="empty-title">Sin negocios registrados</p>
            </div>
          ) : (
            <div>
              {recentTenants.map(t => (
                <Link key={t.id} href={`/superadmin/tenants/${t.id}`}
                  className="flex items-center justify-between px-5 py-3.5 border-b border-gray-50 last:border-0 hover:bg-gray-50 transition-colors">
                  <div>
                    <p className="text-sm font-medium text-gray-900">{t.name}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{BUSINESS_LABELS[t.business_type] ?? t.business_type}</p>
                  </div>
                  <span className={`badge ${t.is_active ? 'badge-activo' : 'badge-inactivo'}`}>
                    {t.is_active ? 'Activo' : 'Inactivo'}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Uso de modulos */}
        <div className="card overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100">
            <p className="text-sm font-semibold text-gray-900">Uso de modulos</p>
          </div>
          <div className="px-5 py-5 space-y-4">
            {Object.entries(MODULE_LABELS).map(([key, label]) => {
              const count = moduleUsage[key] ?? 0
              const pct   = totalTenants ? Math.round((count / totalTenants) * 100) : 0
              return (
                <div key={key}>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="font-medium text-gray-700">{label}</span>
                    <span className="text-gray-400 tabular-nums">{count} / {totalTenants ?? 0}</span>
                  </div>
                  <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full bg-violet-600 rounded-full transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
