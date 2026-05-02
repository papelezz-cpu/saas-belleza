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
    supabase.from('tenants').select('id, name, business_type, is_active, created_at').order('created_at', { ascending: false }).limit(5),
    supabase.from('tenant_modules').select('module_key').eq('is_active', true),
  ])

  const moduleUsage = (moduleCounts ?? []).reduce<Record<string, number>>((acc, row) => {
    acc[row.module_key] = (acc[row.module_key] ?? 0) + 1
    return acc
  }, {})

  const stats = [
    { label: 'Total negocios',    value: totalTenants ?? 0,                          icon: Building2,    color: 'text-[var(--ds-accent)]',  bg: 'bg-[var(--ds-accent)]/10 border-violet-500/20'  },
    { label: 'Negocios activos',  value: activeTenants ?? 0,                         icon: CheckCircle2, color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/20' },
    { label: 'Inactivos',         value: (totalTenants ?? 0) - (activeTenants ?? 0), icon: XCircle,      color: 'text-red-400',     bg: 'bg-red-500/10 border-red-500/20'     },
    { label: 'MÃ³dulos asignados', value: moduleCounts?.length ?? 0,                  icon: Layers,       color: 'text-sky-400',     bg: 'bg-sky-500/10 border-sky-500/20'     },
  ]

  return (
    <div className="space-y-8">
      <header style={{ paddingTop: 28, paddingBottom: 4 }}>
        <p className="t-eyebrow">Sistema</p>
        <h1 style={{ fontFamily: 'var(--font-fraunces)', fontSize: 26, fontWeight: 600, letterSpacing: '-.01em', marginTop: 4 }}>
          Dashboard
        </h1>
      </header>

      {/* MÃ©tricas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(({ label, value, icon: Icon, color, bg }) => (
          <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">{label}</p>
                <p className="text-3xl font-bold tabular-nums">{value}</p>
              </div>
              <div className={`flex items-center justify-center w-9 h-9 rounded-xl border shrink-0 ${bg}`}>
                <Icon className={`w-4.5 h-4.5 ${color}`} />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Negocios recientes */}
        <div className="rounded-2xl border border-white/10 bg-white/5 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-white/8">
            <p className="font-semibold text-sm">Negocios recientes</p>
            <Link href="/superadmin/tenants" className="text-xs text-[var(--ds-accent)] hover:text-violet-300 transition-colors">
              Ver todos â†’
            </Link>
          </div>
          <div className="divide-y divide-white/5">
            {!recentTenants?.length && (
              <p className="text-sm text-muted-foreground text-center py-8">Sin negocios registrados</p>
            )}
            {recentTenants?.map((t) => (
              <Link key={t.id} href={`/superadmin/tenants/${t.id}`}
                className="flex items-center justify-between px-5 py-3.5 hover:bg-white/5 transition-colors group">
                <div>
                  <p className="text-sm font-medium group-hover:text-violet-300 transition-colors">{t.name}</p>
                  <p className="text-xs text-muted-foreground capitalize">{t.business_type}</p>
                </div>
                <span className={`text-xs px-2.5 py-1 rounded-full border font-medium ${
                  t.is_active
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20'
                }`}>
                  {t.is_active ? 'Activo' : 'Inactivo'}
                </span>
              </Link>
            ))}
          </div>
        </div>

        {/* Uso de mÃ³dulos */}
        <div className="rounded-2xl border border-white/10 bg-white/5 overflow-hidden">
          <div className="px-5 py-4 border-b border-white/8">
            <p className="font-semibold text-sm">Uso de mÃ³dulos</p>
          </div>
          <div className="px-5 py-4 space-y-4">
            {(totalTenants ?? 0) === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">Sin datos aÃºn</p>
            )}
            {Object.entries(MODULE_LABELS).map(([key, label]) => {
              const count = moduleUsage[key] ?? 0
              const pct   = totalTenants ? Math.round((count / totalTenants) * 100) : 0
              return (
                <div key={key}>
                  <div className="flex justify-between text-sm mb-1.5">
                    <span className="text-foreground">{label}</span>
                    <span className="text-muted-foreground tabular-nums">{count} / {totalTenants ?? 0}</span>
                  </div>
                  <div className="h-1.5 bg-white/8 rounded-full overflow-hidden">
                    <div className="h-full bg-[var(--ds-accent)] rounded-full transition-all" style={{ width: `${pct}%` }} />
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

