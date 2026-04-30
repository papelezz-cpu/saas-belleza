import { createClient } from '@/lib/supabase/server'
import { Building2, CheckCircle2, XCircle, Layers } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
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
    supabase
      .from('tenants')
      .select('id, name, business_type, is_active, created_at')
      .order('created_at', { ascending: false })
      .limit(5),
    supabase
      .from('tenant_modules')
      .select('module_key')
      .eq('is_active', true),
  ])

  const moduleUsage = (moduleCounts ?? []).reduce<Record<string, number>>((acc, row) => {
    acc[row.module_key] = (acc[row.module_key] ?? 0) + 1
    return acc
  }, {})

  const stats = [
    { label: 'Total negocios',    value: totalTenants ?? 0,                                    icon: Building2,    color: 'text-indigo-600'  },
    { label: 'Negocios activos',  value: activeTenants ?? 0,                                   icon: CheckCircle2, color: 'text-emerald-600' },
    { label: 'Inactivos',         value: (totalTenants ?? 0) - (activeTenants ?? 0),           icon: XCircle,      color: 'text-red-500'     },
    { label: 'Módulos asignados', value: moduleCounts?.length ?? 0,                            icon: Layers,       color: 'text-violet-600'  },
  ]

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 text-sm mt-1">Vista general del sistema</p>
      </div>

      {/* Métricas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(({ label, value, icon: Icon, color }) => (
          <Card key={label}>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">{label}</p>
                  <p className="text-3xl font-bold text-gray-900 mt-1">{value}</p>
                </div>
                <Icon className={`w-8 h-8 ${color}`} />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Negocios recientes */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base">Negocios recientes</CardTitle>
            <Link href="/superadmin/tenants" className="text-xs text-indigo-600 hover:underline">
              Ver todos →
            </Link>
          </CardHeader>
          <CardContent className="space-y-1">
            {!recentTenants?.length && (
              <p className="text-sm text-gray-400 text-center py-6">Sin negocios registrados</p>
            )}
            {recentTenants?.map((t) => (
              <Link
                key={t.id}
                href={`/superadmin/tenants/${t.id}`}
                className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 transition-colors group"
              >
                <div>
                  <p className="text-sm font-medium text-gray-900 group-hover:text-indigo-600">{t.name}</p>
                  <p className="text-xs text-gray-400 capitalize">{t.business_type}</p>
                </div>
                <Badge variant={t.is_active ? 'default' : 'secondary'} className="text-xs">
                  {t.is_active ? 'Activo' : 'Inactivo'}
                </Badge>
              </Link>
            ))}
          </CardContent>
        </Card>

        {/* Uso de módulos */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Uso de módulos</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {(totalTenants ?? 0) === 0 && (
              <p className="text-sm text-gray-400 text-center py-6">Sin datos aún</p>
            )}
            {Object.entries(MODULE_LABELS).map(([key, label]) => {
              const count = moduleUsage[key] ?? 0
              const pct = totalTenants ? Math.round((count / totalTenants) * 100) : 0
              return (
                <div key={key}>
                  <div className="flex justify-between text-sm mb-1.5">
                    <span className="text-gray-700">{label}</span>
                    <span className="text-gray-500 tabular-nums">{count} / {totalTenants ?? 0}</span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
