'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import {
  format, startOfWeek, addDays, isSameDay, parseISO, isToday, addMinutes,
  startOfMonth, endOfMonth, isSameMonth,
} from 'date-fns'
import { es } from 'date-fns/locale'
import {
  ChevronLeft, ChevronRight, Plus, CalendarDays, Globe,
  Clock, XCircle, Users2, AlignLeft, Rows3, LayoutGrid,
  Check, Users, Phone, CheckCircle2,
} from 'lucide-react'
import { AppointmentForm } from '@/components/tenant/AppointmentForm'
import { updateAppointmentStatus, deleteAppointment, cancelAndFillFromQueue, completeAppointmentWithPayment } from '@/lib/actions/appointments'
import { toast } from 'sonner'
import type { Database, AppointmentStatus, StaffRow } from '@/lib/supabase/types'
import { cn } from '@/lib/utils'

type Appointment = Pick<Database['public']['Tables']['appointments']['Row'],
  'id' | 'scheduled_at' | 'status' | 'notes' | 'reminder_sent' | 'customer_id' | 'service_id' | 'staff_id'>
type PublicAppointment = Pick<Database['public']['Tables']['appointments']['Row'],
  'id' | 'scheduled_at' | 'created_at' | 'status' | 'notes' | 'customer_id' | 'service_id' | 'staff_id'>
type Customer = Pick<Database['public']['Tables']['customers']['Row'], 'id' | 'full_name' | 'phone' | 'email'>
type Service  = Pick<Database['public']['Tables']['services']['Row'],  'id' | 'name' | 'duration_minutes' | 'price'>

/* ── Status config — usa CSS vars del tema ──────────────────────── */
const SC: Record<AppointmentStatus, { label: string; color: string; bg: string; badgeCls: string }> = {
  pendiente:  { label: 'Pendiente',  color: 'var(--warn)',       bg: 'var(--warn-bg)',        badgeCls: 'badge-pending'   },
  confirmada: { label: 'Confirmada', color: 'var(--accent)',     bg: 'var(--accent-subtle)',  badgeCls: 'badge-confirmed' },
  completada: { label: 'Completada', color: 'var(--ok)',         bg: 'var(--ok-bg)',          badgeCls: 'badge-done'      },
  cancelada:  { label: 'Cancelada',  color: 'var(--text-faint)', bg: 'var(--bg-elevated)',    badgeCls: 'badge-cancelled' },
}
const NEXT: Partial<Record<AppointmentStatus, AppointmentStatus>> = { pendiente: 'confirmada', confirmada: 'completada' }
type CalView   = 'dia' | 'semana' | 'mes'
type QueueEntry = { id: string; customer_name: string; phone: string | null; service_id: string | null; position: number; status: string; arrived_at: string }

interface Props {
  appointments: Appointment[]; publicAppointments: PublicAppointment[]
  customers: Customer[]; services: Service[]; staff: StaffRow[]; bookingMode: string
  staffServices?: { staff_id: string; service_id: string }[]
  tenantId?: string
  queueEntries?: QueueEntry[]
  openForm?: boolean
}
type CancelModal = { appt: Appointment; selectedQueueId: string | null }

export function AgendaView({ appointments, publicAppointments, customers, services, staff, staffServices = [], tenantId, bookingMode, queueEntries = [], openForm = false }: Props) {
  const router                      = useRouter()
  const [tab, setTab]               = useState<'citas' | 'web'>('citas')
  const [calView, setCalView]       = useState<CalView>('semana')
  const [date, setDate]             = useState(new Date())
  const [weekStart, setWeekStart]   = useState(startOfWeek(new Date(), { weekStartsOn: 1 }))
  const [monthStart, setMonthStart] = useState(startOfMonth(new Date()))
  const [showForm, setShowForm]     = useState(openForm)
  const [staffFilter, setStaffFilter] = useState<string>('todos')
  const [cancelModal, setCancelModal] = useState<CancelModal | null>(null)
  const [isCancelling, startCancel]   = useTransition()

  function openCancelModal(appt: Appointment) { setCancelModal({ appt, selectedQueueId: null }) }
  function closeCancelModal() { setCancelModal(null) }

  function confirmCancel(fillQueueId: string | null) {
    if (!cancelModal) return
    const { appt } = cancelModal
    startCancel(async () => {
      const r = await cancelAndFillFromQueue(appt.id, appt.scheduled_at, appt.service_id, appt.staff_id ?? null, fillQueueId)
      if (r?.error) { toast.error(r.error) } else {
        toast.success(fillQueueId ? 'Cita cancelada y horario asignado al cliente en espera' : 'Cita cancelada')
        closeCancelModal(); router.refresh()
      }
    })
  }

  const weekDays   = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const pendingWeb = publicAppointments.filter(a => a.status === 'pendiente').length
  const dayAppts   = appointments
    .filter(a => isSameDay(parseISO(a.scheduled_at), date) && (staffFilter === 'todos' || a.staff_id === staffFilter))
    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))

  function goToDay(d: Date) { setDate(d); setWeekStart(startOfWeek(d, { weekStartsOn: 1 })); setCalView('dia') }

  /* ─────────────────────────── RENDER ─────────────────────────── */
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* ── Modal de cancelación ────────────────────────────────── */}
      {cancelModal && (() => {
        const { appt, selectedQueueId } = cancelModal
        const cust = customers.find(c => c.id === appt.customer_id)
        const svc  = services.find(s => s.id === appt.service_id)
        const time = format(parseISO(appt.scheduled_at), 'HH:mm')
        return (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 20 }}
            onClick={e => { if (e.target === e.currentTarget) closeCancelModal() }}>
            <div style={{ background: 'var(--bg-surface)', borderRadius: 20, padding: '28px 24px', width: '100%', maxWidth: 440, boxShadow: 'var(--shadow-lg)' }}>
              <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 14 }}>Cancelar cita</p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 12, background: 'var(--bg-elevated)', marginBottom: 20 }}>
                <Clock style={{ width: 14, height: 14, color: 'var(--text-muted)', flexShrink: 0 }} />
                <div>
                  <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>{time} — {cust?.full_name ?? 'Cliente'}</p>
                  {svc && <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{svc.name} · {svc.duration_minutes} min</p>}
                </div>
              </div>

              {queueEntries.length > 0 ? (
                <div style={{ marginBottom: 20 }}>
                  <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Users style={{ width: 12, height: 12 }} /> Asignar este horario a:
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 200, overflowY: 'auto' }}>
                    {queueEntries.map(q => {
                      const qSvc = services.find(s => s.id === q.service_id)
                      const sel  = selectedQueueId === q.id
                      return (
                        <button key={q.id} type="button"
                          onClick={() => setCancelModal(m => m ? { ...m, selectedQueueId: sel ? null : q.id } : null)}
                          style={{ textAlign: 'left', padding: '10px 14px', borderRadius: 10, border: `1px solid ${sel ? 'var(--accent)' : 'var(--border-default)'}`, background: sel ? 'var(--accent-subtle)' : 'var(--bg-elevated)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, transition: 'all .15s' }}>
                          <div style={{ width: 22, height: 22, borderRadius: '50%', flexShrink: 0, background: sel ? 'var(--accent)' : 'transparent', border: `1.5px solid ${sel ? 'var(--accent)' : 'var(--border-default)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <span style={{ fontSize: 10, fontWeight: 800, color: sel ? 'var(--accent-fg)' : 'var(--text-muted)' }}>{q.position}</span>
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>{q.customer_name}</p>
                            <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>{qSvc?.name ?? 'Sin servicio'}{q.phone ? ` · ${q.phone}` : ''}</p>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 20, fontStyle: 'italic' }}>No hay clientes en espera en el turno digital.</p>
              )}

              <div style={{ display: 'flex', gap: 10 }}>
                <button type="button" onClick={closeCancelModal} style={{ flex: 1, height: 42, borderRadius: 10, border: '1px solid var(--border-default)', background: 'var(--bg-elevated)', color: 'var(--text-secondary)', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>Volver</button>
                {selectedQueueId ? (
                  <button type="button" onClick={() => confirmCancel(selectedQueueId)} disabled={isCancelling} style={{ flex: 2, height: 42, borderRadius: 10, border: 'none', background: 'var(--accent)', color: 'var(--accent-fg)', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', opacity: isCancelling ? .6 : 1 }}>
                    {isCancelling ? 'Procesando...' : 'Cancelar y asignar turno'}
                  </button>
                ) : (
                  <button type="button" onClick={() => confirmCancel(null)} disabled={isCancelling} style={{ flex: 2, height: 42, borderRadius: 10, border: 'none', background: 'var(--bad, #E8675A)', color: '#FFFFFF', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', opacity: isCancelling ? .6 : 1 }}>
                    {isCancelling ? 'Cancelando...' : 'Solo cancelar cita'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )
      })()}

      {/* ── Toolbar ─────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        {/* Tabs: Citas | Web */}
        <div style={{ display: 'flex', gap: 2, padding: 3, background: 'var(--bg-elevated)', borderRadius: 10, boxShadow: 'var(--shadow-sm)' }}>
          {(['citas', 'web'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', borderRadius: 8, border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: tab === t ? 600 : 400, background: tab === t ? 'var(--bg-surface)' : 'transparent', color: tab === t ? 'var(--text-primary)' : 'var(--text-muted)', boxShadow: tab === t ? 'var(--shadow-sm)' : 'none', transition: 'all .15s' }}>
              {t === 'citas' ? <CalendarDays style={{ width: 14, height: 14 }} /> : <Globe style={{ width: 14, height: 14 }} />}
              {t === 'citas' ? 'Citas' : 'Reservas web'}
              {t === 'web' && pendingWeb > 0 && (
                <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 16, height: 16, borderRadius: '50%', background: 'var(--warn)', color: 'var(--bg-primary)', fontSize: 9, fontWeight: 800 }}>
                  {pendingWeb > 9 ? '9+' : pendingWeb}
                </span>
              )}
            </button>
          ))}
        </div>

        {tab === 'citas' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {/* Vista switcher */}
            <div style={{ display: 'flex', gap: 2, padding: 3, background: 'var(--bg-elevated)', borderRadius: 10, boxShadow: 'var(--shadow-sm)' }}>
              {([
                { v: 'dia'    as CalView, icon: AlignLeft,  label: 'Día'    },
                { v: 'semana' as CalView, icon: Rows3,       label: 'Semana' },
                { v: 'mes'    as CalView, icon: LayoutGrid,  label: 'Mes'    },
              ]).map(({ v, icon: Icon, label }) => (
                <button key={v} onClick={() => setCalView(v)} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '6px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, fontWeight: calView === v ? 600 : 400, background: calView === v ? 'var(--bg-surface)' : 'transparent', color: calView === v ? 'var(--text-primary)' : 'var(--text-muted)', boxShadow: calView === v ? 'var(--shadow-sm)' : 'none', transition: 'all .15s' }}>
                  <Icon style={{ width: 13, height: 13 }} /> {label}
                </button>
              ))}
            </div>
            <button onClick={() => setShowForm(true)} className="btn-primary">
              <span style={{ width: 20, height: 20, borderRadius: '50%', background: 'rgba(0,0,0,.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Plus style={{ width: 12, height: 12 }} />
              </span>
              Nueva cita
            </button>
          </div>
        )}
      </div>

      {/* ── Tab: CITAS ──────────────────────────────────────────── */}
      {tab === 'citas' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

          {/* Filtro por empleado */}
          {staff.length > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Users2 style={{ width: 13, height: 13, color: 'var(--text-faint)', flexShrink: 0 }} />
              <div style={{ display: 'flex', gap: 2, padding: 3, background: 'var(--bg-elevated)', borderRadius: 10, flexWrap: 'wrap' }}>
                {['todos', ...staff.map(s => s.id)].map(id => {
                  const s     = staff.find(x => x.id === id)
                  const label = id === 'todos' ? 'Todos' : (s?.full_name.split(' ')[0] ?? id)
                  const sel   = staffFilter === id
                  return (
                    <button key={id} onClick={() => setStaffFilter(id)} style={{ padding: '5px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, fontWeight: sel ? 600 : 400, background: sel ? 'var(--bg-surface)' : 'transparent', color: sel ? 'var(--text-primary)' : 'var(--text-muted)', boxShadow: sel ? 'var(--shadow-sm)' : 'none', transition: 'all .15s' }}>
                      {label}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Formulario */}
          {showForm && (
            <AppointmentForm customers={customers} services={services} staff={staff}
              staffServices={staffServices} tenantId={tenantId}
              existingAppointments={appointments} defaultDate={date} onClose={() => setShowForm(false)} />
          )}

          {/* Vista mensual */}
          {calView === 'mes' && (
            <MonthView monthStart={monthStart} appointments={appointments}
              onSelectDate={goToDay}
              onPrev={() => setMonthStart(m => startOfMonth(addDays(m, -1)))}
              onNext={() => setMonthStart(m => startOfMonth(addDays(endOfMonth(m), 1)))} />
          )}

          {/* Vista semanal */}
          {calView === 'semana' && (
            <WeekView weekStart={weekStart} weekDays={weekDays} appointments={appointments}
              services={services} customers={customers} selectedDate={date}
              onSelectDate={goToDay}
              onPrev={() => setWeekStart(addDays(weekStart, -7))}
              onNext={() => setWeekStart(addDays(weekStart, 7))}
              onCancelClick={openCancelModal} />
          )}

          {/* Vista diaria */}
          {calView === 'dia' && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button onClick={() => setDate(addDays(date, -1))} className="btn-icon"><ChevronLeft style={{ width: 16, height: 16 }} /></button>
                <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', textTransform: 'capitalize', minWidth: 220, textAlign: 'center' }}>
                  {format(date, "EEEE d 'de' MMMM", { locale: es })}
                </span>
                <button onClick={() => setDate(addDays(date, 1))} className="btn-icon"><ChevronRight style={{ width: 16, height: 16 }} /></button>
                {!isToday(date) && <button onClick={() => setDate(new Date())} className="btn-ghost btn-sm">Hoy</button>}
              </div>
              <DayGrid date={date} appointments={dayAppts} customers={customers} services={services} staff={staff} />
            </>
          )}
        </div>
      )}

      {/* ── Tab: RESERVAS WEB ───────────────────────────────────── */}
      {tab === 'web' && (
        <WebView appointments={publicAppointments} customers={customers} services={services} staff={staff} />
      )}
    </div>
  )
}

/* ─── Month View ──────────────────────────────────────────────────── */
function MonthView({ monthStart, appointments, onSelectDate, onPrev, onNext }: {
  monthStart: Date; appointments: Appointment[]
  onSelectDate: (d: Date) => void; onPrev: () => void; onNext: () => void
}) {
  const calStart = startOfWeek(monthStart, { weekStartsOn: 1 })
  const calDays  = Array.from({ length: 42 }, (_, i) => addDays(calStart, i))

  return (
    <div className="surface" style={{ overflow: 'hidden' }}>
      {/* Header mes */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', borderBottom: '1px solid var(--border-subtle)' }}>
        <button onClick={onPrev} className="btn-icon"><ChevronLeft style={{ width: 15, height: 15 }} /></button>
        <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', textTransform: 'capitalize' }}>
          {format(monthStart, 'MMMM yyyy', { locale: es })}
        </p>
        <button onClick={onNext} className="btn-icon"><ChevronRight style={{ width: 15, height: 15 }} /></button>
      </div>

      {/* Días de semana */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', borderBottom: '1px solid var(--border-subtle)' }}>
        {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(d => (
          <div key={d} style={{ textAlign: 'center', fontSize: 11, fontWeight: 600, color: 'var(--text-faint)', padding: '8px 0', textTransform: 'uppercase', letterSpacing: '.06em' }}>{d}</div>
        ))}
      </div>

      {/* Días */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)' }}>
        {calDays.map((day, i) => {
          const inMonth  = isSameMonth(day, monthStart)
          const today    = isToday(day)
          const dayAppts = appointments.filter(a => isSameDay(parseISO(a.scheduled_at), day) && a.status !== 'cancelada')
          return (
            <button key={i} onClick={() => inMonth && onSelectDate(day)}
              style={{ minHeight: 76, padding: '8px', borderBottom: '1px solid var(--border-subtle)', borderRight: '1px solid var(--border-subtle)', textAlign: 'left', cursor: inMonth ? 'pointer' : 'default', background: 'transparent', opacity: inMonth ? 1 : .3, transition: 'background .12s' }}
              onMouseEnter={e => { if (inMonth) (e.currentTarget as HTMLElement).style.background = 'var(--bg-elevated)' }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, borderRadius: '50%', fontSize: 12, fontWeight: today ? 700 : 400, color: today ? 'var(--accent-fg)' : 'var(--text-muted)', background: today ? 'var(--accent)' : 'transparent', marginBottom: 4, boxShadow: today ? 'var(--shadow-accent)' : 'none' }}>
                {format(day, 'd')}
              </span>
              {dayAppts.slice(0, 2).map(a => (
                <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--text-muted)', borderRadius: 4, padding: '1px 4px', marginBottom: 2, background: 'var(--bg-elevated)' }}>
                  <span style={{ width: 5, height: 5, borderRadius: '50%', background: SC[a.status]?.color ?? 'var(--text-faint)', flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{format(parseISO(a.scheduled_at), 'HH:mm')}</span>
                </div>
              ))}
              {dayAppts.length > 2 && (
                <p style={{ fontSize: 10, color: 'var(--accent)', paddingLeft: 4 }}>+{dayAppts.length - 2} más</p>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/* ─── Week View ────────────────────────────────────────────────────── */
function WeekView({ weekStart, weekDays, appointments, services, customers, selectedDate, onSelectDate, onPrev, onNext, onCancelClick }: {
  weekStart: Date; weekDays: Date[]; appointments: Appointment[]
  services: Service[]; customers: Customer[]; selectedDate: Date
  onSelectDate: (d: Date) => void; onPrev: () => void; onNext: () => void
  onCancelClick: (appt: Appointment) => void
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Strip semanal */}
      <div className="surface" style={{ padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <button onClick={onPrev} className="btn-icon"><ChevronLeft style={{ width: 15, height: 15 }} /></button>
          <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)', textTransform: 'capitalize' }}>
            {format(weekStart, "d 'de' MMMM", { locale: es })} — {format(addDays(weekStart, 6), "d 'de' MMMM yyyy", { locale: es })}
          </p>
          <button onClick={onNext} className="btn-icon"><ChevronRight style={{ width: 15, height: 15 }} /></button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 4 }}>
          {weekDays.map(day => {
            const count  = appointments.filter(a => isSameDay(parseISO(a.scheduled_at), day) && a.status !== 'cancelada').length
            const active = isSameDay(day, selectedDate)
            const today  = isToday(day)
            return (
              <button key={day.toISOString()} onClick={() => onSelectDate(day)}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '10px 4px', borderRadius: 10, border: today && !active ? `1.5px solid var(--accent)` : '1.5px solid transparent', cursor: 'pointer', background: active ? 'var(--accent)' : 'transparent', transition: 'all .15s' }}
                onMouseEnter={e => { if (!active) (e.currentTarget as HTMLElement).style.background = 'var(--bg-elevated)' }}
                onMouseLeave={e => { if (!active) (e.currentTarget as HTMLElement).style.background = 'transparent' }}>
                <span style={{ fontSize: 10, fontWeight: 600, letterSpacing: '.06em', textTransform: 'uppercase', marginBottom: 4, color: active ? 'var(--accent-fg)' : today ? 'var(--accent)' : 'var(--text-faint)' }}>
                  {format(day, 'EEE', { locale: es })}
                </span>
                <span style={{ fontSize: 17, fontWeight: 700, color: active ? 'var(--accent-fg)' : 'var(--text-primary)', marginBottom: 4 }}>
                  {format(day, 'd')}
                </span>
                {count > 0 && (
                  <span style={{ fontSize: 10, fontWeight: 700, color: active ? 'var(--accent-fg)' : 'var(--accent)', opacity: active ? .8 : 1 }}>{count}</span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Lista de citas de la semana */}
      <div className="surface" style={{ overflow: 'hidden' }}>
        {weekDays.every(d => appointments.filter(a => isSameDay(parseISO(a.scheduled_at), d)).length === 0) ? (
          <div className="empty-state" style={{ padding: '48px 0' }}>
            <CalendarDays className="empty-icon" style={{ width: 32, height: 32 }} />
            <p className="empty-title">Sin citas esta semana</p>
          </div>
        ) : (
          weekDays.map(day => {
            const dayAppts = appointments
              .filter(a => isSameDay(parseISO(a.scheduled_at), day) && a.status !== 'cancelada')
              .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
            if (dayAppts.length === 0) return null
            return (
              <div key={day.toISOString()}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 20px', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
                  <span style={{ fontSize: 12, fontWeight: 600, textTransform: 'capitalize', color: isToday(day) ? 'var(--accent)' : 'var(--text-muted)' }}>
                    {format(day, "EEEE d 'de' MMMM", { locale: es })}
                  </span>
                  {isToday(day) && <span className="badge badge-confirmed" style={{ fontSize: 9 }}>Hoy</span>}
                </div>
                {dayAppts.map((a, i) => (
                  <AppointmentRow key={a.id} appt={a} customers={customers} services={services}
                    isLast={i === dayAppts.length - 1} onCancelClick={onCancelClick} />
                ))}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

/* ─── Day Grid ─────────────────────────────────────────────────────── */
const HOURS = Array.from({ length: 13 }, (_, i) => 8 + i)

function computeApptLayout(appts: { startMin: number; endMin: number }[]) {
  const n = appts.length
  if (n === 0) return []
  const order    = [...Array(n).keys()].sort((a, b) => appts[a].startMin - appts[b].startMin)
  const assigned = new Array<number>(n).fill(-1)
  const colEnds: number[] = []
  for (const i of order) {
    let col = 0
    while (col < colEnds.length && colEnds[col] > appts[i].startMin) col++
    assigned[i] = col
    if (col >= colEnds.length) colEnds.push(appts[i].endMin)
    else colEnds[col] = appts[i].endMin
  }
  return Array.from({ length: n }, (_, i) => {
    let maxCol = assigned[i]
    for (let j = 0; j < n; j++) {
      if (appts[i].startMin < appts[j].endMin && appts[j].startMin < appts[i].endMin)
        maxCol = Math.max(maxCol, assigned[j])
    }
    return { col: assigned[i], totalCols: maxCol + 1 }
  })
}

function DayGrid({ date, appointments, customers, services, staff }: {
  date: Date; appointments: Appointment[]; customers: Customer[]; services: Service[]; staff: StaffRow[]
}) {
  const SLOT_H = 68

  if (appointments.length === 0) {
    return (
      <div className="surface">
        <div className="empty-state" style={{ padding: '56px 0' }}>
          <CalendarDays className="empty-icon" style={{ width: 32, height: 32 }} />
          <p className="empty-title">Sin citas para este día</p>
          <p className="empty-hint">Usa "Nueva cita" para agregar una</p>
        </div>
      </div>
    )
  }

  const apptMeta = appointments.map(a => {
    const svc      = services.find(s => s.id === a.service_id)
    const start    = parseISO(a.scheduled_at)
    const startMin = start.getHours() * 60 + start.getMinutes()
    return { startMin, endMin: startMin + (svc?.duration_minutes ?? 30) }
  })
  const layout = computeApptLayout(apptMeta)

  return (
    <div className="surface" style={{ overflow: 'hidden' }}>
      <div style={{ display: 'flex', minHeight: HOURS.length * SLOT_H }}>
        {/* Gutter de horas */}
        <div style={{ width: 52, flexShrink: 0, borderRight: '1px solid var(--border-subtle)' }}>
          {HOURS.map(h => (
            <div key={h} style={{ height: SLOT_H, borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'flex-start', justifyContent: 'flex-end', padding: '6px 8px 0 0' }}>
              <span style={{ fontSize: 10, color: 'var(--text-faint)', fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>{String(h).padStart(2, '0')}:00</span>
            </div>
          ))}
        </div>

        {/* Timeline */}
        <div style={{ flex: 1, position: 'relative' }}>
          {HOURS.map(h => (
            <div key={h} style={{ height: SLOT_H, borderBottom: '1px solid var(--border-subtle)' }} />
          ))}

          {/* Línea "ahora" — usa el color de acento del tema */}
          {isToday(date) && (() => {
            const now = new Date()
            const top = ((now.getHours() - 8) + now.getMinutes() / 60) * SLOT_H
            if (top < 0 || top > HOURS.length * SLOT_H) return null
            return (
              <div style={{ position: 'absolute', left: 0, right: 0, top, zIndex: 10, pointerEvents: 'none', display: 'flex', alignItems: 'center' }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent)', marginLeft: -4, flexShrink: 0 }} />
                <div style={{ flex: 1, height: 1.5, background: 'var(--accent)', opacity: .6 }} />
              </div>
            )
          })()}

          {/* Bloques de citas */}
          {appointments.map((a, idx) => {
            const svc    = services.find(s => s.id === a.service_id)
            const cust   = customers.find(c => c.id === a.customer_id)
            const staffM = staff.find(s => s.id === a.staff_id)
            const start  = parseISO(a.scheduled_at)
            const dur    = svc?.duration_minutes ?? 30
            const topH   = (start.getHours() - 8) + start.getMinutes() / 60
            const top    = topH * SLOT_H
            const height = Math.max((dur / 60) * SLOT_H - 2, 26)
            const sc     = SC[a.status]
            const compact = height < 46

            const { col, totalCols } = layout[idx]
            const colW = 100 / totalCols

            return (
              <div key={a.id}
                style={{
                  position: 'absolute',
                  top: top + 1,
                  height,
                  left: `calc(${col * colW}% + 2px)`,
                  width: `calc(${colW}% - 4px)`,
                  background: sc.bg,
                  borderLeft: `2.5px solid ${sc.color}`,
                  borderRadius: '0 8px 8px 0',
                  padding: '4px 8px',
                  overflow: 'hidden',
                  cursor: 'default',
                }}>
                <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {format(start, 'HH:mm')} · {cust?.full_name ?? '—'}
                </p>
                {!compact && (
                  <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {svc?.name ?? '—'}{staffM ? ` · ${staffM.full_name.split(' ')[0]}` : ''}
                  </p>
                )}
                {!compact && (
                  <span className={`badge ${sc.badgeCls}`} style={{ fontSize: 9, marginTop: 3, display: 'inline-block' }}>{sc.label}</span>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/* ─── Appointment Row ──────────────────────────────────────────────── */
const PAY_OPTS = [
  { key: 'efectivo'      as const, label: 'Efectivo',     icon: '💵' },
  { key: 'tarjeta'       as const, label: 'Tarjeta',       icon: '💳' },
  { key: 'transferencia' as const, label: 'Transferencia', icon: '📱' },
]

function AppointmentRow({ appt, customers, services, isLast, onCancelClick }: {
  appt: Appointment; customers: Customer[]; services: Service[]; isLast: boolean
  onCancelClick: (appt: Appointment) => void
}) {
  const [isPending, startTransition] = useTransition()
  const [payStep,   setPayStep]      = useState(false)
  const [payMethod, setPayMethod]    = useState<'efectivo' | 'tarjeta' | 'transferencia' | null>(null)

  const cust  = customers.find(c => c.id === appt.customer_id)
  const svc   = services.find(s => s.id === appt.service_id)
  const sc    = SC[appt.status]
  const next  = NEXT[appt.status]
  const start = parseISO(appt.scheduled_at)
  const end   = svc ? addMinutes(start, svc.duration_minutes) : null
  const price = Number(svc?.price ?? 0)

  function advance() {
    if (!next) return
    if (next === 'completada') { setPayStep(true); return }
    startTransition(async () => {
      const r = await updateAppointmentStatus(appt.id, next)
      if (r?.error) toast.error(r.error)
      else toast.success(`Cita marcada como ${SC[next].label.toLowerCase()}`)
    })
  }

  function confirmPayment() {
    if (!payMethod) return
    startTransition(async () => {
      const r = await completeAppointmentWithPayment(appt.id, payMethod, price)
      if (r?.error) toast.error(r.error)
      else { toast.success('Cita completada e ingreso registrado'); setPayStep(false) }
    })
  }

  return (
    <div style={{ borderBottom: isLast ? 'none' : '1px solid var(--border-subtle)' }}>
      {/* Row principal */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '12px 20px', transition: 'background .12s' }}
        onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-elevated)' }}
        onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent' }}>

        {/* Hora */}
        <div style={{ width: 46, flexShrink: 0, textAlign: 'right' }}>
          <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>{format(start, 'HH:mm')}</p>
          {end && <p style={{ fontSize: 10, color: 'var(--text-faint)' }}>{format(end, 'HH:mm')}</p>}
        </div>

        {/* Dot de estado */}
        <div style={{ width: 6, height: 6, borderRadius: '50%', background: sc.color, flexShrink: 0 }} />

        {/* Info */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {cust?.full_name ?? '—'}
          </p>
          <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {svc?.name ?? '—'} · {svc?.duration_minutes} min
            {svc?.price ? ` · $${Number(svc.price).toLocaleString('es-MX')}` : ''}
          </p>
        </div>

        {/* Estado + acciones */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <span className={`badge ${sc.badgeCls}`}>{sc.label}</span>
          {next && !payStep && (
            <button onClick={advance} disabled={isPending} className="btn-ghost btn-sm" title={`Marcar como ${SC[next].label}`}>
              <Check style={{ width: 13, height: 13 }} />
            </button>
          )}
          {appt.status !== 'cancelada' && appt.status !== 'completada' && !payStep && (
            <button onClick={() => onCancelClick(appt)} disabled={isPending}
              className="btn-icon" style={{ color: 'var(--text-faint)' }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = 'var(--bad, #E8675A)' }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = 'var(--text-faint)' }}
              title="Cancelar">
              <XCircle style={{ width: 15, height: 15 }} />
            </button>
          )}
        </div>
      </div>

      {/* Panel de cobro */}
      {payStep && (
        <div style={{ padding: '14px 20px 16px', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Método de cobro</p>
            {price > 0 && <p style={{ fontSize: 15, fontWeight: 700, color: 'var(--accent)' }}>${price.toLocaleString('es-MX')}</p>}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8, marginBottom: 12 }}>
            {PAY_OPTS.map(opt => (
              <button key={opt.key} type="button" onClick={() => setPayMethod(opt.key)}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '10px 8px', borderRadius: 12, border: `1px solid ${payMethod === opt.key ? 'var(--accent)' : 'var(--border-default)'}`, background: payMethod === opt.key ? 'var(--accent-subtle)' : 'transparent', color: payMethod === opt.key ? 'var(--accent)' : 'var(--text-muted)', fontSize: 12, fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit', transition: 'all .15s' }}>
                <span style={{ fontSize: 18 }}>{opt.icon}</span>
                {opt.label}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => { setPayStep(false); setPayMethod(null) }} className="btn btn-ghost btn-sm" style={{ flex: 1 }}>Cancelar</button>
            <button onClick={confirmPayment} disabled={!payMethod || isPending}
              style={{ flex: 2, height: 36, borderRadius: 10, border: 'none', background: 'var(--ok)', color: '#fff', fontSize: 13, fontWeight: 700, cursor: payMethod && !isPending ? 'pointer' : 'not-allowed', fontFamily: 'inherit', opacity: !payMethod || isPending ? .5 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <CheckCircle2 style={{ width: 13, height: 13 }} />
              {isPending ? 'Registrando...' : 'Confirmar cobro'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/* ─── Web View ─────────────────────────────────────────────────────── */
function WebView({ appointments, customers, services, staff }: {
  appointments: PublicAppointment[]; customers: Customer[]; services: Service[]; staff: StaffRow[]
}) {
  const pending = appointments.filter(a => a.status === 'pendiente')
  const rest    = appointments.filter(a => a.status !== 'pendiente')

  if (appointments.length === 0) {
    return (
      <div className="surface">
        <div className="empty-state" style={{ padding: '56px 0' }}>
          <Globe className="empty-icon" style={{ width: 30, height: 30 }} />
          <p className="empty-title">Sin reservas web</p>
          <p className="empty-hint">Las solicitudes de clientes aparecerán aquí</p>
        </div>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {pending.length > 0 && (
        <div>
          <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 10 }}>
            Pendientes de aprobación ({pending.length})
          </p>
          <div className="surface" style={{ overflow: 'hidden' }}>
            {pending.map((a, i) => (
              <WebBookingRow key={a.id} appt={a} customers={customers} services={services}
                staff={staff} isLast={i === pending.length - 1} />
            ))}
          </div>
        </div>
      )}

      {rest.length > 0 && (
        <div>
          <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 10 }}>Historial</p>
          <div className="surface" style={{ overflow: 'hidden' }}>
            {rest.map((a, i) => (
              <WebBookingRow key={a.id} appt={a} customers={customers} services={services}
                staff={staff} isLast={i === rest.length - 1} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function WebBookingRow({ appt, customers, services, staff, isLast }: {
  appt: PublicAppointment; customers: Customer[]; services: Service[]; staff: StaffRow[]; isLast: boolean
}) {
  const [isPending, startTransition] = useTransition()
  const cust   = customers.find(c => c.id === appt.customer_id)
  const svc    = services.find(s => s.id === appt.service_id)
  const staffM = staff.find(s => s.id === appt.staff_id)
  const sc     = SC[appt.status as AppointmentStatus]
  const start  = parseISO(appt.scheduled_at)

  function approve() {
    startTransition(async () => {
      const r = await updateAppointmentStatus(appt.id, 'confirmada')
      if (r?.error) toast.error(r.error)
      else toast.success('Reserva aprobada')
    })
  }

  function reject() {
    if (!confirm('¿Rechazar esta solicitud?')) return
    startTransition(async () => {
      const r = await updateAppointmentStatus(appt.id, 'cancelada')
      if (r?.error) toast.error(r.error)
      else toast.success('Solicitud rechazada')
    })
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 20px', borderBottom: isLast ? 'none' : '1px solid var(--border-subtle)', transition: 'background .12s' }}
      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-elevated)' }}
      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
          <p style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-primary)' }}>{cust?.full_name ?? '—'}</p>
          <span className="badge badge-web">Web</span>
          <span className={`badge ${sc?.badgeCls ?? 'badge-cancelled'}`}>{sc?.label ?? appt.status}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 12, color: 'var(--text-muted)' }}>
          <span>{svc?.name ?? '—'}</span>
          <span>·</span>
          <span style={{ textTransform: 'capitalize' }}>{format(start, "EEEE d 'de' MMMM 'a las' HH:mm", { locale: es })}</span>
          {staffM && <><span>·</span><span>{staffM.full_name}</span></>}
          {cust?.phone && (
            <a href={`tel:${cust.phone}`} style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--accent)', textDecoration: 'none' }}>
              <Phone style={{ width: 11, height: 11 }} /> {cust.phone}
            </a>
          )}
        </div>
      </div>
      {appt.status === 'pendiente' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <button onClick={approve} disabled={isPending} className="btn-primary btn-sm">
            <CheckCircle2 style={{ width: 13, height: 13 }} /> Aprobar
          </button>
          <button onClick={reject} disabled={isPending} className="btn-danger btn-sm">
            <XCircle style={{ width: 13, height: 13 }} /> Rechazar
          </button>
        </div>
      )}
    </div>
  )
}
