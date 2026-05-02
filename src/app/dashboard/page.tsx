import { requireTenantAdmin } from '@/lib/auth'
import { getActiveModules } from '@/lib/modules'
import { MODULE_LABELS, MODULE_ROUTES } from '@/lib/module-config'
import { createClient } from '@/lib/supabase/server'
import { Calendar, Clock, Wallet, TrendingUp, ArrowRight, Plus, Globe } from 'lucide-react'
import Link from 'next/link'
import { format, parseISO, addMinutes, startOfMonth, endOfMonth, isSameDay } from 'date-fns'
import { es } from 'date-fns/locale'
import { MiniCalendar } from '@/components/tenant/MiniCalendar'

const STATUS_DOTS: Record<string, string> = {
  pendiente:  'var(--warn)',
  confirmada: 'var(--ds-accent)',
  completada: 'var(--ok)',
  cancelada:  'var(--fg-faint)',
}

const STATUS_LABELS: Record<string, string> = {
  pendiente:  'Pendiente',
  confirmada: 'Confirmada',
  completada: 'Completada',
  cancelada:  'Cancelada',
}

const STATUS_CHIP_COLORS: Record<string, { bg: string; color: string; border: string }> = {
  pendiente:  { bg: 'var(--warn-bg)',    color: 'var(--warn)',    border: 'rgba(251,191,36,.25)' },
  confirmada: { bg: 'var(--ds-accent-bg)', color: 'var(--ds-accent)', border: 'var(--ds-accent-line)' },
  completada: { bg: 'var(--ok-bg)',      color: 'var(--ok)',      border: 'rgba(110,231,183,.25)' },
  cancelada:  { bg: 'var(--surface-2)', color: 'var(--fg-muted)', border: 'var(--line)' },
}

export default async function DashboardPage() {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()
  const now      = new Date()
  const todayStr = now.toISOString().slice(0, 10)

  const monthStart = startOfMonth(now)
  const monthEnd   = endOfMonth(now)

  const [activeModules, { data: monthAppointments }, { data: todayIncome }, { data: customers }, { data: services }, { data: staff }] = await Promise.all([
    getActiveModules(user.tenantId!),
    supabase
      .from('appointments')
      .select('id, scheduled_at, status, customer_id, service_id, staff_id, source')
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
      .select('id, name, duration_minutes, price')
      .eq('tenant_id', user.tenantId!),
    supabase
      .from('staff')
      .select('id, full_name')
      .eq('tenant_id', user.tenantId!),
  ])

  const todayAppts = (monthAppointments ?? []).filter(a => isSameDay(parseISO(a.scheduled_at), now))
  const totalHoy   = (todayIncome ?? []).reduce((s, r) => s + Number(r.amount), 0)
  const pendientes = (monthAppointments ?? []).filter(a => a.status === 'pendiente').length
  const agendaActiva = activeModules.includes('agenda')

  const dayLabel = format(now, "EEEE · d 'de' MMMM", { locale: es })
  const greeting = user.fullName?.split(' ')[0] ?? 'bienvenido'

  const apptsByDate: Record<string, { status: string }[]> = {}
  for (const a of monthAppointments ?? []) {
    const key = parseISO(a.scheduled_at).toISOString().slice(0, 10)
    if (!apptsByDate[key]) apptsByDate[key] = []
    apptsByDate[key].push({ status: a.status })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28, paddingTop: 28 }}>

      {/* HEADER */}
      <header style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <p className="t-eyebrow" style={{ textTransform: 'capitalize' }}>{dayLabel}</p>
          <h1 style={{ fontFamily: 'var(--font-fraunces)', fontSize: 30, fontWeight: 600, letterSpacing: '-.01em', margin: 0 }}>
            Buen día, {greeting}.
          </h1>
        </div>
        {agendaActiva && (
          <div style={{ display: 'flex', gap: 8 }}>
            {pendientes > 0 && (
              <Link
                href="/dashboard/agenda"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  height: 34, padding: '0 12px',
                  borderRadius: 8, fontSize: 12, fontWeight: 500,
                  background: 'var(--warn-bg)',
                  color: 'var(--warn)',
                  border: '1px solid rgba(251,191,36,.25)',
                  textDecoration: 'none',
                }}
              >
                <Globe size={12} />
                {pendientes} solicitud{pendientes !== 1 ? 'es' : ''} web
              </Link>
            )}
            <Link
              href="/dashboard/agenda"
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                height: 34, padding: '0 12px',
                borderRadius: 8, fontSize: 12, fontWeight: 500,
                background: 'var(--ds-accent)',
                color: 'var(--ds-accent-fg)',
                boxShadow: 'var(--shadow-accent)',
                textDecoration: 'none',
              }}
            >
              <Plus size={12} />
              Nueva cita
            </Link>
          </div>
        )}
      </header>

      {/* KPI ROW */}
      {agendaActiva && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
          <KpiCard
            label="Citas hoy"
            value={todayAppts.length}
            hint={`${todayAppts.filter(a => a.status === 'completada').length} completadas`}
            icon={<Calendar size={13} style={{ color: 'var(--ds-accent)' }} />}
            iconBg="var(--ds-accent-bg)"
          />
          <KpiCard
            label="Por confirmar"
            value={pendientes}
            hint="Solicitudes web"
            icon={<Clock size={13} style={{ color: 'var(--warn)' }} />}
            iconBg="var(--warn-bg)"
          />
          <KpiCard
            label="Ingresos hoy"
            value={`$${totalHoy.toLocaleString('es-MX', { minimumFractionDigits: 0 })}`}
            hint="Pagos registrados"
            icon={<Wallet size={13} style={{ color: 'var(--ok)' }} />}
            iconBg="var(--ok-bg)"
            mono
          />
          <KpiCard
            label="Esta semana"
            value={(monthAppointments ?? []).filter(a => {
              const d = parseISO(a.scheduled_at)
              const diff = (d.getTime() - now.getTime()) / 86400000
              return diff >= 0 && diff < 7
            }).length}
            hint="Próximas citas"
            icon={<TrendingUp size={13} style={{ color: 'var(--ds-accent-2)' }} />}
            iconBg="rgba(232,212,168,.10)"
          />
        </div>
      )}

      {/* MAIN GRID: agenda hoy + mini calendar */}
      {agendaActiva && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 18, alignItems: 'start' }}>

          {/* Agenda de hoy */}
          <div className="ds-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '18px 20px', borderBottom: '1px solid var(--line-soft)' }}>
              <div>
                <h2 style={{ fontFamily: 'var(--font-fraunces)', fontSize: 18, fontWeight: 600, margin: 0 }}>
                  Agenda de hoy
                </h2>
                <p className="t-meta" style={{ marginTop: 2 }}>
                  {todayAppts.length === 0 ? 'Sin citas programadas' : `${todayAppts.length} cita${todayAppts.length !== 1 ? 's' : ''} programada${todayAppts.length !== 1 ? 's' : ''}`}
                </p>
              </div>
              <Link
                href="/dashboard/agenda"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 5,
                  fontSize: 12, color: 'var(--ds-accent)',
                  textDecoration: 'none', fontWeight: 500,
                }}
              >
                Ver completa <ArrowRight size={11} />
              </Link>
            </div>

            {todayAppts.length === 0 ? (
              <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--fg-muted)' }}>
                <Calendar size={28} style={{ margin: '0 auto 10px', opacity: 0.3 }} />
                <p style={{ fontSize: 14 }}>Sin citas programadas para hoy.</p>
                <Link
                  href="/dashboard/agenda"
                  style={{ display: 'inline-block', marginTop: 10, fontSize: 13, color: 'var(--ds-accent)', textDecoration: 'none' }}
                >
                  + Nueva cita
                </Link>
              </div>
            ) : (
              <div>
                {todayAppts.map((appt, i) => {
                  const customer = customers?.find(c => c.id === appt.customer_id)
                  const service  = services?.find(s => s.id === appt.service_id)
                  const staffMember = staff?.find(s => s.id === appt.staff_id)
                  const start    = parseISO(appt.scheduled_at)
                  const end      = service ? addMinutes(start, service.duration_minutes) : null
                  const chip     = STATUS_CHIP_COLORS[appt.status] ?? STATUS_CHIP_COLORS.cancelada
                  const isLast   = i === todayAppts.length - 1

                  return (
                    <Link
                      key={appt.id}
                      href="/dashboard/agenda"
                      style={{
                        display: 'flex', alignItems: 'center', gap: 16,
                        padding: '14px 20px',
                        borderBottom: isLast ? 'none' : '1px solid var(--line-soft)',
                        textDecoration: 'none',
                        transition: 'background .15s',
                      }}
                    >
                      {/* Time */}
                      <div style={{ width: 52, textAlign: 'right', flexShrink: 0 }}>
                        <p style={{ fontFamily: 'var(--font-jetbrains)', fontSize: 13, fontWeight: 500, color: 'var(--fg)' }}>
                          {format(start, 'HH:mm')}
                        </p>
                        {end && (
                          <p className="t-meta" style={{ fontSize: 10 }}>
                            {format(end, 'HH:mm')}
                          </p>
                        )}
                      </div>
                      {/* Divider */}
                      <div style={{ width: 1, height: 32, background: 'var(--line)', flexShrink: 0 }} />
                      {/* Info */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <p style={{ fontSize: 14, fontWeight: 500, color: 'var(--fg)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {customer?.full_name ?? 'Sin nombre'}
                          </p>
                          {appt.source === 'public' && (
                            <span style={{ fontSize: 9, padding: '2px 6px', borderRadius: 999, background: 'var(--ds-accent-bg-2)', color: 'var(--ds-accent)', fontWeight: 500, letterSpacing: '.05em', textTransform: 'uppercase', flexShrink: 0 }}>
                              WEB
                            </span>
                          )}
                        </div>
                        <p className="t-meta" style={{ marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {service?.name ?? '—'}{staffMember ? ` · ${staffMember.full_name}` : ''}
                        </p>
                      </div>
                      {/* Status chip */}
                      <span style={{
                        display: 'inline-flex', alignItems: 'center', gap: 5,
                        height: 22, padding: '0 9px',
                        borderRadius: 999,
                        fontSize: 11, fontWeight: 500,
                        background: chip.bg, color: chip.color,
                        border: `1px solid ${chip.border}`,
                        flexShrink: 0,
                      }}>
                        <span style={{ width: 5, height: 5, borderRadius: 999, background: chip.color }} />
                        {STATUS_LABELS[appt.status] ?? appt.status}
                      </span>
                    </Link>
                  )
                })}
              </div>
            )}
          </div>

          {/* Right column: mini calendar + quick actions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <MiniCalendar
              monthLabel={format(now, 'MMMM yyyy', { locale: es })}
              apptsByDate={apptsByDate}
              statusColors={{
                pendiente: 'var(--warn)',
                confirmada: 'var(--ds-accent)',
                completada: 'var(--ok)',
                cancelada: 'var(--fg-faint)',
              }}
            />

            {/* Quick actions */}
            <div className="ds-card" style={{ padding: 16 }}>
              <p className="t-eyebrow" style={{ marginBottom: 10 }}>Acciones rápidas</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <QuickAction href="/dashboard/agenda" icon={<Plus size={13} style={{ color: 'var(--fg-2)' }} />} label="Nueva cita" hint="Agendar manualmente" />
                {pendientes > 0 && (
                  <QuickAction href="/dashboard/agenda" icon={<Globe size={13} style={{ color: 'var(--warn)' }} />} label="Ver solicitudes web" hint={`${pendientes} pendiente${pendientes !== 1 ? 's' : ''}`} hintColor="var(--warn)" />
                )}
                {activeModules.includes('ingresos') && (
                  <QuickAction href="/dashboard/ingresos" icon={<Wallet size={13} style={{ color: 'var(--fg-2)' }} />} label="Ver ingresos" hint="Resumen del día" />
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Módulos activos (cuando no hay agenda o complementario) */}
      {!agendaActiva && activeModules.length > 0 && (
        <div>
          <p className="t-eyebrow" style={{ marginBottom: 14 }}>Módulos activos</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
            {activeModules.map(key => (
              <Link
                key={key}
                href={MODULE_ROUTES[key]}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '14px 16px',
                  borderRadius: 14,
                  background: 'var(--surface-1)',
                  border: '1px solid var(--line)',
                  textDecoration: 'none',
                  color: 'var(--fg)',
                  transition: 'background .15s',
                }}
              >
                <span style={{ fontSize: 13, fontWeight: 500 }}>{MODULE_LABELS[key]}</span>
                <ArrowRight size={13} style={{ color: 'var(--fg-muted)' }} />
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function KpiCard({ label, value, hint, icon, iconBg, mono }: {
  label: string
  value: string | number
  hint: string
  icon: React.ReactNode
  iconBg: string
  mono?: boolean
}) {
  return (
    <div className="ds-card" style={{ padding: 18 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 10 }}>
        <p className="t-eyebrow">{label}</p>
        <div style={{ width: 28, height: 28, borderRadius: 8, background: iconBg, display: 'grid', placeItems: 'center' }}>
          {icon}
        </div>
      </div>
      <p style={{
        fontFamily: mono ? 'var(--font-jetbrains)' : 'var(--font-fraunces)',
        fontSize: 28,
        fontWeight: 600,
        lineHeight: 1,
        marginBottom: 6,
      }}>
        {value}
      </p>
      <p className="t-meta">{hint}</p>
    </div>
  )
}

function QuickAction({ href, icon, label, hint, hintColor }: {
  href: string
  icon: React.ReactNode
  label: string
  hint: string
  hintColor?: string
}) {
  return (
    <Link
      href={href}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '9px 12px',
        borderRadius: 8,
        background: 'var(--surface-1)',
        border: '1px solid var(--line)',
        textDecoration: 'none',
        transition: 'background .15s',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {icon}
        <span style={{ fontSize: 13, color: 'var(--fg)' }}>{label}</span>
      </div>
      <span className="t-meta" style={{ color: hintColor ?? 'var(--fg-muted)', fontSize: 11 }}>{hint}</span>
    </Link>
  )
}
