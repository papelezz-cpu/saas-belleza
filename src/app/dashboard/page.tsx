import { requireTenantAdmin } from '@/lib/auth'
import { getActiveModules } from '@/lib/modules'
import { createClient } from '@/lib/supabase/server'
import { Calendar, Wallet, Clock, TrendingUp, Plus, ArrowRight, Globe, CheckCircle } from 'lucide-react'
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

  const todayAppts   = (monthAppts ?? []).filter(a => isSameDay(parseISO(a.scheduled_at), now))
  const pendingWeb   = (monthAppts ?? []).filter(a => a.status === 'pendiente').length
  const ingresosHoy  = (todayIncome ?? []).reduce((s, r) => s + Number(r.amount), 0)
  const agendaActiva = activeModules.includes('agenda')

  const nextWeekAppts = (monthAppts ?? []).filter(a => {
    const diff = (parseISO(a.scheduled_at).getTime() - now.getTime()) / 86400000
    return diff >= 0 && diff < 7
  }).length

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

      {/* ── Greeting ─────────────────────────────────────────── */}
      <div style={{
        display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
        marginBottom: 28, flexWrap: 'wrap', gap: 16,
      }}>
        <div>
          <p style={{ fontSize: 11, fontWeight: 600, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--accent)', marginBottom: 6 }}>
            {format(now, "EEEE, d 'de' MMMM", { locale: es })}
          </p>
          <h2 style={{
            fontFamily: 'var(--font-playfair), Georgia, serif',
            fontSize: 30, fontWeight: 600, letterSpacing: '-.02em',
            color: 'var(--text-primary)', lineHeight: 1.15, margin: 0,
          }}>
            {greeting}, {firstName}.
          </h2>
        </div>
        {agendaActiva && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {pendingWeb > 0 && (
              <Link href="/dashboard/agenda" className="btn btn-ghost btn-sm">
                <Globe style={{ width: 13, height: 13 }} />
                <span style={{ color: 'var(--warn)' }}>{pendingWeb} pendiente{pendingWeb !== 1 ? 's' : ''}</span>
              </Link>
            )}
            <Link href="/dashboard/agenda" className="btn btn-accent btn-sm">
              <Plus style={{ width: 13, height: 13 }} /> Nueva cita
            </Link>
          </div>
        )}
      </div>

      {/* ── KPI Cards ────────────────────────────────────────── */}
      {agendaActiva && (
        <div className="kpi-grid anim-fade-up">
          {/* Citas hoy */}
          <div className="kpi-card delay-1 anim-fade-up">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <p className="kpi-label">Citas hoy</p>
              <div style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--accent-subtle-2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Calendar style={{ width: 14, height: 14, color: 'var(--accent)' }} />
              </div>
            </div>
            <p className="kpi-value">{todayAppts.length}</p>
            <p className="kpi-hint">
              <CheckCircle style={{ width: 11, height: 11, color: 'var(--ok)' }} />
              {todayAppts.filter(a => a.status === 'completada').length} completadas
            </p>
          </div>

          {/* Por confirmar */}
          <div className="kpi-card delay-2 anim-fade-up">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <p className="kpi-label">Por confirmar</p>
              <div style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--warn-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Clock style={{ width: 14, height: 14, color: 'var(--warn)' }} />
              </div>
            </div>
            <p className="kpi-value">{pendingWeb}</p>
            <p className="kpi-hint">Solicitudes web</p>
          </div>

          {/* Ingresos hoy */}
          {activeModules.includes('ingresos') ? (
            <div className="kpi-card delay-3 anim-fade-up">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                <p className="kpi-label">Ingresos hoy</p>
                <div style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--ok-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Wallet style={{ width: 14, height: 14, color: 'var(--ok)' }} />
                </div>
              </div>
              <p className="kpi-value" style={{ fontFamily: 'var(--font-jetbrains), monospace', fontSize: 26 }}>
                ${ingresosHoy.toLocaleString('es-MX')}
              </p>
              <p className="kpi-hint">MXN registrados</p>
            </div>
          ) : (
            <div className="kpi-card delay-3 anim-fade-up">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                <p className="kpi-label">Semana</p>
                <div style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--info-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <TrendingUp style={{ width: 14, height: 14, color: 'var(--info)' }} />
                </div>
              </div>
              <p className="kpi-value">{nextWeekAppts}</p>
              <p className="kpi-hint">Proximas 7 dias</p>
            </div>
          )}

          {/* Esta semana */}
          <div className="kpi-card delay-4 anim-fade-up">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <p className="kpi-label">Esta semana</p>
              <div style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--info-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <TrendingUp style={{ width: 14, height: 14, color: 'var(--info)' }} />
              </div>
            </div>
            <p className="kpi-value">{nextWeekAppts}</p>
            <p className="kpi-hint">Proximas citas</p>
          </div>
        </div>
      )}

      {/* ── Main grid ────────────────────────────────────────── */}
      {agendaActiva && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 280px', gap: 18, alignItems: 'start' }}
          className="lg-grid-cols">

          {/* Agenda de hoy */}
          <div className="surface anim-scale-in" style={{ overflow: 'hidden' }}>
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '18px 20px',
              borderBottom: '1px solid var(--border-subtle)',
            }}>
              <div>
                <h3 style={{
                  fontFamily: 'var(--font-playfair), Georgia, serif',
                  fontSize: 16, fontWeight: 600, color: 'var(--text-primary)',
                  letterSpacing: '-.01em', margin: 0,
                }}>
                  Agenda de hoy
                </h3>
                <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>
                  {todayAppts.length === 0
                    ? 'Sin citas programadas'
                    : `${todayAppts.length} cita${todayAppts.length !== 1 ? 's' : ''} programada${todayAppts.length !== 1 ? 's' : ''}`}
                </p>
              </div>
              <Link href="/dashboard/agenda"
                style={{
                  display: 'flex', alignItems: 'center', gap: 5,
                  fontSize: 12, fontWeight: 500, color: 'var(--accent)',
                  textDecoration: 'none', transition: 'opacity .15s',
                }}>
                Ver agenda <ArrowRight style={{ width: 12, height: 12 }} />
              </Link>
            </div>

            {todayAppts.length === 0 ? (
              <div className="empty-state" style={{ paddingTop: 40, paddingBottom: 40 }}>
                <Calendar className="empty-icon" style={{ width: 36, height: 36 }} />
                <p className="empty-title">Sin citas para hoy</p>
                <p className="empty-hint">Crea una nueva cita desde el modulo de Agenda</p>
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
                    <Link key={appt.id} href="/dashboard/agenda"
                      style={{
                        display: 'flex', alignItems: 'center', gap: 14,
                        padding: '14px 20px',
                        borderBottom: isLast ? 'none' : '1px solid var(--border-subtle)',
                        textDecoration: 'none',
                        transition: 'background .12s',
                      }}
                      onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--accent-subtle)'}
                      onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}
                    >
                      {/* Time */}
                      <div style={{ width: 48, textAlign: 'right', flexShrink: 0 }}>
                        <p style={{
                          fontFamily: 'var(--font-jetbrains), monospace',
                          fontSize: 13, fontWeight: 500, color: 'var(--text-primary)',
                        }}>
                          {format(start, 'HH:mm')}
                        </p>
                        {end && <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 1 }}>{format(end, 'HH:mm')}</p>}
                      </div>

                      {/* Accent line */}
                      <div style={{ width: 2, height: 32, borderRadius: 999, background: st.dot, flexShrink: 0 }} />

                      {/* Info */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                          <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>
                            {customer?.full_name ?? '-'}
                          </p>
                          {appt.source === 'public' && <span className="badge badge-web">Web</span>}
                        </div>
                        <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {service?.name ?? '-'}{staffM ? ` - ${staffM.full_name}` : ''}
                        </p>
                      </div>

                      {/* Status */}
                      <span className={`badge ${st.badgeCls}`}>{st.label}</span>
                    </Link>
                  )
                })}
              </div>
            )}
          </div>

          {/* Right column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <MiniCalendar apptsByDate={apptsByDate} />

            {/* Quick actions */}
            <div className="surface" style={{ padding: 16 }}>
              <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 10 }}>
                Acciones rapidas
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {[
                  { href: '/dashboard/agenda', icon: Plus, label: 'Nueva cita', hint: 'Agendar manualmente', accent: false },
                  ...(pendingWeb > 0 ? [{ href: '/dashboard/agenda', icon: Globe, label: 'Solicitudes web', hint: `${pendingWeb} pendiente${pendingWeb !== 1 ? 's' : ''}`, accent: true }] : []),
                  ...(activeModules.includes('ingresos') ? [{ href: '/dashboard/ingresos', icon: Wallet, label: 'Ver ingresos', hint: 'Reporte del dia', accent: false }] : []),
                ].map(({ href, icon: Icon, label, hint, accent }) => (
                  <Link key={label} href={href} style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: '9px 10px', borderRadius: 8, textDecoration: 'none',
                    transition: 'background .12s',
                  }}
                  onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--accent-subtle)'}
                  onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}
                  >
                    <div style={{
                      width: 28, height: 28, borderRadius: 7,
                      background: 'var(--accent-subtle-2)',
                      border: '1px solid var(--border-strong)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      flexShrink: 0,
                    }}>
                      <Icon style={{ width: 13, height: 13, color: 'var(--accent)' }} />
                    </div>
                    <div>
                      <p style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-primary)', lineHeight: 1.2 }}>{label}</p>
                      <p style={{ fontSize: 10, color: accent ? 'var(--warn)' : 'var(--text-muted)', marginTop: 1 }}>{hint}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @media (max-width: 900px) {
          .lg-grid-cols { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  )
}
