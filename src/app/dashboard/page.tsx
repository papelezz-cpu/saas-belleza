import { requireTenantAdmin } from '@/lib/auth'
import { getActiveModules } from '@/lib/modules'
import { createClient } from '@/lib/supabase/server'
import { Calendar, Wallet, Clock, TrendingUp, Plus, ArrowRight, Globe } from 'lucide-react'
import Link from 'next/link'
import { format, parseISO, addMinutes, startOfMonth, endOfMonth, isSameDay } from 'date-fns'
import { es } from 'date-fns/locale'
import { MiniCalendar } from '@/components/tenant/MiniCalendar'

const STATUS_STYLES: Record<string, { label: string; cls: string; dot: string }> = {
  pendiente:  { label: 'Pendiente',  cls: 'badge-pending',   dot: 'bg-amber-400' },
  confirmada: { label: 'Confirmada', cls: 'badge-confirmed', dot: 'bg-violet-400' },
  completada: { label: 'Completada', cls: 'badge-done',      dot: 'bg-emerald-400' },
  cancelada:  { label: 'Cancelada',  cls: 'badge-cancelled', dot: 'bg-zinc-500' },
}

export default async function DashboardPage() {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()
  const now      = new Date()
  const todayStr = now.toISOString().slice(0, 10)

  const [activeModules, { data: monthAppts }, { data: todayIncome }, { data: customers }, { data: services }, { data: staff }] = await Promise.all([
    getActiveModules(user.tenantId!),
    supabase.from('appointments').select('id,scheduled_at,status,customer_id,service_id,staff_id,source')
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

  const greeting = now.getHours() < 12 ? 'Buenos días' : now.getHours() < 19 ? 'Buenas tardes' : 'Buenas noches'
  const firstName = user.fullName?.split(' ')[0] ?? 'usuario'

  return (
    <div className="page">

      {/* ── Header ───────────────────────────────────────────── */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <p className="text-xs text-[#52525b] uppercase tracking-widest font-medium mb-1 capitalize">
            {format(now, "EEEE, d 'de' MMMM", { locale: es })}
          </p>
          <h1 className="text-2xl font-bold text-white">{greeting}, {firstName}.</h1>
        </div>
        {agendaActiva && (
          <div className="flex items-center gap-2">
            {pendingWeb > 0 && (
              <Link href="/dashboard/agenda" className="btn-ghost btn-sm">
                <Globe className="w-3.5 h-3.5" />
                {pendingWeb} solicitud{pendingWeb !== 1 ? 'es' : ''} web
              </Link>
            )}
            <Link href="/dashboard/agenda" className="btn-primary btn-sm">
              <Plus className="w-3.5 h-3.5" /> Nueva cita
            </Link>
          </div>
        )}
      </div>

      {/* ── KPIs ─────────────────────────────────────────────── */}
      {agendaActiva && (
        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="flex items-center justify-between mb-3">
              <p className="kpi-label">Citas hoy</p>
              <div className="w-7 h-7 rounded-lg bg-violet-500/10 flex items-center justify-center">
                <Calendar className="w-3.5 h-3.5 text-violet-400" />
              </div>
            </div>
            <p className="kpi-value">{todayAppts.length}</p>
            <p className="kpi-hint">{todayAppts.filter(a => a.status === 'completada').length} completadas</p>
          </div>

          <div className="kpi-card">
            <div className="flex items-center justify-between mb-3">
              <p className="kpi-label">Por confirmar</p>
              <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center">
                <Clock className="w-3.5 h-3.5 text-amber-400" />
              </div>
            </div>
            <p className="kpi-value">{pendingWeb}</p>
            <p className="kpi-hint">Solicitudes pendientes</p>
          </div>

          {activeModules.includes('ingresos') && (
            <div className="kpi-card">
              <div className="flex items-center justify-between mb-3">
                <p className="kpi-label">Ingresos hoy</p>
                <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                  <Wallet className="w-3.5 h-3.5 text-emerald-400" />
                </div>
              </div>
              <p className="kpi-value font-[var(--font-jetbrains)] text-[26px]">
                ${ingresosHoy.toLocaleString('es-MX', { minimumFractionDigits: 0 })}
              </p>
              <p className="kpi-hint">Pagos registrados</p>
            </div>
          )}

          <div className="kpi-card">
            <div className="flex items-center justify-between mb-3">
              <p className="kpi-label">Esta semana</p>
              <div className="w-7 h-7 rounded-lg bg-sky-500/10 flex items-center justify-center">
                <TrendingUp className="w-3.5 h-3.5 text-sky-400" />
              </div>
            </div>
            <p className="kpi-value">
              {(monthAppts ?? []).filter(a => {
                const diff = (parseISO(a.scheduled_at).getTime() - now.getTime()) / 86400000
                return diff >= 0 && diff < 7
              }).length}
            </p>
            <p className="kpi-hint">Próximas 7 días</p>
          </div>
        </div>
      )}

      {/* ── Main grid ────────────────────────────────────────── */}
      {agendaActiva && (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-5">

          {/* Agenda de hoy */}
          <div className="ui-card overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#27272a]">
              <div>
                <h2 className="text-sm font-semibold text-white">Agenda de hoy</h2>
                <p className="text-xs text-[#71717a] mt-0.5">
                  {todayAppts.length === 0 ? 'Sin citas programadas' : `${todayAppts.length} cita${todayAppts.length !== 1 ? 's' : ''} programada${todayAppts.length !== 1 ? 's' : ''}`}
                </p>
              </div>
              <Link href="/dashboard/agenda" className="flex items-center gap-1 text-xs text-violet-400 hover:text-violet-300 transition-colors font-medium">
                Ver agenda <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            {todayAppts.length === 0 ? (
              <div className="empty-state py-12">
                <Calendar className="empty-icon w-10 h-10" />
                <p className="empty-title">Sin citas para hoy</p>
                <p className="empty-hint">Agrega una cita desde el módulo de Agenda</p>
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
                      className="flex items-center gap-4 px-5 py-3.5 border-b border-[#27272a] last:border-0 hover:bg-[#18181b]/50 transition-colors">
                      {/* Hora */}
                      <div className="w-12 shrink-0 text-right">
                        <p className="text-sm font-semibold text-white tabular-nums">{format(start, 'HH:mm')}</p>
                        {end && <p className="text-[10px] text-[#52525b]">{format(end, 'HH:mm')}</p>}
                      </div>
                      {/* Dot */}
                      <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${st.dot}`} />
                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium text-white truncate">{customer?.full_name ?? '—'}</p>
                          {appt.source === 'public' && (
                            <span className="badge badge-web shrink-0">Web</span>
                          )}
                        </div>
                        <p className="text-xs text-[#71717a] truncate mt-0.5">
                          {service?.name ?? '—'}{staffM ? ` · ${staffM.full_name}` : ''}
                        </p>
                      </div>
                      {/* Status */}
                      <span className={`badge ${st.cls} shrink-0`}>{st.label}</span>
                    </Link>
                  )
                })}
              </div>
            )}
          </div>

          {/* Sidebar derecho: mini-cal + acciones */}
          <div className="flex flex-col gap-4">
            <MiniCalendar apptsByDate={apptsByDate} />

            {/* Acciones rápidas */}
            <div className="ui-card p-4">
              <p className="text-xs font-semibold text-[#52525b] uppercase tracking-wider mb-3">Acciones rápidas</p>
              <div className="space-y-1.5">
                <Link href="/dashboard/agenda" className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-[#27272a] transition-colors group">
                  <div className="w-6 h-6 rounded-md bg-violet-500/10 flex items-center justify-center shrink-0">
                    <Plus className="w-3 h-3 text-violet-400" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-white">Nueva cita</p>
                    <p className="text-[10px] text-[#52525b]">Agendar manualmente</p>
                  </div>
                </Link>
                {pendingWeb > 0 && (
                  <Link href="/dashboard/agenda" className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-[#27272a] transition-colors group">
                    <div className="w-6 h-6 rounded-md bg-amber-500/10 flex items-center justify-center shrink-0">
                      <Globe className="w-3 h-3 text-amber-400" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-white">Solicitudes web</p>
                      <p className="text-[10px] text-amber-400">{pendingWeb} pendiente{pendingWeb !== 1 ? 's' : ''}</p>
                    </div>
                  </Link>
                )}
                {activeModules.includes('ingresos') && (
                  <Link href="/dashboard/ingresos" className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-[#27272a] transition-colors group">
                    <div className="w-6 h-6 rounded-md bg-emerald-500/10 flex items-center justify-center shrink-0">
                      <Wallet className="w-3 h-3 text-emerald-400" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-white">Registrar ingreso</p>
                      <p className="text-[10px] text-[#52525b]">Anotar un cobro</p>
                    </div>
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sin agenda activa — módulos activos */}
      {!agendaActiva && activeModules.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-[#52525b] uppercase tracking-wider mb-4">Módulos activos</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeModules.map(key => {
              const routes: Record<string, string> = {
                catalogo: '/dashboard/catalogo', agenda: '/dashboard/agenda',
                turnos: '/dashboard/turnos', ingresos: '/dashboard/ingresos', whatsapp: '/dashboard/whatsapp',
              }
              const labels: Record<string, string> = {
                catalogo: 'Catálogo', agenda: 'Agenda', turnos: 'Turnos', ingresos: 'Ingresos', whatsapp: 'WhatsApp',
              }
              return (
                <Link key={key} href={routes[key]} className="ui-card-hover flex items-center justify-between p-4">
                  <span className="text-sm font-medium text-white">{labels[key]}</span>
                  <ArrowRight className="w-4 h-4 text-[#52525b]" />
                </Link>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
