import { requireTenantAdmin } from '@/lib/auth'
import { getActiveModules } from '@/lib/modules'
import { createClient } from '@/lib/supabase/server'
import { Calendar, Wallet, Clock, TrendingUp, Plus, ArrowRight, Globe } from 'lucide-react'
import Link from 'next/link'
import { format, parseISO, addMinutes, startOfMonth, endOfMonth, isSameDay } from 'date-fns'
import { es } from 'date-fns/locale'
import { MiniCalendar } from '@/components/tenant/MiniCalendar'

const STATUS_STYLES: Record<string, { label: string; badgeCls: string; dot: string }> = {
  pendiente:  { label: 'Pendiente',  badgeCls: 'badge-pendiente',  dot: 'bg-amber-400' },
  confirmada: { label: 'Confirmada', badgeCls: 'badge-confirmada', dot: 'bg-violet-500' },
  completada: { label: 'Completada', badgeCls: 'badge-completada', dot: 'bg-emerald-500' },
  cancelada:  { label: 'Cancelada',  badgeCls: 'badge-cancelada',  dot: 'bg-gray-300' },
}

export default async function DashboardPage() {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()
  const now      = new Date()
  const todayStr = now.toISOString().slice(0, 10)

  const [activeModules, { data: monthAppts }, { data: todayIncome }, { data: customers }, { data: services }, { data: staff }] = await Promise.all([
    getActiveModules(user.tenantId!),
    supabase.from('appointments')
      .select('id,scheduled_at,status,customer_id,service_id,staff_id,source')
      .eq('tenant_id', user.tenantId!)
      .gte('scheduled_at', startOfMonth(now).toISOString())
      .lte('scheduled_at', endOfMonth(now).toISOString())
      .order('scheduled_at'),
    supabase.from('income_records').select('amount').eq('tenant_id', user.tenantId!).gte('recorded_at', todayStr),
    supabase.from('customers').select('id,full_name').eq('tenant_id', user.tenantId!),
    supabase.from('services').select('id,name,duration_minutes,price').eq('tenant_id', user.tenantId!),
    supabase.from('staff').select('id,full_name').eq('tenant_id', user.tenantId!),
  ])

  const todayAppts   = (monthAppts ?? []).filter(a => isSameDay(parseISO(a.scheduled_at), now))
  const pendingWeb   = (monthAppts ?? []).filter(a => a.status === 'pendiente').length
  const ingresosHoy  = (todayIncome ?? []).reduce((s, r) => s + Number(r.amount), 0)
  const agendaActiva = activeModules.includes('agenda')

  const apptsByDate: Record<string, { status: string }[]> = {}
  for (const a of monthAppts ?? []) {
    const key = a.scheduled_at.slice(0, 10)
    if (!apptsByDate[key]) apptsByDate[key] = []
    apptsByDate[key].push({ status: a.status })
  }

  const h = now.getHours()
  const greeting = h < 12 ? 'Buenos dias' : h < 19 ? 'Buenas tardes' : 'Buenas noches'
  const firstName = user.fullName?.split(' ')[0] ?? 'usuario'

  return (
    <div className="page-content">

      {/* Header */}
      <div className="page-header">
        <div>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-1 capitalize">
            {format(now, "EEEE, d 'de' MMMM", { locale: es })}
          </p>
          <h1 className="text-2xl font-bold text-gray-900">{greeting}, {firstName}.</h1>
        </div>
        {agendaActiva && (
          <div className="flex items-center gap-2 flex-wrap">
            {pendingWeb > 0 && (
              <Link href="/dashboard/agenda" className="btn btn-secondary btn-sm">
                <Globe className="w-3.5 h-3.5 text-amber-500" />
                <span className="text-amber-700">{pendingWeb} pendiente{pendingWeb !== 1 ? 's' : ''}</span>
              </Link>
            )}
            <Link href="/dashboard/agenda" className="btn btn-primary btn-sm">
              <Plus className="w-3.5 h-3.5" /> Nueva cita
            </Link>
          </div>
        )}
      </div>

      {/* KPIs */}
      {agendaActiva && (
        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="flex items-start justify-between mb-2">
              <p className="kpi-label">Citas hoy</p>
              <div className="w-8 h-8 rounded-lg bg-violet-50 border border-violet-100 flex items-center justify-center">
                <Calendar className="w-4 h-4 text-violet-600" />
              </div>
            </div>
            <p className="kpi-value">{todayAppts.length}</p>
            <p className="kpi-hint">{todayAppts.filter(a => a.status === 'completada').length} completadas</p>
          </div>

          <div className="kpi-card">
            <div className="flex items-start justify-between mb-2">
              <p className="kpi-label">Por confirmar</p>
              <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center">
                <Clock className="w-4 h-4 text-amber-500" />
              </div>
            </div>
            <p className="kpi-value">{pendingWeb}</p>
            <p className="kpi-hint">Solicitudes web</p>
          </div>

          {activeModules.includes('ingresos') && (
            <div className="kpi-card">
              <div className="flex items-start justify-between mb-2">
                <p className="kpi-label">Ingresos hoy</p>
                <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center">
                  <Wallet className="w-4 h-4 text-emerald-600" />
                </div>
              </div>
              <p className="kpi-value">${ingresosHoy.toLocaleString('es-MX')}</p>
              <p className="kpi-hint">MXN registrados</p>
            </div>
          )}

          <div className="kpi-card">
            <div className="flex items-start justify-between mb-2">
              <p className="kpi-label">Esta semana</p>
              <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-100 flex items-center justify-center">
                <TrendingUp className="w-4 h-4 text-sky-500" />
              </div>
            </div>
            <p className="kpi-value">
              {(monthAppts ?? []).filter(a => {
                const diff = (parseISO(a.scheduled_at).getTime() - now.getTime()) / 86400000
                return diff >= 0 && diff < 7
              }).length}
            </p>
            <p className="kpi-hint">Proximas 7 dias</p>
          </div>
        </div>
      )}

      {/* Grid principal */}
      {agendaActiva && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-5">

          {/* Agenda de hoy */}
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <div>
                <h2 className="text-sm font-semibold text-gray-900">Agenda de hoy</h2>
                <p className="text-xs text-gray-400 mt-0.5">
                  {todayAppts.length === 0
                    ? 'Sin citas programadas'
                    : `${todayAppts.length} cita${todayAppts.length !== 1 ? 's' : ''} programada${todayAppts.length !== 1 ? 's' : ''}`}
                </p>
              </div>
              <Link href="/dashboard/agenda"
                className="flex items-center gap-1 text-xs font-medium text-violet-600 hover:text-violet-700 transition-colors">
                Ver agenda <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            {todayAppts.length === 0 ? (
              <div className="empty-state py-10">
                <Calendar className="empty-icon w-9 h-9" />
                <p className="empty-title">Sin citas para hoy</p>
                <p className="empty-hint">Agrega una cita desde el modulo de Agenda</p>
              </div>
            ) : (
              <div>
                {todayAppts.map((appt, i) => {
                  const customer = customers?.find(c => c.id === appt.customer_id)
                  const service  = services?.find(s => s.id === appt.service_id)
                  const staffM   = staff?.find(s => s.id === appt.staff_id)
                  const start    = parseISO(appt.scheduled_at)
                  const end      = service ? addMinutes(start, service.duration_minutes) : null
                  const st       = STATUS_STYLES[appt.status] ?? STATUS_STYLES.cancelada
                  return (
                    <Link key={appt.id} href="/dashboard/agenda"
                      className="flex items-center gap-4 px-5 py-3.5 border-b border-gray-50 last:border-0 hover:bg-gray-50 transition-colors">
                      <div className="w-12 shrink-0 text-right">
                        <p className="text-sm font-bold text-gray-900 tabular-nums">{format(start, 'HH:mm')}</p>
                        {end && <p className="text-[10px] text-gray-400">{format(end, 'HH:mm')}</p>}
                      </div>
                      <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${st.dot}`} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-medium text-gray-900 truncate">{customer?.full_name ?? '-'}</p>
                          {appt.source === 'public' && <span className="badge badge-web">Web</span>}
                        </div>
                        <p className="text-xs text-gray-400 truncate mt-0.5">
                          {service?.name ?? '-'}{staffM ? ` - ${staffM.full_name}` : ''}
                        </p>
                      </div>
                      <span className={`badge ${st.badgeCls} shrink-0`}>{st.label}</span>
                    </Link>
                  )
                })}
              </div>
            )}
          </div>

          {/* Columna derecha */}
          <div className="flex flex-col gap-4">
            <MiniCalendar apptsByDate={apptsByDate} />

            <div className="card p-4">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">Acciones rapidas</p>
              <div className="space-y-1.5">
                <Link href="/dashboard/agenda"
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-gray-50 transition-colors">
                  <div className="w-7 h-7 rounded-lg bg-violet-50 border border-violet-100 flex items-center justify-center shrink-0">
                    <Plus className="w-3.5 h-3.5 text-violet-600" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-gray-800">Nueva cita</p>
                    <p className="text-[10px] text-gray-400">Agendar manualmente</p>
                  </div>
                </Link>
                {pendingWeb > 0 && (
                  <Link href="/dashboard/agenda"
                    className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-amber-50 transition-colors">
                    <div className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center shrink-0">
                      <Globe className="w-3.5 h-3.5 text-amber-500" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-gray-800">Solicitudes web</p>
                      <p className="text-[10px] text-amber-600">{pendingWeb} pendiente{pendingWeb !== 1 ? 's' : ''}</p>
                    </div>
                  </Link>
                )}
                {activeModules.includes('ingresos') && (
                  <Link href="/dashboard/ingresos"
                    className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-emerald-50 transition-colors">
                    <div className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
                      <Wallet className="w-3.5 h-3.5 text-emerald-600" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-gray-800">Registrar ingreso</p>
                      <p className="text-[10px] text-gray-400">Anotar un cobro</p>
                    </div>
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
