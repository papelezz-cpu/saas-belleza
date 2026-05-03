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
    { label: 'Total negocios',    value: totalTenants ?? 0,                           icon: Building2,    color: 'text-violet-400', bg: 'bg-violet-500/10' },
    { label: 'Negocios activos',  value: activeTenants ?? 0,                          icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-500/10' },
    { label: 'Inactivos',         value: (totalTenants ?? 0) - (activeTenants ?? 0),  icon: XCircle,      color: 'text-red-400',     bg: 'bg-red-500/10' },
    { label: 'Módulos asignados', value: moduleCounts?.length ?? 0,                   icon: Layers,       color: 'text-sky-400',     bg: 'bg-sky-500/10' },
  ]

  const BUSINESS_LABELS: Record<string, string> = {
    barberia: 'Barbería', manicure: 'Manicure', estetica: 'Estética', salon: 'Salón', otro: 'Otro',
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">Vista general del sistema</p>
        </div>
      </div>

      {/* KPIs */}
      <div className="kpi-grid">
        {stats.map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className="kpi-card">
            <div className="flex items-start justify-between mb-3">
              <p className="kpi-label">{label}</p>
              <div className={`w-7 h-7 rounded-lg ${bg} flex items-center justify-center`}>
                <Icon className={`w-3.5 h-3.5 ${color}`} />
              </div>
            </div>
            <p className="kpi-value">{value}</p>
          </div>
        ))}
      </div>

      {/* Grid */}
      <div className="grid lg:grid-cols-2 gap-5">
        {/* Negocios recientes */}
        <div className="ui-card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#27272a]">
            <p className="text-sm font-semibold text-white">Negocios recientes</p>
            <Link href="/superadmin/tenants" className="text-xs text-violet-400 hover:text-violet-300 transition-colors">Ver todos →</Link>
          </div>
          {!recentTenants?.length ? (
            <div className="empty-state py-10">
              <p className="empty-title">Sin negocios registrados</p>
            </div>
          ) : (
            <div>
              {recentTenants.map((t, i) => (
                <Link key={t.id} href={`/superadmin/tenants/${t.id}`}
                  className="flex items-center justify-between px-5 py-3.5 border-b border-[#27272a] last:border-0 hover:bg-[#18181b]/50 transition-colors">
                  <div>
                    <p className="text-sm font-medium text-white">{t.name}</p>
                    <p className="text-xs text-[#71717a] mt-0.5">{BUSINESS_LABELS[t.business_type] ?? t.business_type}</p>
                  </div>
                  <span className={`badge ${t.is_active ? 'badge-active' : 'badge-inactive'}`}>
                    {t.is_active ? 'Activo' : 'Inactivo'}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Uso de módulos */}
        <div className="ui-card overflow-hidden">
          <div className="px-5 py-4 border-b border-[#27272a]">
            <p className="text-sm font-semibold text-white">Uso de módulos</p>
          </div>
          <div className="px-5 py-4 space-y-4">
            {Object.entries(MODULE_LABELS).map(([key, label]) => {
              const count = moduleUsage[key] ?? 0
              const pct   = totalTenants ? Math.round((count / totalTenants) * 100) : 0
              return (
                <div key={key}>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-[#d4d4d8]">{label}</span>
                    <span className="text-[#71717a] tabular-nums">{count} / {totalTenants ?? 0}</span>
                  </div>
                  <div className="h-1.5 bg-[#27272a] rounded-full overflow-hidden">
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
