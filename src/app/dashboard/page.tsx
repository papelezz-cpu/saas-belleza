import { requireTenantAdmin } from '@/lib/auth'
import { getActiveModules } from '@/lib/modules'
import { MODULE_LABELS, MODULE_ROUTES } from '@/lib/module-config'
import { createClient } from '@/lib/supabase/server'
import { BookOpen, CalendarDays, Users, DollarSign, MessageCircle, ArrowRight, TrendingUp } from 'lucide-react'
import Link from 'next/link'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import type { ModuleKey } from '@/lib/supabase/types'

const MODULE_ICONS: Record<ModuleKey, React.ElementType> = {
  catalogo: BookOpen,
  agenda:   CalendarDays,
  turnos:   Users,
  ingresos: DollarSign,
  whatsapp: MessageCircle,
}

const MODULE_DESCRIPTIONS: Record<ModuleKey, string> = {
  catalogo: 'Gestiona tus servicios y precios',
  agenda:   'Citas del día y próximas',
  turnos:   'Cola de espera en tiempo real',
  ingresos: 'Resumen de cobros del día',
  whatsapp: 'Historial de recordatorios enviados',
}

const MODULE_COLORS: Record<ModuleKey, string> = {
  catalogo: 'text-sky-400 bg-sky-500/10 border-sky-500/20',
  agenda:   'text-violet-400 bg-violet-500/10 border-violet-500/20',
  turnos:   'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  ingresos: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
  whatsapp: 'text-green-400 bg-green-500/10 border-green-500/20',
}

export default async function DashboardPage() {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const [activeModules, { data: todayAppointments }, { data: todayIncome }] = await Promise.all([
    getActiveModules(user.tenantId!),
    supabase
      .from('appointments')
      .select('id, status')
      .eq('tenant_id', user.tenantId!)
      .gte('scheduled_at', new Date().toISOString().slice(0, 10))
      .lt('scheduled_at', new Date(Date.now() + 86400000).toISOString().slice(0, 10)),
    supabase
      .from('income_records')
      .select('amount')
      .eq('tenant_id', user.tenantId!)
      .gte('recorded_at', new Date().toISOString().slice(0, 10)),
  ])

  const totalHoy  = (todayIncome ?? []).reduce((sum, r) => sum + Number(r.amount), 0)
  const citasHoy  = todayAppointments?.length ?? 0
  const pendientes = todayAppointments?.filter((a) => a.status === 'pendiente').length ?? 0
  const today     = format(new Date(), "EEEE d 'de' MMMM", { locale: es })

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <p className="text-sm text-muted-foreground capitalize">{today}</p>
        <h1 className="text-3xl font-bold tracking-tight mt-0.5">
          Buen día, {user.fullName?.split(' ')[0] ?? 'bienvenido'} 👋
        </h1>
      </div>

      {/* KPIs */}
      {(activeModules.includes('agenda') || activeModules.includes('ingresos')) && (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {activeModules.includes('agenda') && (
            <>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">Citas hoy</p>
                <p className="text-4xl font-bold">{citasHoy}</p>
                {pendientes > 0 && (
                  <p className="text-xs text-amber-400 mt-2 flex items-center gap-1">
                    <TrendingUp className="w-3 h-3" /> {pendientes} pendiente{pendientes !== 1 ? 's' : ''}
                  </p>
                )}
              </div>
            </>
          )}
          {activeModules.includes('ingresos') && (
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">Ingresos hoy</p>
              <p className="text-4xl font-bold tabular-nums">
                ${totalHoy.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
              </p>
              <p className="text-xs text-emerald-400 mt-2">MXN</p>
            </div>
          )}
        </div>
      )}

      {/* Módulos activos */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest">
            Módulos activos
          </h2>
          <span className="text-xs text-muted-foreground">{activeModules.length} / 5</span>
        </div>

        {activeModules.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center rounded-2xl border border-dashed border-white/10">
            <div className="p-4 rounded-2xl bg-white/5 mb-4">
              <BookOpen className="w-8 h-8 text-muted-foreground" />
            </div>
            <p className="font-medium">Sin módulos activos</p>
            <p className="text-sm text-muted-foreground mt-1">Contacta al administrador para habilitarlos</p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeModules.map((key, i) => {
              const Icon    = MODULE_ICONS[key]
              const colors  = MODULE_COLORS[key]
              return (
                <Link
                  key={key}
                  href={MODULE_ROUTES[key]}
                  style={{ animationDelay: `${i * 60}ms` }}
                  className="group animate-fade-in flex items-center justify-between p-4 rounded-2xl border border-white/10 bg-white/5 hover:bg-white/8 hover:border-violet-500/30 transition-all duration-200"
                >
                  <div className="flex items-center gap-3.5">
                    <div className={`flex items-center justify-center w-10 h-10 rounded-xl border ${colors}`}>
                      <Icon className="w-4.5 h-4.5" />
                    </div>
                    <div>
                      <p className="font-medium text-sm">{MODULE_LABELS[key]}</p>
                      <p className="text-xs text-muted-foreground">{MODULE_DESCRIPTIONS[key]}</p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-violet-400 group-hover:translate-x-0.5 transition-all duration-200" />
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
