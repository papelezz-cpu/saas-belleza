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
  Clock, XCircle, Users2, AlignLeft, Rows3, LayoutGrid, Check, Users,
  Phone, CheckCircle2,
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

const SC: Record<AppointmentStatus, { label: string; dot: string; badgeCls: string }> = {
  pendiente:  { label: 'Pendiente',  dot: 'bg-amber-400',   badgeCls: 'badge-pending' },
  confirmada: { label: 'Confirmada', dot: 'bg-violet-400',  badgeCls: 'badge-confirmed' },
  completada: { label: 'Completada', dot: 'bg-emerald-400', badgeCls: 'badge-done' },
  cancelada:  { label: 'Cancelada',  dot: 'bg-zinc-600',    badgeCls: 'badge-cancelled' },
}
const NEXT: Partial<Record<AppointmentStatus, AppointmentStatus>> = { pendiente: 'confirmada', confirmada: 'completada' }

type CalView = 'dia' | 'semana' | 'mes'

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
  const router                    = useRouter()
  const [tab, setTab]             = useState<'citas' | 'web'>('citas')
  const [calView, setCalView]     = useState<CalView>('semana')
  const [date, setDate]           = useState(new Date())
  const [weekStart, setWeekStart] = useState(startOfWeek(new Date(), { weekStartsOn: 1 }))
  const [monthStart, setMonthStart] = useState(startOfMonth(new Date()))
  const [showForm, setShowForm]   = useState(openForm)
  const [staffFilter, setStaffFilter] = useState<string>('todos')
  const [cancelModal, setCancelModal] = useState<CancelModal | null>(null)
  const [isCancelling, startCancel]   = useTransition()

  function openCancelModal(appt: Appointment) {
    setCancelModal({ appt, selectedQueueId: null })
  }

  function closeCancelModal() {
    setCancelModal(null)
  }

  function confirmCancel(fillQueueId: string | null) {
    if (!cancelModal) return
    const { appt } = cancelModal
    startCancel(async () => {
      const r = await cancelAndFillFromQueue(
        appt.id, appt.scheduled_at, appt.service_id, appt.staff_id ?? null, fillQueueId,
      )
      if (r?.error) {
        toast.error(r.error)
      } else {
        toast.success(fillQueueId ? 'Cita cancelada y horario asignado al cliente en espera' : 'Cita cancelada')
        closeCancelModal()
        router.refresh()
      }
    })
  }

  const weekDays    = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const pendingWeb  = publicAppointments.filter(a => a.status === 'pendiente').length
  const dayAppts    = appointments
    .filter(a => isSameDay(parseISO(a.scheduled_at), date) && (staffFilter === 'todos' || a.staff_id === staffFilter))
    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))

  function goToDay(d: Date) { setDate(d); setWeekStart(startOfWeek(d, { weekStartsOn: 1 })); setCalView('dia') }

  return (
    <div className="space-y-4">

      {/* ── Modal de cancelación ─────────────────────────────── */}
      {cancelModal && (() => {
        const { appt, selectedQueueId } = cancelModal
        const cust = customers.find(c => c.id === appt.customer_id)
        const svc  = services.find(s => s.id === appt.service_id)
        const time = format(parseISO(appt.scheduled_at), 'HH:mm')
        const compatible = queueEntries.filter(q =>
          !q.service_id || !appt.service_id || q.service_id === appt.service_id
        )
        return (
          <div style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,.75)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 9999, padding: 20,
          }} onClick={e => { if (e.target === e.currentTarget) closeCancelModal() }}>
            <div style={{
              background: 'var(--bg-surface)', borderRadius: 18, padding: '28px 24px',
              width: '100%', maxWidth: 440,
              border: '1px solid var(--border-subtle)',
              boxShadow: '0 24px 64px rgba(0,0,0,.6)',
            }}>
              {/* Header */}
              <div style={{ marginBottom: 20 }}>
                <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>
                  Cancelar cita
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', borderRadius: 10, background: 'var(--bg-elevated)' }}>
                  <Clock style={{ width: 14, height: 14, color: 'var(--text-muted)', flexShrink: 0 }} />
                  <div>
                    <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>
                      {time} — {cust?.full_name ?? 'Cliente'}
                    </p>
                    {svc && <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{svc.name} · {svc.duration_minutes} min</p>}
                  </div>
                </div>
              </div>

              {/* Queue options */}
              {queueEntries.length > 0 ? (
                <div style={{ marginBottom: 20 }}>
                  <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 10 }}>
                    <Users style={{ width: 12, height: 12, display: 'inline', marginRight: 5 }} />
                    Clientes en espera — asignar este horario:
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 200, overflowY: 'auto' }}>
                    {queueEntries.map(q => {
                      const qSvc = services.find(s => s.id === q.service_id)
                      const sel  = selectedQueueId === q.id
                      return (
                        <button key={q.id} type="button"
                          onClick={() => setCancelModal(m => m ? { ...m, selectedQueueId: sel ? null : q.id } : null)}
                          style={{
                            textAlign: 'left', padding: '10px 14px', borderRadius: 10,
                            border: `1px solid ${sel ? 'var(--gold)' : 'var(--border-default)'}`,
                            background: sel ? 'var(--gold-surface)' : 'var(--bg-elevated)',
                            cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10,
                            transition: 'all .15s',
                          }}
                        >
                          <div style={{
                            width: 22, height: 22, borderRadius: '50%', flexShrink: 0,
                            background: sel ? 'var(--gold)' : 'var(--bg-surface)',
                            border: `1.5px solid ${sel ? 'var(--gold)' : 'var(--border-default)'}`,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                          }}>
                            <span style={{ fontSize: 10, fontWeight: 800, color: sel ? 'var(--gold-fg)' : 'var(--text-muted)' }}>
                              {q.position}
                            </span>
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>
                              {q.customer_name}
                            </p>
                            <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {qSvc?.name ?? 'Sin servicio especificado'}
                              {q.phone ? ` · ${q.phone}` : ''}
                            </p>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 20, fontStyle: 'italic' }}>
                  No hay clientes en espera en el turno digital.
                </p>
              )}

              {/* Actions */}
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="button" onClick={closeCancelModal}
                  style={{
                    flex: 1, height: 42, borderRadius: 10, border: '1px solid var(--border-default)',
                    background: 'var(--bg-elevated)', color: 'var(--text-secondary)',
                    fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
                  }}>
                  Volver
                </button>
                {selectedQueueId ? (
                  <button type="button" onClick={() => confirmCancel(selectedQueueId)} disabled={isCancelling}
                    style={{
                      flex: 2, height: 42, borderRadius: 10, border: 'none',
                      background: 'var(--gold)', color: 'var(--gold-fg)',
                      fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                      opacity: isCancelling ? .6 : 1,
                    }}>
                    {isCancelling ? 'Procesando...' : 'Cancelar y asignar turno'}
                  </button>
                ) : (
                  <button type="button" onClick={() => confirmCancel(null)} disabled={isCancelling}
                    style={{
                      flex: 2, height: 42, borderRadius: 10, border: 'none',
                      background: '#EF4444', color: '#FFFFFF',
                      fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit',
                      opacity: isCancelling ? .6 : 1,
                    }}>
                    {isCancelling ? 'Cancelando...' : 'Solo cancelar cita'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )
      })()}

      {/* ── Toolbar ─────────────────────────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-1 bg-[#27272a] rounded-lg p-1">
          {(['citas', 'web'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors',
                tab === t ? 'bg-[#09090b] text-white shadow-sm' : 'text-[#71717a] hover:text-white'
              )}>
              {t === 'citas' ? <CalendarDays className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
              {t === 'citas' ? 'Citas' : 'Reservas web'}
              {t === 'web' && pendingWeb > 0 && (
                <span className="flex items-center justify-center w-4 h-4 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                  {pendingWeb > 9 ? '9+' : pendingWeb}
                </span>
              )}
            </button>
          ))}
        </div>

        {tab === 'citas' && (
          <div className="flex items-center gap-2">
            {/* View toggle */}
            <div className="flex items-center gap-1 bg-[#27272a] rounded-lg p-1">
              {([
                { v: 'dia' as CalView,    icon: AlignLeft,  label: 'Día' },
                { v: 'semana' as CalView, icon: Rows3,       label: 'Semana' },
                { v: 'mes' as CalView,    icon: LayoutGrid,  label: 'Mes' },
              ]).map(({ v, icon: Icon, label }) => (
                <button key={v} onClick={() => setCalView(v)} title={label}
                  className={cn(
                    'flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors',
                    calView === v ? 'bg-[#09090b] text-white' : 'text-[#71717a] hover:text-white'
                  )}>
                  <Icon className="w-3.5 h-3.5" /> {label}
                </button>
              ))}
            </div>
            <button onClick={() => setShowForm(true)} className="btn-primary">
              <span style={{
                width: 20, height: 20, borderRadius: '50%',
                background: 'rgba(0,0,0,.18)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              }}>
                <Plus style={{ width: 12, height: 12 }} />
              </span>
              Nueva cita
            </button>
          </div>
        )}
      </div>

      {/* ── Tab: CITAS ──────────────────────────────────────── */}
      {tab === 'citas' && (
        <div className="space-y-4">

          {/* Staff filter */}
          {staff.length > 1 && (
            <div className="flex items-center gap-2 flex-wrap">
              <Users2 className="w-3.5 h-3.5 text-[#52525b] shrink-0" />
              <div className="flex gap-1 p-1 bg-[#27272a] rounded-lg flex-wrap">
                {['todos', ...staff.map(s => s.id)].map(id => {
                  const s = staff.find(x => x.id === id)
                  const label = id === 'todos' ? 'Todos' : s?.full_name.split(' ')[0] ?? id
                  return (
                    <button key={id} onClick={() => setStaffFilter(id)}
                      className={cn(
                        'px-2.5 py-1 rounded-md text-xs font-medium transition-colors',
                        staffFilter === id ? 'bg-[#09090b] text-white' : 'text-[#71717a] hover:text-white'
                      )}>
                      {label}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Form */}
          {showForm && (
            <AppointmentForm customers={customers} services={services} staff={staff}
              staffServices={staffServices} tenantId={tenantId}
              existingAppointments={appointments} defaultDate={date} onClose={() => setShowForm(false)} />
          )}

          {/* ── Vista mensual ── */}
          {calView === 'mes' && (
            <MonthView
              monthStart={monthStart} appointments={appointments}
              onSelectDate={goToDay}
              onPrev={() => setMonthStart(m => startOfMonth(addDays(m, -1)))}
              onNext={() => setMonthStart(m => startOfMonth(addDays(endOfMonth(m), 1)))}
            />
          )}

          {/* ── Vista semanal ── */}
          {calView === 'semana' && (
            <WeekView
              weekStart={weekStart} weekDays={weekDays} appointments={appointments}
              services={services} customers={customers} selectedDate={date}
              onSelectDate={goToDay}
              onPrev={() => setWeekStart(addDays(weekStart, -7))}
              onNext={() => setWeekStart(addDays(weekStart, 7))}
              onCancelClick={openCancelModal}
            />
          )}

          {/* ── Vista diaria ── */}
          {calView === 'dia' && (
            <>
              <div className="flex items-center gap-2">
                <button onClick={() => setDate(addDays(date, -1))} className="btn-icon">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-sm font-medium text-white capitalize min-w-[200px] text-center">
                  {format(date, "EEEE d 'de' MMMM", { locale: es })}
                </span>
                <button onClick={() => setDate(addDays(date, 1))} className="btn-icon">
                  <ChevronRight className="w-4 h-4" />
                </button>
                {!isToday(date) && (
                  <button onClick={() => setDate(new Date())} className="btn-ghost btn-sm">Hoy</button>
                )}
              </div>
              <DayGrid date={date} appointments={dayAppts} customers={customers} services={services} staff={staff} />
            </>
          )}
        </div>
      )}

      {/* ── Tab: RESERVAS WEB ───────────────────────────────── */}
      {tab === 'web' && (
        <WebView appointments={publicAppointments} customers={customers} services={services} staff={staff} />
      )}
    </div>
  )
}

/* ─── Month View ──────────────────────────────────────────────── */
function MonthView({ monthStart, appointments, onSelectDate, onPrev, onNext }: {
  monthStart: Date; appointments: Appointment[]
  onSelectDate: (d: Date) => void; onPrev: () => void; onNext: () => void
}) {
  const calStart = startOfWeek(monthStart, { weekStartsOn: 1 })
  const calDays  = Array.from({ length: 42 }, (_, i) => addDays(calStart, i))

  return (
    <div className="ui-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#27272a]">
        <button onClick={onPrev} className="btn-icon"><ChevronLeft className="w-4 h-4" /></button>
        <p className="text-sm font-semibold text-white capitalize">
          {format(monthStart, 'MMMM yyyy', { locale: es })}
        </p>
        <button onClick={onNext} className="btn-icon"><ChevronRight className="w-4 h-4" /></button>
      </div>
      {/* Days of week */}
      <div className="grid grid-cols-7 border-b border-[#27272a]">
        {['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(d => (
          <div key={d} className="text-center text-[11px] text-[#52525b] font-medium py-2">{d}</div>
        ))}
      </div>
      {/* Days */}
      <div className="grid grid-cols-7">
        {calDays.map((day, i) => {
          const inMonth  = isSameMonth(day, monthStart)
          const today    = isToday(day)
          const dayAppts = appointments.filter(a => isSameDay(parseISO(a.scheduled_at), day) && a.status !== 'cancelada')
          return (
            <button key={i} onClick={() => inMonth && onSelectDate(day)}
              className={cn(
                'min-h-[72px] p-1.5 border-b border-r border-[#27272a] text-left transition-colors',
                inMonth ? 'hover:bg-[#27272a]/50 cursor-pointer' : 'cursor-default',
                !inMonth && 'opacity-30'
              )}>
              <span className={cn(
                'inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-medium mb-1',
                today ? 'bg-violet-600 text-white' : 'text-[#a1a1aa]'
              )}>{format(day, 'd')}</span>
              {dayAppts.slice(0, 2).map(a => {
                const svc = null
                const dot = SC[a.status]?.dot ?? 'bg-zinc-600'
                return (
                  <div key={a.id} className={`flex items-center gap-1 text-[10px] rounded px-1 py-0.5 mb-0.5 bg-[#27272a]`}>
                    <span className={`w-1 h-1 rounded-full shrink-0 ${dot}`} />
                    <span className="truncate text-[#a1a1aa]">{format(parseISO(a.scheduled_at), 'HH:mm')}</span>
                  </div>
                )
              })}
              {dayAppts.length > 2 && (
                <p className="text-[10px] text-[#52525b] px-1">+{dayAppts.length - 2} más</p>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/* ─── Week View ───────────────────────────────────────────────── */
function WeekView({ weekStart, weekDays, appointments, services, customers, selectedDate, onSelectDate, onPrev, onNext, onCancelClick }: {
  weekStart: Date; weekDays: Date[]; appointments: Appointment[]
  services: Service[]; customers: Customer[]; selectedDate: Date
  onSelectDate: (d: Date) => void; onPrev: () => void; onNext: () => void
  onCancelClick: (appt: Appointment) => void
}) {
  return (
    <div className="space-y-3">
      {/* Week header */}
      <div className="ui-card p-3">
        <div className="flex items-center justify-between mb-3">
          <button onClick={onPrev} className="btn-icon"><ChevronLeft className="w-4 h-4" /></button>
          <p className="text-sm font-medium text-white capitalize">
            {format(weekStart, "d 'de' MMMM", { locale: es })} – {format(addDays(weekStart, 6), "d 'de' MMMM yyyy", { locale: es })}
          </p>
          <button onClick={onNext} className="btn-icon"><ChevronRight className="w-4 h-4" /></button>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {weekDays.map(day => {
            const count  = appointments.filter(a => isSameDay(parseISO(a.scheduled_at), day) && a.status !== 'cancelada').length
            const active = isSameDay(day, selectedDate)
            const today  = isToday(day)
            return (
              <button key={day.toISOString()} onClick={() => onSelectDate(day)}
                className={cn(
                  'flex flex-col items-center py-2.5 rounded-lg transition-colors',
                  active ? 'bg-violet-600 text-white' : today ? 'bg-[#27272a] text-violet-400' : 'hover:bg-[#27272a] text-[#a1a1aa]'
                )}>
                <span className="text-[10px] font-medium uppercase mb-1">{format(day, 'EEE', { locale: es })}</span>
                <span className="text-sm font-bold">{format(day, 'd')}</span>
                {count > 0 && (
                  <span className={cn('text-[10px] font-semibold mt-1', active ? 'text-violet-200' : 'text-violet-400')}>
                    {count}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* List of week appointments */}
      <div className="ui-card overflow-hidden">
        {weekDays.every(day => appointments.filter(a => isSameDay(parseISO(a.scheduled_at), day)).length === 0) ? (
          <div className="empty-state py-10">
            <CalendarDays className="empty-icon w-8 h-8" />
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
                <div className="flex items-center gap-2 px-4 py-2 border-b border-[#27272a] bg-[#18181b]/50">
                  <span className={cn('text-xs font-semibold capitalize', isToday(day) ? 'text-violet-400' : 'text-[#71717a]')}>
                    {format(day, "EEEE d 'de' MMMM", { locale: es })}
                  </span>
                  {isToday(day) && <span className="badge badge-confirmed text-[10px]">Hoy</span>}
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

/* ─── Day Grid helpers ────────────────────────────────────────── */
const HOURS = Array.from({ length: 13 }, (_, i) => 8 + i) // 8–20

/** Asigna columna a cada cita para evitar solapamiento visual */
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

/* ─── Day Grid ────────────────────────────────────────────────── */
function DayGrid({ date, appointments, customers, services, staff }: {
  date: Date; appointments: Appointment[]; customers: Customer[]; services: Service[]; staff: StaffRow[]
}) {
  const SLOT_H = 64 // px per hour

  if (appointments.length === 0) {
    return (
      <div className="ui-card">
        <div className="empty-state py-12">
          <CalendarDays className="empty-icon w-9 h-9" />
          <p className="empty-title">Sin citas para este día</p>
          <p className="empty-hint">Usa "Nueva cita" para agregar una</p>
        </div>
      </div>
    )
  }

  // Pre-compute layout para evitar solapamiento visual
  const apptMeta = appointments.map(a => {
    const svc   = services.find(s => s.id === a.service_id)
    const start = parseISO(a.scheduled_at)
    const startMin = start.getHours() * 60 + start.getMinutes()
    const dur   = svc?.duration_minutes ?? 30
    return { startMin, endMin: startMin + dur }
  })
  const layout = computeApptLayout(apptMeta)

  return (
    <div className="ui-card overflow-hidden">
      <div className="flex" style={{ minHeight: HOURS.length * SLOT_H }}>
        {/* Hour gutter */}
        <div className="w-14 shrink-0 border-r border-[#27272a]">
          {HOURS.map(h => (
            <div key={h} style={{ height: SLOT_H }} className="border-b border-[#27272a] flex items-start justify-end pr-2 pt-1">
              <span className="text-[10px] text-[#52525b] font-medium tabular-nums">{String(h).padStart(2,'0')}:00</span>
            </div>
          ))}
        </div>

        {/* Timeline */}
        <div className="flex-1 relative">
          {HOURS.map(h => (
            <div key={h} style={{ height: SLOT_H }} className="border-b border-[#27272a]" />
          ))}

          {/* Now line */}
          {isToday(date) && (() => {
            const now = new Date()
            const top = ((now.getHours() - 8) + now.getMinutes() / 60) * SLOT_H
            if (top < 0 || top > HOURS.length * SLOT_H) return null
            return (
              <div className="absolute left-0 right-0 z-10 pointer-events-none" style={{ top }}>
                <div className="relative flex items-center">
                  <div className="w-2 h-2 rounded-full bg-red-500 -ml-1" />
                  <div className="flex-1 h-px bg-red-500" />
                </div>
              </div>
            )
          })()}

          {/* Appointments — posicionados en columnas para evitar solapamiento */}
          {appointments.map((a, idx) => {
            const svc    = services.find(s => s.id === a.service_id)
            const cust   = customers.find(c => c.id === a.customer_id)
            const staffM = staff.find(s => s.id === a.staff_id)
            const start  = parseISO(a.scheduled_at)
            const dur    = svc?.duration_minutes ?? 30
            const topH   = (start.getHours() - 8) + start.getMinutes() / 60
            const top    = topH * SLOT_H
            const height = Math.max((dur / 60) * SLOT_H - 2, 24)
            const sc     = SC[a.status]
            const compact = height < 44

            const { col, totalCols } = layout[idx]
            const colW = 100 / totalCols
            const leftPct  = col * colW
            const widthPct = colW

            const bgMap: Record<AppointmentStatus, string> = {
              pendiente:  'bg-amber-500/8 border-l-amber-400',
              confirmada: 'bg-violet-500/8 border-l-violet-400',
              completada: 'bg-emerald-500/8 border-l-emerald-400',
              cancelada:  'bg-zinc-500/8 border-l-zinc-500',
            }
            const bg = bgMap[a.status] ?? 'bg-zinc-500/8 border-l-zinc-500'

            return (
              <div key={a.id}
                className={cn('absolute rounded-r-lg overflow-hidden border-l-2 border-[#27272a] px-2 cursor-default', bg)}
                style={{
                  top: top + 1, height,
                  left: `calc(${leftPct}% + 2px)`,
                  width: `calc(${widthPct}% - 4px)`,
                }}
              >
                <div className="flex items-start justify-between gap-1 h-full py-1">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-white truncate leading-tight">
                      {format(start, 'HH:mm')} {cust?.full_name ?? '—'}
                    </p>
                    {!compact && (
                      <p className="text-[10px] text-[#71717a] truncate">
                        {svc?.name ?? '—'}{staffM ? ` · ${staffM.full_name.split(' ')[0]}` : ''}
                      </p>
                    )}
                  </div>
                  <span className={`badge ${sc.badgeCls} text-[9px] h-4 shrink-0`}>{sc.label}</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/* ─── Appointment Row ─────────────────────────────────────────── */
const PAY_OPTS = [
  { key: 'efectivo'      as const, label: 'Efectivo',      icon: '💵' },
  { key: 'tarjeta'       as const, label: 'Tarjeta',        icon: '💳' },
  { key: 'transferencia' as const, label: 'Transferencia',  icon: '📱' },
]

function AppointmentRow({ appt, customers, services, isLast, onCancelClick }: {
  appt: Appointment; customers: Customer[]; services: Service[]; isLast: boolean
  onCancelClick: (appt: Appointment) => void
}) {
  const [isPending, startTransition] = useTransition()
  const [payStep,   setPayStep]      = useState(false)
  const [payMethod, setPayMethod]    = useState<'efectivo'|'tarjeta'|'transferencia'|null>(null)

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
    <div className={cn(!isLast && 'border-b border-[#27272a]')}>
      <div className="flex items-center gap-4 px-4 py-3 hover:bg-[#18181b]/50 transition-colors">
        {/* Time */}
        <div className="w-14 shrink-0 text-right">
          <p className="text-sm font-bold text-white tabular-nums">{format(start, 'HH:mm')}</p>
          {end && <p className="text-[10px] text-[#52525b]">{format(end, 'HH:mm')}</p>}
        </div>
        {/* Dot */}
        <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${sc.dot}`} />
        {/* Info */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-white truncate">{cust?.full_name ?? '—'}</p>
          <p className="text-xs text-[#71717a] truncate mt-0.5">
            {svc?.name ?? '—'} · {svc?.duration_minutes} min
            {svc?.price ? ` · $${Number(svc.price).toLocaleString('es-MX')}` : ''}
          </p>
        </div>
        {/* Status + Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <span className={`badge ${sc.badgeCls}`}>{sc.label}</span>
          {next && !payStep && (
            <button onClick={advance} disabled={isPending}
              className="btn-ghost btn-sm" title={`Marcar como ${SC[next].label}`}>
              <Check className="w-3 h-3" />
            </button>
          )}
          {appt.status !== 'cancelada' && appt.status !== 'completada' && !payStep && (
            <button onClick={() => onCancelClick(appt)} disabled={isPending}
              className="btn-icon text-[#52525b] hover:text-red-400" title="Cancelar">
              <XCircle className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Panel de pago */}
      {payStep && (
        <div className="px-4 pb-4 border-t border-[#27272a] pt-3">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-semibold text-[#71717a] uppercase tracking-wider">Método de pago</p>
            {price > 0 && (
              <p className="text-sm font-bold" style={{ color: 'var(--gold)' }}>
                ${price.toLocaleString('es-MX')}
              </p>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2 mb-3">
            {PAY_OPTS.map(opt => (
              <button key={opt.key} type="button" onClick={() => setPayMethod(opt.key)}
                className={cn(
                  'flex flex-col items-center gap-1 p-2.5 rounded-xl border text-xs font-medium transition-all cursor-pointer',
                  payMethod === opt.key
                    ? 'border-violet-500/50 bg-violet-500/10 text-violet-300'
                    : 'border-white/10 text-[#71717a] hover:border-white/20'
                )}>
                <span className="text-base">{opt.icon}</span>
                {opt.label}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button onClick={() => { setPayStep(false); setPayMethod(null) }}
              className="btn btn-ghost btn-sm flex-1">Cancelar</button>
            <button onClick={confirmPayment} disabled={!payMethod || isPending}
              className="btn btn-sm flex-1"
              style={{ background: 'var(--ok)', color: '#fff', fontWeight: 600 }}>
              <CheckCircle2 className="w-3 h-3" />
              {isPending ? 'Registrando...' : 'Confirmar cobro'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/* ─── Web View ────────────────────────────────────────────────── */
function WebView({ appointments, customers, services, staff }: {
  appointments: PublicAppointment[]; customers: Customer[]; services: Service[]; staff: StaffRow[]
}) {
  const pending   = appointments.filter(a => a.status === 'pendiente')
  const rest      = appointments.filter(a => a.status !== 'pendiente')

  if (appointments.length === 0) {
    return (
      <div className="ui-card">
        <div className="empty-state py-12">
          <Globe className="empty-icon w-8 h-8" />
          <p className="empty-title">Sin reservas web</p>
          <p className="empty-hint">Las solicitudes de clientes aparecerán aquí</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {pending.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-[#52525b] uppercase tracking-wider mb-2">
            Pendientes de aprobación ({pending.length})
          </p>
          <div className="ui-card overflow-hidden">
            {pending.map((a, i) => (
              <WebBookingRow key={a.id} appt={a} customers={customers} services={services}
                staff={staff} isLast={i === pending.length - 1} />
            ))}
          </div>
        </div>
      )}

      {rest.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-[#52525b] uppercase tracking-wider mb-2">Historial</p>
          <div className="ui-card overflow-hidden">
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
  const cust  = customers.find(c => c.id === appt.customer_id)
  const svc   = services.find(s => s.id === appt.service_id)
  const staffM = staff.find(s => s.id === appt.staff_id)
  const sc    = SC[appt.status as AppointmentStatus]
  const start = parseISO(appt.scheduled_at)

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
    <div className={cn('flex items-center gap-4 px-4 py-3.5 hover:bg-[#18181b]/50 transition-colors', !isLast && 'border-b border-[#27272a]')}>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm font-medium text-white">{cust?.full_name ?? '—'}</p>
          <span className="badge badge-web">Web</span>
          <span className={`badge ${sc?.badgeCls ?? 'badge-cancelled'}`}>{sc?.label ?? appt.status}</span>
        </div>
        <div className="flex items-center gap-3 mt-1 text-xs text-[#71717a] flex-wrap">
          <span>{svc?.name ?? '—'}</span>
          <span>·</span>
          <span className="capitalize">{format(start, "EEEE d 'de' MMMM 'a las' HH:mm", { locale: es })}</span>
          {staffM && <><span>·</span><span>{staffM.full_name}</span></>}
          {cust?.phone && (
            <a href={`tel:${cust.phone}`} className="flex items-center gap-1 text-violet-400 hover:text-violet-300 transition-colors">
              <Phone className="w-3 h-3" /> {cust.phone}
            </a>
          )}
        </div>
      </div>
      {appt.status === 'pendiente' && (
        <div className="flex items-center gap-1.5 shrink-0">
          <button onClick={approve} disabled={isPending} className="btn-primary btn-sm">
            <CheckCircle2 className="w-3 h-3" /> Aprobar
          </button>
          <button onClick={reject} disabled={isPending} className="btn-danger btn-sm">
            <XCircle className="w-3 h-3" /> Rechazar
          </button>
        </div>
      )}
    </div>
  )
}
