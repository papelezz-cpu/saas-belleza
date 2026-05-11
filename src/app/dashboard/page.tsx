import { requireTenantAdmin } from '@/lib/auth'
import { getActiveModules } from '@/lib/modules'
import { createClient } from '@/lib/supabase/server'
import { Plus, Globe, Wallet, CalendarDays, Users } from 'lucide-react'

import Link from 'next/link'
import { format, parseISO, addMinutes, startOfMonth, endOfMonth, isSameDay } from 'date-fns'
import { es } from 'date-fns/locale'
import { CurrentAppointmentHero, type HeroAppt } from '@/components/tenant/CurrentAppointmentHero'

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
    supabase.from('services').select('id,name,duration_minutes,price').eq('tenant_id', user.tenantId!).eq('is_active', true),
    supabase.from('staff').select('id,full_name').eq('tenant_id', user.tenantId!).eq('is_active', true),
  ])

  const todayAppts   = (monthAppts ?? []).filter(a => isSameDay(parseISO(a.scheduled_at), now))
  const pendingWeb   = (monthAppts ?? []).filter(a => a.status === 'pendiente').length
  const ingresosHoy  = (todayIncome ?? []).reduce((s, r) => s + Number(r.amount), 0)
  const agendaActiva = activeModules.includes('agenda')
  const completadas  = todayAppts.filter(a => a.status === 'completada').length

  // ── Encontrar la cita actual o la próxima ────────────────────────────
  const nowUTCMin = now.getUTCHours() * 60 + now.getUTCMinutes()

  const currentAppt = todayAppts.find(a => {
    if (a.status === 'cancelada' || a.status === 'completada') return false
    const svc      = services?.find(s => s.id === a.service_id)
    const dur      = svc?.duration_minutes ?? 30
    const startMin = parseISO(a.scheduled_at).getUTCHours() * 60 + parseISO(a.scheduled_at).getUTCMinutes()
    return nowUTCMin >= startMin && nowUTCMin < startMin + dur
  })

  const nextAppt = currentAppt ? null : todayAppts.find(a => {
    if (a.status === 'cancelada' || a.status === 'completada') return false
    const startMin = parseISO(a.scheduled_at).getUTCHours() * 60 + parseISO(a.scheduled_at).getUTCMinutes()
    return startMin > nowUTCMin
  })

  const featured = currentAppt ?? nextAppt
  const isNext   = !currentAppt && !!nextAppt

  function buildHeroAppt(raw: typeof featured): HeroAppt | null {
    if (!raw) return null
    const customer = customers?.find(c => c.id === raw.customer_id)
    const svc      = services?.find(s => s.id === raw.service_id)
    const staffM   = staff?.find(s => s.id === raw.staff_id)
    const start    = parseISO(raw.scheduled_at)
    const end      = svc ? addMinutes(start, svc.duration_minutes) : start
    return {
      id:           raw.id,
      customerName: customer?.full_name ?? 'Cliente',
      serviceName:  svc?.name ?? '—',
      servicePrice: Number(svc?.price ?? 0),
      staffName:    staffM?.full_name ?? null,
      startTime:    format(start, 'HH:mm'),
      endTime:      format(end,   'HH:mm'),
      status:       raw.status,
    }
  }

  const h         = now.getHours()
  const greeting  = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'
  const firstName = user.fullName?.split(' ')[0] ?? 'usuario'

  return (
    <div className="page-content">

      {/* ── Saludo ────────────────────────────────────────────────── */}
      <div style={{ marginBottom: 28 }}>
        <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--accent)', opacity: .8, marginBottom: 8 }}>
          {format(now, "EEEE, d 'de' MMMM", { locale: es })}
        </p>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <h2 style={{ fontFamily: 'var(--font-display), Georgia, serif', fontSize: 34, fontWeight: 600, letterSpacing: '-.03em', lineHeight: 1.08, color: 'var(--text-primary)' }}>
            {greeting}, {firstName}.
          </h2>
          {agendaActiva && todayAppts.length > 0 && (
            <p style={{ fontSize: 12, color: 'var(--text-muted)', paddingBottom: 4 }}>
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{todayAppts.length}</span> citas hoy
              {completadas > 0 && (
                <span style={{ color: 'var(--ok)', marginLeft: 10 }}>· {completadas} completada{completadas !== 1 ? 's' : ''}</span>
              )}
              {pendingWeb > 0 && (
                <span style={{ color: 'var(--warn)', marginLeft: 10 }}>· {pendingWeb} por confirmar</span>
              )}
            </p>
          )}
        </div>
      </div>

      {agendaActiva && (
        <>
          {/* ── Cita actual / próxima ─────────────────────────────── */}
          <CurrentAppointmentHero appt={buildHeroAppt(featured)} isNext={isNext} />

          {/* ── Acciones rápidas ──────────────────────────────────── */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, marginBottom: 24 }}>

            {/* Nueva cita */}
            <Link href="/dashboard/agenda?open=1" className="surface hover-surface" style={{ padding: '16px 18px', textDecoration: 'none', borderRadius: 14, display: 'block' }}>
              <div style={{ width: 34, height: 34, borderRadius: 10, background: 'var(--accent-subtle, rgba(198,161,91,.12))', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                <Plus style={{ width: 16, height: 16, color: 'var(--accent)' }} />
              </div>
              <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>Nueva cita</p>
              <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>Agendar ahora</p>
            </Link>

            {/* Solicitudes web — solo si hay pendientes */}
            {pendingWeb > 0 && (
              <Link href="/dashboard/agenda" className="surface hover-surface" style={{ padding: '16px 18px', textDecoration: 'none', borderRadius: 14, display: 'block' }}>
                <div style={{ width: 34, height: 34, borderRadius: 10, background: 'rgba(234,179,8,.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                  <Globe style={{ width: 16, height: 16, color: 'var(--warn)' }} />
                </div>
                <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>{pendingWeb} solicitud{pendingWeb !== 1 ? 'es' : ''}</p>
                <p style={{ fontSize: 11, color: 'var(--warn)' }}>Pendientes web</p>
              </Link>
            )}

            {/* Ver agenda */}
            <Link href="/dashboard/agenda" className="surface hover-surface" style={{ padding: '16px 18px', textDecoration: 'none', borderRadius: 14, display: 'block' }}>
              <div style={{ width: 34, height: 34, borderRadius: 10, background: 'var(--bg-elevated, rgba(99,102,241,.1))', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                <CalendarDays style={{ width: 16, height: 16, color: 'var(--accent)' }} />
              </div>
              <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>Agenda</p>
              <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>Ver completa</p>
            </Link>

            {/* Ingresos — solo si el módulo está activo */}
            {activeModules.includes('ingresos') && (
              <Link href="/dashboard/ingresos" className="surface hover-surface" style={{ padding: '16px 18px', textDecoration: 'none', borderRadius: 14, display: 'block' }}>
                <div style={{ width: 34, height: 34, borderRadius: 10, background: 'rgba(16,185,129,.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                  <Wallet style={{ width: 16, height: 16, color: 'var(--ok)' }} />
                </div>
                <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>
                  ${ingresosHoy.toLocaleString('es-MX')}
                </p>
                <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>Ingresos hoy</p>
              </Link>
            )}

            {/* Equipo — siempre disponible */}
            <Link href="/dashboard/equipo" className="surface hover-surface" style={{ padding: '16px 18px', textDecoration: 'none', borderRadius: 14, display: 'block' }}>
              <div style={{ width: 34, height: 34, borderRadius: 10, background: 'rgba(139,92,246,.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                <Users style={{ width: 16, height: 16, color: '#8B5CF6' }} />
              </div>
              <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>Equipo</p>
              <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>Ver personal</p>
            </Link>
          </div>

          {/* ── Agenda de hoy ─────────────────────────────────────── */}
          {todayAppts.length > 0 && (
            <div className="surface anim-fade-up" style={{ overflow: 'hidden' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 22px', borderBottom: '1px solid var(--border-subtle)' }}>
                <div>
                  <h3 style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-.01em' }}>
                    Agenda de hoy
                  </h3>
                  <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                    {todayAppts.length} cita{todayAppts.length !== 1 ? 's' : ''} programada{todayAppts.length !== 1 ? 's' : ''}
                  </p>
                </div>
                <Link href="/dashboard/agenda" style={{ fontSize: 12, color: 'var(--accent)', textDecoration: 'none', fontWeight: 500, opacity: .85 }}>
                  Ver completa →
                </Link>
              </div>

              {todayAppts.map((appt, i) => {
                const customer = customers?.find(c => c.id === appt.customer_id)
                const service  = services?.find(s => s.id === appt.service_id)
                const staffM   = staff?.find(s => s.id === appt.staff_id)
                const start    = parseISO(appt.scheduled_at)
                const end      = service ? addMinutes(start, service.duration_minutes) : null
                const st       = STATUS[appt.status] ?? STATUS.cancelada
                const isLast   = i === todayAppts.length - 1
                const isCurrent = featured?.id === appt.id && !isNext
                const isDimmed  = appt.status === 'cancelada' || appt.status === 'completada'

                return (
                  <Link
                    key={appt.id}
                    href="/dashboard/agenda"
                    className="hover-surface"
                    style={{
                      display: 'flex', alignItems: 'center', gap: 14,
                      padding: '13px 22px',
                      borderBottom: isLast ? 'none' : '1px solid var(--border-subtle)',
                      textDecoration: 'none', transition: 'background .12s',
                      opacity: isDimmed ? .45 : 1,
                      background: isCurrent ? 'var(--accent-subtle, rgba(198,161,91,.05))' : 'transparent',
                    }}
                  >
                    {/* Hora */}
                    <div style={{ width: 44, flexShrink: 0, textAlign: 'right' }}>
                      <p style={{ fontFamily: 'var(--font-jetbrains, monospace)', fontSize: 12, fontWeight: 500, color: 'var(--text-primary)' }}>
                        {format(start, 'HH:mm')}
                      </p>
                      {end && (
                        <p style={{ fontSize: 10, color: 'var(--text-faint)', marginTop: 1 }}>
                          {format(end, 'HH:mm')}
                        </p>
                      )}
                    </div>

                    {/* Dot de estado */}
                    <div style={{ width: 6, height: 6, borderRadius: '50%', background: st.dot, flexShrink: 0 }} />

                    {/* Info */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {customer?.full_name ?? '—'}
                        </p>
                        {appt.source === 'public' && (
                          <span className="badge badge-web" style={{ fontSize: 9, height: 16, flexShrink: 0 }}>Web</span>
                        )}
                        {isCurrent && (
                          <span style={{ fontSize: 9, fontWeight: 700, color: 'var(--accent)', letterSpacing: '.06em', textTransform: 'uppercase', flexShrink: 0 }}>ahora</span>
                        )}
                      </div>
                      <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {service?.name ?? '—'}
                        {staffM ? ` · ${staffM.full_name}` : ''}
                      </p>
                    </div>

                    {/* Badge de estado */}
                    <span className={`badge ${st.badgeCls}`} style={{ flexShrink: 0, fontSize: 10 }}>
                      {st.label}
                    </span>
                  </Link>
                )
              })}
            </div>
          )}

          {/* Estado vacío */}
          {todayAppts.length === 0 && (
            <div className="surface empty-state">
              <p className="empty-title">Sin citas para hoy</p>
              <p className="empty-hint">Agenda la primera desde el botón de arriba.</p>
            </div>
          )}
        </>
      )}
    </div>
  )
}
