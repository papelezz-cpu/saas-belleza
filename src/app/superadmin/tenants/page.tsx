import { createClient } from '@/lib/supabase/server'
import { Plus, Building2, ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { buttonVariants } from '@/components/ui/button'

const BUSINESS_LABELS: Record<string, string> = {
  barberia: 'BarberÃ­a',
  manicure: 'Manicure / Pedicure',
  estetica: 'EstÃ©tica',
  salon:    'SalÃ³n de belleza',
  otro:     'Otro',
}

export default async function TenantsPage() {
  const supabase = await createClient()

  const [{ data: tenants }, { data: moduleCounts }] = await Promise.all([
    supabase.from('tenants').select('id, name, business_type, email, is_active, created_at').order('created_at', { ascending: false }),
    supabase.from('tenant_modules').select('tenant_id').eq('is_active', true),
  ])

  const moduleCountMap = (moduleCounts ?? []).reduce<Record<string, number>>((acc, m) => {
    acc[m.tenant_id] = (acc[m.tenant_id] ?? 0) + 1
    return acc
  }, {})

  return (
    <div className="space-y-6">
      <header style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', paddingTop: 28, paddingBottom: 4 }}>
        <div>
          <p className="t-eyebrow">Sistema</p>
          <h1 style={{ fontFamily: 'var(--font-fraunces)', fontSize: 26, fontWeight: 600, letterSpacing: '-.01em', marginTop: 4 }}>
            Negocios
          </h1>
          <p className="t-meta" style={{ marginTop: 4 }}>
            {tenants?.length ?? 0} negocio{tenants?.length !== 1 ? 's' : ''} registrado{tenants?.length !== 1 ? 's' : ''}
          </p>
        </div>
        <Link href="/superadmin/tenants/new" className="ds-btn ds-btn-primary" style={{ textDecoration: 'none', marginTop: 32 }}>
          <Plus size={14} /> Nuevo negocio
        </Link>
      </header>

      {!tenants?.length ? (
        <div className="flex flex-col items-center justify-center py-20 text-center rounded-2xl border border-dashed border-white/10">
          <div className="p-4 rounded-2xl bg-white/5 mb-4">
            <Building2 className="w-8 h-8 text-muted-foreground" />
          </div>
          <p className="font-medium">Sin negocios registrados</p>
          <p className="text-sm text-muted-foreground mt-1">Crea el primero con el botÃ³n de arriba</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-white/5 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/8 bg-white/3">
                <th className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-widest">Negocio</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-widest">Tipo</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-widest">MÃ³dulos</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-muted-foreground uppercase tracking-widest">Estado</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {tenants.map((t) => (
                <tr key={t.id} className="hover:bg-white/5 transition-colors">
                  <td className="px-5 py-3.5">
                    <p className="font-medium">{t.name}</p>
                    {t.email && <p className="text-xs text-muted-foreground">{t.email}</p>}
                  </td>
                  <td className="px-5 py-3.5 text-muted-foreground">
                    {BUSINESS_LABELS[t.business_type] ?? t.business_type}
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="font-semibold text-[var(--ds-accent)]">{moduleCountMap[t.id] ?? 0}</span>
                    <span className="text-muted-foreground"> / 5</span>
                  </td>
                  <td className="px-5 py-3.5">
                    <span className={`text-xs px-2.5 py-1 rounded-full border font-medium ${
                      t.is_active
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        : 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20'
                    }`}>
                      {t.is_active ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <Link href={`/superadmin/tenants/${t.id}`}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors inline-flex">
                      <ChevronRight className="w-4 h-4" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

