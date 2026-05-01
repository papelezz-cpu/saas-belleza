import { requireTenantAdmin } from '@/lib/auth'
import { getActiveModules } from '@/lib/modules'
import { MODULE_LABELS, MODULE_ROUTES } from '@/lib/module-config'
import { createClient } from '@/lib/supabase/server'
import { BookOpen, CalendarDays, Users, DollarSign, MessageCircle, ArrowRight, TrendingUp, Scissors, User } from 'lucide-react'
import Link from 'next/link'
import { format, parseISO, addMinutes, startOfMonth, endOfMonth, startOfWeek, addDays, isSameDay, isToday, isSameMonth } from 'date-fns'
import { es } from 'date-fns/locale'
import type { ModuleKey } from '@/lib/supabase/types'
import { MiniCalendar } from '@/components/tenant/MiniCalendar'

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

const STATUS_COLORS: Record<string, string> = {
  pendiente:  'bg-amber-400',
  confirmada: 'bg-violet-400',
  completada: 'bg-emerald-400',
  cancelada:  'bg-zinc-500',
}

export default async function DashboardPage() {
  const user      = await requireTenantAdmin()
  const supabase  = await createClient()
  const now       = new Date()
  const todayStr  = now.toISOString().slice(0, 10)
  const monthStart = startOfMonth(now)
  const monthEnd   = endOfMonth(now)

  const [activeModules, { data: monthAppointments }, { data: todayIncome }, { data: customers }, { data: services }] = await Promise.all([
    getActiveModules(user.tenantId!),
    supabase
      .from('appointments')
      .select('id, scheduled_at, status, customer_id, service_id')
      .eq('tenant_id', user.tenantId!)
      .gte('scheduled_at', monthStart.toISOString())
      .lte('scheduled_at', monthEnd.toISOString())
      .order('scheduled_at', { ascending: true }),
    supabase
      .from('income_records')
      .select('amount')
      .eq('tenant_id', user.tenantId!)
      .gte('recorded_at', todayStr),
    supabase
      .from('customers')
      .select('id, full_name')
      .eq('tenant_id', user.tenantId!),
    supabase
      .from('services')
      .select('id, name, duration_minutes')
      .eq('tenant_id', user.tenantId!),
  ])

  const todayAppointments = (monthAppointments ?? []).filter((a) =>
    isSameDay(parseISO(a.scheduled_at), now)
  )

  const totalHoy   = (todayIncome ?? []).reduce((sum, r) => sum + Number(r.amount), 0)
  const citasHoy   = todayAppointments.length
  const pendientes = todayAppointments.filter((a) => a.status === 'pendiente').length
  const today      = format(now, "EEEE d 'de' MMMM", { locale: es })
  const agendaActiva = activeModules.includes('agenda')

  // Datos para el calendario: qué días tienen citas
  const apptsByDate: Record<string, { status: string }[]> = {}
  for (const a of monthAppointments ?? []) {
    const key = parseISO(a.scheduled_at).toISOString().slice(0, 10)
    if (!apptsByDate[key]) apptsByDate[key] = []
    apptsByDate[key].push({ status: a.status })
  }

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
      {(agendaActiva || activeModules.includes('ingresos')) && (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {agendaActiva && (
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">Citas hoy</p>
              <p className="text-4xl font-bold">{citasHoy}</p>
              {pendientes > 0 && (
                <p className="text-xs text-amber-400 mt-2 flex items-center gap-1">
                  <TrendingUp className="w-3 h-3" /> {pendientes} pendiente{pendientes !== 1 ? 's' : ''}
                </p>
              )}
            </div>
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

      {/* Calendario del mes + citas de hoy */}
      {agendaActiva && (
        <div className="grid lg:grid-cols-[1fr_320px] gap-6">

          {/* Calendario mensual interactivo */}
          <MiniCalendar
            monthLabel={format(now, 'MMMM yyyy', { locale: es })}
            apptsByDate={apptsByDate}
            statusColors={STATUS_COLORS}
          />

          {/* Citas de hoy */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest">
                Hoy
              </h2>
              <Link href="/dashboard/agenda" className="text-xs text-violet-400 hover:text-violet-300 transition-colors">
                Ver agenda →
              </Link>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 overflow-hidden">
              {todayAppointments.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <CalendarDays className="w-8 h-8 text-muted-foreground mb-3 opacity-40" />
                  <p className="text-sm text-muted-foreground">Sin citas para hoy</p>
                  <Link href="/dashboard/agenda"
                    className="text-xs text-violet-400 hover:text-violet-300 mt-2 transition-colors">
                    + Agregar cita
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-white/5">
                  {todayAppointments.map((appt) => {
                    const customer = customers?.find((c) => c.id === appt.customer_id)
                    const service  = services?.find((s)  => s.id === appt.service_id)
                    const start    = parseISO(appt.scheduled_at)
                    const end      = service ? addMinutes(start, service.duration_minutes) : null
                    const dot      = STATUS_COLORS[appt.status] ?? 'bg-zinc-500'
                    return (
                      <Link key={appt.id} href="/dashboard/agenda"
                        className="flex items-center gap-3 px-5 py-3.5 hover:bg-white/5 transition-colors group">
                        <div className={`w-2 h-2 rounded-full shrink-0 ${dot}`} />
                        <div className="w-16 shrink-0">
                          <p className="text-sm font-bold tabular-nums">{format(start, 'HH:mm')}</p>
                          {end && <p className="text-xs text-muted-foreground">{format(end, 'HH:mm')}</p>}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm truncate">{customer?.full_name ?? 'Sin nombre'}</p>
                          {service && <p className="text-xs text-muted-foreground truncate">{service.name}</p>}
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-violet-400 transition-colors shrink-0" />
                      </Link>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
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
              const Icon   = MODULE_ICONS[key]
              const colors = MODULE_COLORS[key]
              return (
                <Link key={key} href={MODULE_ROUTES[key]}
                  style={{ animationDelay: `${i * 60}ms` }}
                  className="group animate-fade-in flex items-center justify-between p-4 rounded-2xl border border-white/10 bg-white/5 hover:bg-white/8 hover:border-violet-500/30 transition-all duration-200">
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
