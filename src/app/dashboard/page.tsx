import { requireTenantAdmin } from '@/lib/auth'
import { getActiveModules } from '@/lib/modules'
import { createClient } from '@/lib/supabase/server'
import { ArrowRight, Plus, Globe } from 'lucide-react'
import Link from 'next/link'
import { format, parseISO, addMinutes, startOfMonth, endOfMonth, isSameDay } from 'date-fns'
import { es } from 'date-fns/locale'
import { MiniCalendar } from '@/components/tenant/MiniCalendar'

const STATUS: Record<string, { label: string; badgeCls: string; dot: string }> = {
  pendiente:  { label: 'Pendiente',  badgeCls: 'badge-pending',   dot: 'var(--warn)' },
  confirmada: { label: 'Confirmada', badgeCls: 'badge-confirmed', dot: 'var(--accent)' },
  completada: { label: 'Completada', badgeCls: 'badge-done',      dot: 'var(--ok)' },
  cancelada:  { label: 'Cancelada',  badgeCls: 'badge-cancelled', dot: 'var(--text-faint)' },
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

  const todayAppts    = (monthAppts ?? []).filter(a => isSameDay(parseISO(a.scheduled_at), now))
  const pendingWeb    = (monthAppts ?? []).filter(a => a.status === 'pendiente').length
  const ingresosHoy   = (todayIncome ?? []).reduce((s, r) => s + Number(r.amount), 0)
  const agendaActiva  = activeModules.includes('agenda')
  const nextWeekCount = (monthAppts ?? []).filter(a => {
    const diff = (parseISO(a.scheduled_at).getTime() - now.getTime()) / 86400000
    return diff >= 0 && diff < 7
  }).length

  const apptsByDate: Record<string, { status: string }[]> = {}
  for (const a of monthAppts ?? []) {
    const key = a.scheduled_at.slice(0, 10)
    if (!apptsByDate[key]) apptsByDate[key] = []
    apptsByDate[key].push({ status: a.status })
  }

  const h         = now.getHours()
  const greeting  = h < 12 ? 'Buenos dias' : h < 19 ? 'Buenas tardes' : 'Buenas noches'
  const firstName = user.fullName?.split(' ')[0] ?? 'usuario'

  return (
    <div className="page-content">

      {/* â”€â”€ Greeting â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 40, flexWrap: 'wrap', gap: 16 }}>
        <div>
          <p style={{
            fontSize: 10, fontWeight: 700, letterSpacing: '.14em',
            textTransform: 'uppercase', color: 'var(--accent)',
            marginBottom: 10, opacity: .8,
          }}>
            {format(now, "EEEE, d 'de' MMMM", { locale: es })}
          </p>
          <h2 style={{
            fontFamily: 'var(--font-display), Georgia, serif',
            fontSize: 36, fontWeight: 600,
            letterSpacing: '-.03em', lineHeight: 1.08,
            color: 'var(--text-primary)',
          }}>
            {greeting}, {firstName}.
          </h2>
        </div>
        {agendaActiva && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {pendingWeb > 0 && (
              <Link href="/dashboard/agenda" className="btn btn-ghost btn-sm">
                <Globe style={{ width: 13, height: 13, color: 'var(--warn)' }} />
                <span style={{ color: 'var(--warn)' }}>{pendingWeb} pendiente{pendingWeb !== 1 ? 's' : ''}</span>
              </Link>
            )}
            <Link href="/dashboard/agenda?open=1" className="btn btn-primary"
              style={{
                gap: 10, paddingLeft: 14, paddingRight: 18,
                height: 38, fontSize: 13, fontWeight: 700, letterSpacing: '.01em',
              }}>
              <span style={{
                width: 22, height: 22, borderRadius: '50%',
                background: 'rgba(0,0,0,.18)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              }}>
                <Plus style={{ width: 13, height: 13 }} />
              </span>
              Nueva cita
            </Link>
          </div>
        )}
      </div>

      {/* â”€â”€ KPI Cards â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {agendaActiva && (
        <div className="kpi-grid">
          {/* Citas hoy */}
          <div className="kpi-card anim-fade-up delay-1">
            <p className="kpi-label">Citas hoy</p>
            <p className="kpi-value">{todayAppts.length}</p>
            <p className="kpi-hint">
              <span style={{ color: 'var(--ok)', marginRight: 3 }}>&#10003;</span>
              {todayAppts.filter(a => a.status === 'completada').length} completadas
            </p>
          </div>

          {/* Pendientes */}
          <div className="kpi-card anim-fade-up delay-2">
            <p className="kpi-label">Por confirmar</p>
            <p className="kpi-value" style={{ color: pendingWeb > 0 ? 'var(--warn)' : 'var(--text-primary)' }}>
              {pendingWeb}
            </p>
            <p className="kpi-hint">Solicitudes web</p>
          </div>

          {/* Ingresos */}
          {activeModules.includes('ingresos') ? (
            <div className="kpi-card anim-fade-up delay-3">
              <p className="kpi-label">Ingresos hoy</p>
              <p className="kpi-value" style={{ fontFamily: 'var(--font-jetbrains), monospace', fontSize: 30 }}>
                ${ingresosHoy.toLocaleString('es-MX')}
              </p>
              <p className="kpi-hint">MXN registrados</p>
            </div>
          ) : (
            <div className="kpi-card anim-fade-up delay-3">
              <p className="kpi-label">Esta semana</p>
              <p className="kpi-value">{nextWeekCount}</p>
              <p className="kpi-hint">Proximas citas</p>
            </div>
          )}

          {/* Semana */}
          <div className="kpi-card anim-fade-up delay-4">
            <p className="kpi-label">Esta semana</p>
            <p className="kpi-value">{nextWeekCount}</p>
            <p className="kpi-hint">Citas agendadas</p>
          </div>
        </div>
      )}

      {/* â”€â”€ Main grid â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {agendaActiva && (
        <div className="dash-grid">

          {/* Agenda del dia */}
          <div className="surface anim-scale-in" style={{ overflow: 'hidden' }}>

            {/* Card header */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '22px 26px',
              borderBottom: '1px solid var(--border-subtle)',
            }}>
              <div>
                <h3 style={{
                  fontFamily: 'var(--font-display), Georgia, serif',
                  fontSize: 17, fontWeight: 600,
                  color: 'var(--text-primary)',
                  letterSpacing: '-.015em',
                }}>
                  Agenda de hoy
                </h3>
                <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4, letterSpacing: '.01em' }}>
                  {todayAppts.length === 0
                    ? 'Sin citas programadas'
                    : `${todayAppts.length} cita${todayAppts.length !== 1 ? 's' : ''} programada${todayAppts.length !== 1 ? 's' : ''}`}
                </p>
              </div>
              <Link href="/dashboard/agenda" style={{
                display: 'flex', alignItems: 'center', gap: 5,
                fontSize: 12, fontWeight: 500, color: 'var(--accent)',
                textDecoration: 'none', opacity: .85,
                letterSpacing: '.01em',
              }}>
                Ver agenda <ArrowRight style={{ width: 12, height: 12 }} />
              </Link>
            </div>

            {/* Empty */}
            {todayAppts.length === 0 ? (
              <div className="empty-state">
                <p className="empty-title">Sin citas para hoy</p>
                <p className="empty-hint">Crea una nueva desde el modulo de Agenda</p>
              </div>
            ) : (
              <div>
                {todayAppts.map((appt, i) => {
                  const customer = customers?.find(c => c.id === appt.customer_id)
                  const service  = services?.find(s => s.id === appt.service_id)
                  const staffM   = staff?.find(s => s.id === appt.staff_id)
                  const start    = parseISO(appt.scheduled_at)
                  const end      = service ? addMinutes(start, service.duration_minutes) : null
                  const st       = STATUS[appt.status] ?? STATUS.cancelada
                  const isLast   = i === todayAppts.length - 1
                  return (
                    <Link
                      key={appt.id}
                      href="/dashboard/agenda"
                      className="hover-surface"
                      style={{
                        display: 'flex', alignItems: 'center', gap: 18,
                        padding: '16px 26px',
                        borderBottom: isLast ? 'none' : '1px solid var(--border-subtle)',
                        textDecoration: 'none',
                        transition: 'background .15s',
                      }}
                    >
                      {/* Time block */}
                      <div style={{ width: 46, flexShrink: 0, textAlign: 'right' }}>
                        <p style={{
                          fontFamily: 'var(--font-jetbrains), monospace',
                          fontSize: 13, fontWeight: 500,
                          color: 'var(--text-primary)',
                          letterSpacing: '-.01em',
                        }}>
                          {format(start, 'HH:mm')}
                        </p>
                        {end && (
                          <p style={{ fontSize: 10, color: 'var(--text-faint)', marginTop: 2 }}>
                            {format(end, 'HH:mm')}
                          </p>
                        )}
                      </div>

                      {/* Accent dot */}
                      <div style={{
                        width: 3, height: 3, borderRadius: '50%', flexShrink: 0,
                        background: st.dot, opacity: .8,
                      }} />

                      {/* Info */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <p style={{
                            fontSize: 13.5, fontWeight: 500,
                            color: 'var(--text-primary)',
                            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                          }}>
                            {customer?.full_name ?? '-'}
                          </p>
                          {appt.source === 'public' && (
                            <span className="badge badge-web" style={{ fontSize: 10, height: 18 }}>Web</span>
                          )}
                        </div>
                        <p style={{
                          fontSize: 11, color: 'var(--text-muted)', marginTop: 3,
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                          letterSpacing: '.01em',
                        }}>
                          {service?.name ?? '-'}
                          {staffM ? ` · ${staffM.full_name}` : ''}
                        </p>
                      </div>

                      {/* Status badge */}
                      <span className={`badge ${st.badgeCls}`} style={{ flexShrink: 0 }}>
                        {st.label}
                      </span>
                    </Link>
                  )
                })}
              </div>
            )}
          </div>

          {/* Right column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <MiniCalendar apptsByDate={apptsByDate} />

            {/* Quick actions */}
            <div className="surface" style={{ padding: '20px 18px' }}>
              <p style={{
                fontSize: 9.5, fontWeight: 700, letterSpacing: '.14em',
                textTransform: 'uppercase', color: 'var(--text-faint)',
                marginBottom: 14,
              }}>
                Acciones rapidas
              </p>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {([
                  { href: '/dashboard/agenda?open=1', label: 'Nueva cita', sub: 'Agendar manualmente', warn: false },
                  ...(pendingWeb > 0 ? [{ href: '/dashboard/agenda',  label: 'Solicitudes web',  sub: `${pendingWeb} pendiente${pendingWeb !== 1 ? 's' : ''}`, warn: true  }] : []),
                  ...(activeModules.includes('ingresos') ? [{ href: '/dashboard/ingresos', label: 'Ver ingresos', sub: 'Reporte del dia', warn: false }] : []),
                ] as { href: string; label: string; sub: string; warn: boolean }[]).map(({ href, label, sub, warn }) => (
                  <Link
                    key={label}
                    href={href}
                    className="hover-surface"
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '11px 10px', borderRadius: 9,
                      textDecoration: 'none', transition: 'background .12s',
                    }}
                  >
                    <div>
                      <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', letterSpacing: '.005em' }}>
                        {label}
                      </p>
                      <p style={{ fontSize: 11, color: warn ? 'var(--warn)' : 'var(--text-muted)', marginTop: 2 }}>
                        {sub}
                      </p>
                    </div>
                    <ArrowRight style={{ width: 12, height: 12, color: 'var(--text-faint)', flexShrink: 0 }} />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .dash-grid { display: grid; grid-template-columns: 1fr 272px; gap: 18px; align-items: start; }
        @media (max-width: 960px) { .dash-grid { grid-template-columns: 1fr; } }
      `}</style>
    </div>
  )
}

