import { createClient } from '@/lib/supabase/server'
import { Building2, CheckCircle2, XCircle, Layers } from 'lucide-react'
import Link from 'next/link'
import { MODULE_LABELS } from '@/lib/module-config'

const BUSINESS_LABELS: Record<string, string> = {
  barberia: 'Barberia', manicure: 'Manicure', estetica: 'Estetica', salon: 'Salon', otro: 'Otro',
}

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
    supabase.from('tenants').select('id,name,business_type,is_active,created_at').order('created_at', { ascending: false }).limit(6),
    supabase.from('tenant_modules').select('module_key').eq('is_active', true),
  ])

  const moduleUsage = (moduleCounts ?? []).reduce<Record<string, number>>((acc, row) => {
    acc[row.module_key] = (acc[row.module_key] ?? 0) + 1
    return acc
  }, {})

  const kpis = [
    { label: 'Total negocios',  value: totalTenants ?? 0,                          icon: Building2,    colorVar: 'var(--accent)', bgVar: 'var(--accent-subtle-2)' },
    { label: 'Activos',         value: activeTenants ?? 0,                         icon: CheckCircle2, colorVar: 'var(--ok)',     bgVar: 'var(--ok-bg)' },
    { label: 'Inactivos',       value: (totalTenants ?? 0) - (activeTenants ?? 0), icon: XCircle,      colorVar: 'var(--bad)',    bgVar: 'var(--bad-bg)' },
    { label: 'Modulos activos', value: moduleCounts?.length ?? 0,                  icon: Layers,       colorVar: 'var(--info)',   bgVar: 'var(--info-bg)' },
  ]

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
        {kpis.map(({ label, value, icon: Icon, colorVar, bgVar }) => (
          <div key={label} className="kpi-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <p className="kpi-label">{label}</p>
              <div style={{ width: 30, height: 30, borderRadius: 8, background: bgVar, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon style={{ width: 14, height: 14, color: colorVar }} />
              </div>
            </div>
            <p className="kpi-value">{value}</p>
          </div>
        ))}
      </div>

      {/* Grid */}
      <div className="sa-grid">
        {/* Negocios recientes */}
        <div className="surface" style={{ overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)' }}>
            <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'var(--font-playfair), Georgia, serif' }}>
              Negocios recientes
            </p>
            <Link href="/superadmin/tenants" style={{ fontSize: 12, color: 'var(--accent)', textDecoration: 'none', fontWeight: 500 }}>
              Ver todos
            </Link>
          </div>
          {!recentTenants?.length ? (
            <div className="empty-state" style={{ padding: '32px 20px' }}>
              <p className="empty-hint">Sin negocios registrados</p>
            </div>
          ) : (
            <div>
              {recentTenants.map((t, i) => (
                <Link key={t.id} href={`/superadmin/tenants/${t.id}`}
                  className="hover-surface"
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px', borderBottom: i === (recentTenants?.length ?? 0) - 1 ? 'none' : '1px solid var(--border-subtle)', textDecoration: 'none', transition: 'background .12s' }}>
                  <div>
                    <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>{t.name}</p>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{BUSINESS_LABELS[t.business_type] ?? t.business_type}</p>
                  </div>
                  <span className={`badge ${t.is_active ? 'badge-active' : 'badge-cancelled'}`}>
                    {t.is_active ? 'Activo' : 'Inactivo'}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Uso de modulos */}
        <div className="surface" style={{ overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)' }}>
            <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'var(--font-playfair), Georgia, serif' }}>
              Uso de modulos
            </p>
          </div>
          <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {Object.entries(MODULE_LABELS).map(([key, label]) => {
              const count = moduleUsage[key] ?? 0
              const pct   = totalTenants ? Math.round((count / totalTenants) * 100) : 0
              return (
                <div key={key}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>{label}</span>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-jetbrains), monospace' }}>
                      {count} / {totalTenants ?? 0}
                    </span>
                  </div>
                  <div style={{ height: 4, background: 'var(--border-default)', borderRadius: 999, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${pct}%`, background: 'var(--accent)', borderRadius: 999, transition: 'width .4s ease' }} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <style>{`
        .sa-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
        @media (max-width: 768px) { .sa-grid { grid-template-columns: 1fr; } }
      `}</style>
    </div>
  )
}
