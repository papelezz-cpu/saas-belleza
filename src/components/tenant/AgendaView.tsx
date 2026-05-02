'use client'

import { useState, useTransition } from 'react'
import {
  format, startOfWeek, addDays, isSameDay, parseISO, isToday, addMinutes,
  formatDistanceToNow, isPast, startOfMonth, endOfMonth, isSameMonth,
} from 'date-fns'
import { es } from 'date-fns/locale'
import {
  ChevronLeft, ChevronRight, Plus, CalendarDays, Globe,
  User, Scissors, Clock, DollarSign, CheckCircle2, XCircle,
  Trash2, MessageSquare, ChevronDown, ChevronUp, TrendingUp, Phone, Users2,
  LayoutGrid, Rows3, AlignLeft,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AppointmentForm } from '@/components/tenant/AppointmentForm'
import { updateAppointmentStatus, deleteAppointment } from '@/lib/actions/appointments'
import { toast } from 'sonner'
import type { Database, AppointmentStatus, StaffRow } from '@/lib/supabase/types'

type Appointment = Pick<
  Database['public']['Tables']['appointments']['Row'],
  'id' | 'scheduled_at' | 'status' | 'notes' | 'reminder_sent' | 'customer_id' | 'service_id' | 'staff_id'
>
type PublicAppointment = Pick<
  Database['public']['Tables']['appointments']['Row'],
  'id' | 'scheduled_at' | 'created_at' | 'status' | 'notes' | 'customer_id' | 'service_id' | 'staff_id'
>
type Customer = Pick<Database['public']['Tables']['customers']['Row'], 'id' | 'full_name' | 'phone' | 'email'>
type Service  = Pick<Database['public']['Tables']['services']['Row'],  'id' | 'name' | 'duration_minutes' | 'price'>

const STATUS_CONFIG: Record<AppointmentStatus, { label: string; dot: string; badge: string }> = {
  pendiente:  { label: 'Pendiente',  dot: 'bg-amber-400',   badge: 'bg-amber-500/10 text-amber-400 border-amber-500/20' },
  confirmada: { label: 'Confirmada', dot: 'bg-amber-300',   badge: 'bg-amber-500/10 text-amber-300 border-amber-500/20' },
  completada: { label: 'Completada', dot: 'bg-emerald-400', badge: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' },
  cancelada:  { label: 'Cancelada',  dot: 'bg-zinc-500',    badge: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20' },
}

const NEXT_STATUS: Partial<Record<AppointmentStatus, AppointmentStatus>> = {
  pendiente:  'confirmada',
  confirmada: 'completada',
}

interface Props {
  appointments:       Appointment[]
  publicAppointments: PublicAppointment[]
  customers:          Customer[]
  services:           Service[]
  staff:              StaffRow[]
  bookingMode:        string
}

type CalView = 'dia' | 'semana' | 'mes'

export function AgendaView({ appointments, publicAppointments, customers, services, staff, bookingMode }: Props) {
  const [tab, setTab]               = useState<'citas' | 'web'>('citas')
  const [calView, setCalView]       = useState<CalView>('semana')
  const [selectedDate, setDate]     = useState(new Date())
  const [weekStart, setWeekStart]   = useState(startOfWeek(new Date(), { weekStartsOn: 1 }))
  const [monthStart, setMonthStart] = useState(startOfMonth(new Date()))
  const [showForm, setShowForm]     = useState(false)
  const [staffFilter, setStaffFilter] = useState<string>('todos')

  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

  const dayAppointments = [...appointments.filter((a) => {
    if (!isSameDay(parseISO(a.scheduled_at), selectedDate)) return false
    if (staffFilter !== 'todos' && a.staff_id !== staffFilter) return false
    return true
  })].sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))

  const pendingWeb = publicAppointments.filter((a) => a.status === 'pendiente').length

  const active       = dayAppointments.filter((a) => a.status !== 'cancelada')
  const totalMinutes = active.reduce((sum, a) => sum + (services.find((s) => s.id === a.service_id)?.duration_minutes ?? 0), 0)

  return (
    <div className="space-y-4">
      {/* Tabs */}
      <div className="flex gap-1 p-1 rounded-xl bg-white/5 border border-white/10 w-fit">
        <button onClick={() => setTab('citas')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
            tab === 'citas' ? 'bg-[var(--ds-accent)] text-[var(--ds-accent-fg)] shadow' : 'text-muted-foreground hover:text-foreground'
          }`}>
          <CalendarDays className="w-4 h-4" /> Citas
        </button>
        <button onClick={() => setTab('web')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
            tab === 'web' ? 'bg-[var(--ds-accent)] text-[var(--ds-accent-fg)] shadow' : 'text-muted-foreground hover:text-foreground'
          }`}>
          <Globe className="w-4 h-4" />
          Reservas web
          {pendingWeb > 0 && (
            <span className="flex items-center justify-center w-5 h-5 rounded-full bg-amber-500 text-white text-xs font-bold">
              {pendingWeb > 9 ? '9+' : pendingWeb}
            </span>
          )}
        </button>
      </div>

      {/* â”€â”€ TAB CITAS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {tab === 'citas' && (
        <div className="space-y-4">
          {/* Header con toggles de vista */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-lg font-semibold capitalize">
                {calView === 'mes'
                  ? format(monthStart, 'MMMM yyyy', { locale: es })
                  : calView === 'semana'
                    ? `Semana del ${format(weekStart, "d 'de' MMMM", { locale: es })}`
                    : format(selectedDate, "EEEE d 'de' MMMM", { locale: es })}
              </h2>
              {calView === 'dia' && (
                <p className="text-sm text-muted-foreground mt-0.5">
                  {active.length} cita{active.length !== 1 ? 's' : ''}
                  {totalMinutes > 0 && ` Â· ${Math.floor(totalMinutes / 60)}h${totalMinutes % 60 > 0 ? ` ${totalMinutes % 60}min` : ''}`}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              {/* Toggle de vistas */}
              <div className="flex gap-0.5 p-1 rounded-lg bg-white/5 border border-white/10">
                {([
                  { v: 'dia' as CalView,    icon: AlignLeft,   label: 'DÃ­a' },
                  { v: 'semana' as CalView, icon: Rows3,        label: 'Semana' },
                  { v: 'mes' as CalView,    icon: LayoutGrid,   label: 'Mes' },
                ]).map(({ v, icon: Icon, label }) => (
                  <button key={v} onClick={() => setCalView(v)} title={label}
                    className={`p-1.5 rounded-md transition-all ${
                      calView === v ? 'bg-[var(--ds-accent)] text-[var(--ds-accent-fg)]' : 'text-muted-foreground hover:text-foreground'
                    }`}>
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>
              <Button onClick={() => setShowForm(true)}
                className="ds-btn-primary bg-[var(--ds-accent)] hover:bg-[var(--ds-accent-2)] text-[var(--ds-accent-fg)] shadow-[var(--shadow-accent)] gap-2">
                <Plus className="w-4 h-4" /> Nueva cita
              </Button>
            </div>
          </div>

          {/* Filtro por empleado */}
          {staff.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <Users2 className="w-3.5 h-3.5 text-muted-foreground" />
              <div className="flex gap-1.5 p-1 rounded-xl bg-white/5 border border-white/10 flex-wrap">
                <button onClick={() => setStaffFilter('todos')}
                  className={`text-xs px-3 py-1.5 rounded-lg transition-all ${staffFilter === 'todos' ? 'bg-[var(--ds-accent)] text-[var(--ds-accent-fg)]' : 'text-muted-foreground hover:text-foreground'}`}>
                  Todos
                </button>
                {staff.map((s) => (
                  <button key={s.id} onClick={() => setStaffFilter(s.id)}
                    className={`text-xs px-3 py-1.5 rounded-lg transition-all ${staffFilter === s.id ? 'bg-[var(--ds-accent)] text-[var(--ds-accent-fg)]' : 'text-muted-foreground hover:text-foreground'}`}>
                    {s.full_name.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* â”€â”€ VISTA MENSUAL â”€â”€ */}
          {calView === 'mes' && (
            <MonthView
              monthStart={monthStart}
              appointments={appointments}
              selectedDate={selectedDate}
              onSelectDate={(d) => { setDate(d); setWeekStart(startOfWeek(d, { weekStartsOn: 1 })); setCalView('dia') }}
              onPrev={() => setMonthStart(m => { const p = new Date(m); p.setMonth(p.getMonth() - 1); return startOfMonth(p) })}
              onNext={() => setMonthStart(m => { const n = new Date(m); n.setMonth(n.getMonth() + 1); return startOfMonth(n) })}
            />
          )}

          {/* â”€â”€ VISTA SEMANAL â”€â”€ */}
          {calView === 'semana' && (
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <div className="flex items-center justify-between mb-3">
                <button onClick={() => setWeekStart(addDays(weekStart, -7))}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-sm font-medium capitalize">
                  {format(weekStart, 'MMMM yyyy', { locale: es })}
                </span>
                <button onClick={() => setWeekStart(addDays(weekStart, 7))}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors">
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-7 gap-1 mb-4">
                {weekDays.map((day) => {
                  const count  = appointments.filter((a) => isSameDay(parseISO(a.scheduled_at), day) && a.status !== 'cancelada').length
                  const active = isSameDay(day, selectedDate)
                  const today  = isToday(day)
                  return (
                    <button key={day.toISOString()} onClick={() => { setDate(day); setCalView('dia') }}
                      className={`flex flex-col items-center py-2.5 rounded-xl transition-all duration-150 ${
                        active ? 'bg-[var(--ds-accent)] text-[var(--ds-accent-fg)] shadow-lg shadow-[var(--shadow-accent)]'
                               : 'hover:bg-white/10 text-muted-foreground hover:text-foreground'
                      }`}>
                      <span className={`text-xs mb-1 ${active ? 'text-[var(--ds-accent-2)]' : ''}`}>
                        {format(day, 'EEE', { locale: es })}
                      </span>
                      <span className={`text-sm font-bold ${today && !active ? 'text-[var(--ds-accent)]' : ''}`}>
                        {format(day, 'd')}
                      </span>
                      {count > 0 ? (
                        <span className={`mt-1 text-xs font-semibold ${active ? 'text-[var(--ds-accent-2)]' : 'text-[var(--ds-accent)]'}`}>
                          {count}
                        </span>
                      ) : <span className="mt-1 h-4" />}
                    </button>
                  )
                })}
              </div>
              {/* Lista compacta de toda la semana */}
              <div className="space-y-1">
                {weekDays.map((day) => {
                  const dayAppts = appointments
                    .filter((a) => isSameDay(parseISO(a.scheduled_at), day) && a.status !== 'cancelada')
                    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
                  if (dayAppts.length === 0) return null
                  return (
                    <div key={day.toISOString()} className="flex gap-3 items-start">
                      <span className="text-xs text-muted-foreground w-6 pt-1 shrink-0 capitalize">
                        {format(day, 'EEE', { locale: es })}
                      </span>
                      <div className="flex-1 flex flex-wrap gap-1">
                        {dayAppts.map((a) => {
                          const svc = services.find((s) => s.id === a.service_id)
                          const cust = customers.find((c) => c.id === a.customer_id)
                          const dot = STATUS_CONFIG[a.status]?.dot ?? 'bg-zinc-500'
                          return (
                            <button key={a.id} onClick={() => { setDate(day); setCalView('dia') }}
                              className="flex items-center gap-1.5 text-xs px-2 py-1 rounded-lg bg-white/5 border border-white/10 hover:border-[var(--ds-accent-line)] transition-colors">
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dot}`} />
                              <span className="font-medium tabular-nums">{format(parseISO(a.scheduled_at), 'HH:mm')}</span>
                              <span className="text-muted-foreground truncate max-w-[80px]">{cust?.full_name?.split(' ')[0] ?? 'â€”'}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* â”€â”€ VISTA DIARIA â”€â”€ */}
          {calView === 'dia' && (
            <>
              {/* NavegaciÃ³n de dÃ­a */}
              <div className="flex items-center gap-2">
                <button onClick={() => setDate(addDays(selectedDate, -1))}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button onClick={() => setDate(new Date())}
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors px-2">
                  Hoy
                </button>
                <button onClick={() => setDate(addDays(selectedDate, 1))}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors">
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {showForm && (
                <AppointmentForm
                  customers={customers}
                  services={services}
                  staff={staff}
                  existingAppointments={appointments}
                  defaultDate={selectedDate}
                  onClose={() => setShowForm(false)}
                />
              )}

              {/* Grid horario â€” vista diaria */}
              <DayGrid
                date={selectedDate}
                appointments={dayAppointments}
                customers={customers}
                services={services}
                staff={staff}
                onAddAt={(h) => { setShowForm(true) }}
              />
            </>
          )}
        </div>
      )}

      {/* â”€â”€ TAB RESERVAS WEB â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {tab === 'web' && (
        <WebBookingsView
          appointments={publicAppointments}
          customers={customers}
          services={services}
          bookingMode={bookingMode}
        />
      )}
    </div>
  )
}

// â”€â”€â”€ Vista mensual â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function MonthView({ monthStart, appointments, selectedDate, onSelectDate, onPrev, onNext }: {
  monthStart:    Date
  appointments:  Appointment[]
  selectedDate:  Date
  onSelectDate:  (d: Date) => void
  onPrev:        () => void
  onNext:        () => void
}) {
  const calStart = startOfWeek(monthStart, { weekStartsOn: 1 })
  const calDays  = Array.from({ length: 42 }, (_, i) => addDays(calStart, i))

  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 overflow-hidden">
      {/* Cabecera */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-white/8">
        <button onClick={onPrev} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors">
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-sm font-semibold capitalize">
          {format(monthStart, 'MMMM yyyy', { locale: es })}
        </span>
        <button onClick={onNext} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors">
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
      {/* DÃ­as de semana */}
      <div className="grid grid-cols-7 border-b border-white/8">
        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => (
          <div key={d} className="text-center text-xs text-muted-foreground py-2 font-medium">{d}</div>
        ))}
      </div>
      {/* CuadrÃ­cula */}
      <div className="grid grid-cols-7">
        {calDays.map((day, i) => {
          const inMonth    = isSameMonth(day, monthStart)
          const isSelected = isSameDay(day, selectedDate)
          const today      = isToday(day)
          const dayAppts   = appointments.filter((a) =>
            isSameDay(parseISO(a.scheduled_at), day) && a.status !== 'cancelada'
          )
          return (
            <button
              key={day.toISOString()}
              onClick={() => onSelectDate(day)}
              className={`flex flex-col p-1.5 min-h-[72px] border-b border-r border-white/5 transition-colors text-left ${
                !inMonth ? 'opacity-30' : 'hover:bg-white/5'
              } ${isSelected ? 'bg-[var(--ds-accent-bg)]' : ''}`}
            >
              <span className={`text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full mb-1 ${
                isSelected
                  ? 'bg-[var(--ds-accent)] text-[var(--ds-accent-fg)]'
                  : today
                    ? 'text-[var(--ds-accent)] border border-[var(--ds-accent-line)]'
                    : 'text-foreground'
              }`}>
                {format(day, 'd')}
              </span>
              <div className="space-y-0.5 flex-1 overflow-hidden">
                {dayAppts.slice(0, 3).map((a) => {
                  const dot = STATUS_CONFIG[a.status]?.dot ?? 'bg-zinc-500'
                  return (
                    <div key={a.id} className={`flex items-center gap-1 text-xs rounded px-1 py-0.5 bg-white/5`}>
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dot}`} />
                      <span className="text-muted-foreground tabular-nums truncate">{format(parseISO(a.scheduled_at), 'HH:mm')}</span>
                    </div>
                  )
                })}
                {dayAppts.length > 3 && (
                  <p className="text-xs text-muted-foreground px-1">+{dayAppts.length - 3} mÃ¡s</p>
                )}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

// â”€â”€â”€ Vista diaria con grid horario â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const HOUR_HEIGHT = 64 // px por hora
const DAY_START   = 8  // 8am
const DAY_END     = 20 // 8pm

function DayGrid({ date, appointments, customers, services, staff, onAddAt }: {
  date:         Date
  appointments: Appointment[]
  customers:    Customer[]
  services:     Service[]
  staff:        StaffRow[]
  onAddAt:      (hour: number) => void
}) {
  const hours = Array.from({ length: DAY_END - DAY_START }, (_, i) => DAY_START + i)

  // Posicionar cada cita en el grid
  const positioned = appointments.map((a) => {
    const d       = parseISO(a.scheduled_at)
    const startH  = d.getHours() + d.getMinutes() / 60
    const svc     = services.find((s) => s.id === a.service_id)
    const dur     = (svc?.duration_minutes ?? 30) / 60
    const top     = (startH - DAY_START) * HOUR_HEIGHT
    const height  = Math.max(dur * HOUR_HEIGHT, 24)
    return { ...a, top, height, startH, customer: customers.find((c) => c.id === a.customer_id), svc }
  }).filter((a) => a.startH >= DAY_START && a.startH < DAY_END)

  if (appointments.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center rounded-2xl border border-dashed border-white/10">
        <div className="p-4 rounded-2xl bg-white/5 mb-4">
          <CalendarDays className="w-7 h-7 text-muted-foreground" />
        </div>
        <p className="font-medium">Sin citas para este dÃ­a</p>
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 overflow-hidden">
      <div className="flex">
        {/* Columna de horas */}
        <div className="w-14 shrink-0 border-r border-white/8">
          <div className="h-4" /> {/* offset */}
          {hours.map((h) => (
            <div key={h} className="flex items-start justify-end pr-3 text-xs text-muted-foreground tabular-nums"
              style={{ height: HOUR_HEIGHT }}>
              {h.toString().padStart(2, '0')}:00
            </div>
          ))}
        </div>

        {/* Grid con lÃ­neas y citas */}
        <div className="flex-1 relative">
          {/* LÃ­neas de hora */}
          {hours.map((h) => (
            <div key={h} className="border-b border-white/5 absolute w-full"
              style={{ top: (h - DAY_START) * HOUR_HEIGHT + 4, height: HOUR_HEIGHT }} />
          ))}

          {/* Ãrea clickeable (min-height = total horas) */}
          <div style={{ height: (DAY_END - DAY_START) * HOUR_HEIGHT + 4, position: 'relative' }}>
            {/* Bloques de citas */}
            {positioned.map((a) => {
              const cfg = STATUS_CONFIG[a.status]
              const isDone = a.status === 'completada' || a.status === 'cancelada'
              return (
                <div
                  key={a.id}
                  style={{ top: a.top + 4, height: a.height, left: 4, right: 4, position: 'absolute' }}
                  className={`rounded-lg border px-2 py-1 overflow-hidden cursor-default transition-all ${
                    isDone
                      ? 'opacity-50 bg-white/3 border-white/10'
                      : 'bg-[var(--ds-accent-bg-2)] border-[var(--ds-accent-line)] hover:bg-violet-500/20'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${cfg?.dot ?? 'bg-zinc-500'}`} />
                    <span className="text-xs font-semibold tabular-nums text-[var(--ds-accent-2)]">
                      {format(parseISO(a.scheduled_at), 'HH:mm')}
                    </span>
                  </div>
                  {a.height >= 36 && (
                    <p className="text-xs font-medium truncate mt-0.5">
                      {a.customer?.full_name ?? 'Sin nombre'}
                    </p>
                  )}
                  {a.height >= 52 && a.svc && (
                    <p className="text-xs text-muted-foreground truncate">{a.svc.name}</p>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

// â”€â”€â”€ Timeline row â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function TimelineRow({ appointment, customer, service, staffMember, startTime, endTime, gapMinutes }: {
  appointment: Appointment; customer?: Customer; service?: Service; staffMember?: StaffRow
  startTime: string; endTime: string | null; gapMinutes: number | null
}) {
  const [isPending, startTransition] = useTransition()
  const [showPayment, setShowPayment] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState<'efectivo' | 'transferencia' | 'tarjeta'>('efectivo')

  const cfg        = STATUS_CONFIG[appointment.status]
  const nextStatus = NEXT_STATUS[appointment.status]
  const isDone     = appointment.status === 'completada' || appointment.status === 'cancelada'
  const isConfirmada = appointment.status === 'confirmada'

  function handle(status: AppointmentStatus) {
    startTransition(async () => {
      const result = await updateAppointmentStatus(appointment.id, status)
      if (result?.error) toast.error(result.error)
    })
  }

  function handleComplete() {
    // Si hay servicio con precio, mostrar panel de pago antes de completar
    if (service && Number(service.price) > 0) {
      setShowPayment(true)
    } else {
      handle('completada')
    }
  }

  async function handleCompleteWithPayment() {
    startTransition(async () => {
      const [statusResult, incomeResult] = await Promise.all([
        updateAppointmentStatus(appointment.id, 'completada'),
        import('@/lib/actions/income').then(({ createIncomeRecord }) => {
          const fd = new FormData()
          fd.set('amount', String(service?.price ?? 0))
          fd.set('payment_method', paymentMethod)
          fd.set('service_id', appointment.service_id ?? '')
          fd.set('customer_id', appointment.customer_id ?? '')
          return createIncomeRecord(fd)
        }),
      ])
      if (statusResult?.error) toast.error(statusResult.error)
      else if (incomeResult?.error) toast.error(incomeResult.error)
      else { toast.success('Cita completada e ingreso registrado'); setShowPayment(false) }
    })
  }

  function handleDelete() {
    if (!confirm('Â¿Eliminar esta cita?')) return
    startTransition(async () => {
      const result = await deleteAppointment(appointment.id)
      if (result?.error) toast.error(result.error)
      else toast.success('Cita eliminada')
    })
  }

  return (
    <div className={isDone ? 'opacity-60' : ''}>
      {/* Fila principal */}
      <div className="flex items-stretch gap-0 hover:bg-white/3 transition-colors">
        {/* Hora */}
        <div className="flex flex-col items-end justify-center px-5 py-4 w-28 shrink-0 border-r border-white/8">
          <p className="text-xl font-bold tabular-nums">{startTime}</p>
          {endTime && <p className="text-xs text-muted-foreground mt-0.5">â†’ {endTime}</p>}
          {service && <p className="text-xs text-muted-foreground">{service.duration_minutes} min</p>}
        </div>

        {/* Dot + lÃ­nea */}
        <div className="flex flex-col items-center w-6 shrink-0 py-4">
          <div className={`w-3 h-3 rounded-full shrink-0 mt-1 ${cfg.dot}`} />
          <div className="w-px flex-1 bg-white/10 mt-1" />
        </div>

        {/* Contenido + acciones */}
        <div className="flex-1 flex items-center justify-between gap-3 px-4 py-4 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <User className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <span className="font-semibold truncate">{customer?.full_name ?? 'Sin nombre'}</span>
              {customer?.phone && <span className="text-xs text-muted-foreground hidden sm:inline">{customer.phone}</span>}
            </div>
            {service && (
              <div className="flex items-center gap-2">
                <Scissors className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <span className="text-sm text-muted-foreground">{service.name}</span>
                <span className="text-sm font-semibold">${Number(service.price).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
              </div>
            )}
            {staffMember && (
              <div className="flex items-center gap-2">
                <Users2 className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <span className="text-sm text-muted-foreground">{staffMember.full_name}</span>
              </div>
            )}
            {appointment.notes && <p className="text-xs text-muted-foreground mt-1 italic">"{appointment.notes}"</p>}
          </div>

          {/* Acciones directas */}
          <div className="flex items-center gap-1.5 shrink-0">
            <span className={`text-xs px-2.5 py-1 rounded-full border font-medium ${cfg.badge}`}>{cfg.label}</span>
            {!isDone && (
              <>
                {nextStatus === 'confirmada' && (
                  <Button size="sm" onClick={() => handle('confirmada')} disabled={isPending}
                    className="bg-violet-600 hover:bg-violet-500 text-white text-xs gap-1 shadow-[var(--shadow-accent)] h-7 px-2.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Confirmar
                  </Button>
                )}
                {nextStatus === 'completada' && (
                  <Button size="sm" onClick={handleComplete} disabled={isPending}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs gap-1 h-7 px-2.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Completar
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => handle('cancelada')} disabled={isPending}
                  className="border-white/10 hover:bg-red-500/10 hover:border-red-500/20 hover:text-red-400 h-7 px-2">
                  <XCircle className="w-3.5 h-3.5" />
                </Button>
                <Button size="sm" variant="outline" onClick={handleDelete} disabled={isPending}
                  className="border-white/10 hover:bg-red-500/10 hover:border-red-500/20 hover:text-red-400 h-7 px-2">
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </>
            )}
            {isDone && (
              <Button size="sm" variant="outline" onClick={handleDelete} disabled={isPending}
                className="border-white/10 hover:bg-red-500/10 hover:border-red-500/20 hover:text-red-400 h-7 px-2">
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Panel de pago al completar */}
      {showPayment && (
        <div className="mx-5 mb-3 ml-34 pl-10 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <p className="text-sm font-semibold mb-3 flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-emerald-400" />
            Registrar cobro â€” ${Number(service?.price ?? 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
          </p>
          <div className="flex gap-2 mb-3">
            {(['efectivo', 'transferencia', 'tarjeta'] as const).map((m) => (
              <button key={m} onClick={() => setPaymentMethod(m)}
                className={`flex-1 text-xs py-2 rounded-lg border capitalize transition-all ${
                  paymentMethod === m
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'border-white/10 text-muted-foreground hover:text-foreground hover:bg-white/5'
                }`}>
                {m}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setShowPayment(false)} disabled={isPending}
              className="flex-1 border-white/10 hover:bg-white/5 text-xs">Cancelar</Button>
            <Button size="sm" onClick={handleCompleteWithPayment} disabled={isPending}
              className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isPending ? 'Guardando...' : 'Confirmar cobro'}
            </Button>
          </div>
        </div>
      )}

      {/* Brecha entre citas */}
      {gapMinutes !== null && gapMinutes >= 15 && (
        <div className="flex items-center gap-3 px-5 py-2 ml-28 pl-10">
          <div className="flex-1 h-px bg-white/5" />
          <span className="text-xs text-muted-foreground shrink-0">
            {gapMinutes >= 60
              ? `${Math.floor(gapMinutes / 60)}h${gapMinutes % 60 > 0 ? ` ${gapMinutes % 60}min` : ''} libre`
              : `${gapMinutes} min libre`}
          </span>
          <div className="flex-1 h-px bg-white/5" />
        </div>
      )}
    </div>
  )
}

// â”€â”€â”€ Reservas web (tab) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function WebBookingsView({ appointments, customers, services, bookingMode }: {
  appointments: PublicAppointment[]
  customers:    Customer[]
  services:     Service[]
  bookingMode:  string
}) {
  const [filter, setFilter] = useState<'todas' | AppointmentStatus>('todas')

  const pending   = appointments.filter((a) => a.status === 'pendiente').length
  const confirmed = appointments.filter((a) => a.status === 'confirmada').length
  const total     = appointments.length
  const revenue   = appointments
    .filter((a) => a.status !== 'cancelada')
    .reduce((sum, a) => sum + Number(services.find((s) => s.id === a.service_id)?.price ?? 0), 0)

  const filtered = filter === 'todas' ? appointments : appointments.filter((a) => a.status === filter)

  if (total === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center rounded-2xl border border-dashed border-white/10">
        <div className="p-4 rounded-2xl bg-white/5 mb-4">
          <Globe className="w-8 h-8 text-muted-foreground" />
        </div>
        <p className="font-medium">Sin reservas web aÃºn</p>
        <p className="text-sm text-muted-foreground mt-1 max-w-xs">
          Las reservas desde tu pÃ¡gina pÃºblica aparecerÃ¡n aquÃ­
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Total</p>
          <p className="text-3xl font-bold">{total}</p>
        </div>
        {bookingMode === 'manual' && (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Pendientes</p>
            <p className={`text-3xl font-bold ${pending > 0 ? 'text-amber-400' : ''}`}>{pending}</p>
          </div>
        )}
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Confirmadas</p>
          <p className="text-3xl font-bold text-emerald-400">{confirmed}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Ingresos est.</p>
          <p className="text-xl font-bold tabular-nums">${revenue.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex gap-1.5 p-1 rounded-xl bg-white/5 border border-white/10 w-fit">
        {(['todas', 'pendiente', 'confirmada', 'cancelada'] as const).map((f) => {
          const count = f === 'todas' ? total : appointments.filter((a) => a.status === f).length
          if (f !== 'todas' && count === 0) return null
          return (
            <button key={f} onClick={() => setFilter(f)}
              className={`text-xs px-3 py-1.5 rounded-lg capitalize transition-all flex items-center gap-1.5 ${
                filter === f ? 'bg-[var(--ds-accent)] text-[var(--ds-accent-fg)]' : 'text-muted-foreground hover:text-foreground'
              }`}>
              {f === 'todas' ? 'Todas' : STATUS_CONFIG[f as AppointmentStatus].label}
              <span className="opacity-60">({count})</span>
            </button>
          )
        })}
      </div>

      {/* Lista */}
      <div className="rounded-2xl border border-white/10 overflow-hidden">
        <div className="divide-y divide-white/5 bg-white/[0.02]">
          {filtered.map((appt) => (
            <WebBookingRow
              key={appt.id}
              appointment={appt}
              customer={customers.find((c) => c.id === appt.customer_id)}
              service={services.find((s)  => s.id === appt.service_id)}
              bookingMode={bookingMode}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

function WebBookingRow({ appointment, customer, service, bookingMode }: {
  appointment: PublicAppointment; customer?: Customer; service?: Service; bookingMode: string
}) {
  const [isPending, startTransition] = useTransition()
  const [open, setOpen]              = useState(false)

  const cfg       = STATUS_CONFIG[appointment.status]
  const scheduled = parseISO(appointment.scheduled_at)
  const created   = parseISO(appointment.created_at)
  const endTime   = service ? format(addMinutes(scheduled, service.duration_minutes), 'HH:mm') : null
  const isPendiente = appointment.status === 'pendiente' && bookingMode === 'manual'

  function handle(status: AppointmentStatus) {
    startTransition(async () => {
      const result = await updateAppointmentStatus(appointment.id, status)
      if (result?.error) toast.error(result.error)
      else toast.success(status === 'confirmada' ? 'Cita confirmada' : 'Solicitud rechazada')
    })
  }

  return (
    <div className={`transition-colors ${isPendiente ? 'bg-amber-500/3' : ''}`}>
      {/* Fila principal */}
      <div className="flex items-start px-5 py-4 gap-4">
        <div className={`w-1 self-stretch rounded-full shrink-0 ${cfg.dot}`} />

        {/* Hora */}
        <div className="w-24 shrink-0">
          <div className="flex items-baseline gap-1">
            <span className="text-xl font-bold tabular-nums">{format(scheduled, 'HH:mm')}</span>
          </div>
          {endTime && <span className="text-xs text-muted-foreground">â†’ {endTime}</span>}
          <div className="text-xs text-muted-foreground capitalize mt-0.5">
            {isToday(scheduled) ? 'Hoy' : format(scheduled, "d MMM", { locale: es })}
          </div>
        </div>

        {/* Info cliente + servicio */}
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold truncate">{customer?.full_name ?? 'Sin nombre'}</span>
            {customer?.phone && (
              <a href={`tel:${customer.phone}`} className="text-xs text-[var(--ds-accent)] hover:text-[var(--ds-accent-2)] shrink-0">
                {customer.phone}
              </a>
            )}
          </div>
          {service && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Scissors className="w-3.5 h-3.5 shrink-0" />
              <span>{service.name}</span>
              <span className="font-semibold text-foreground">
                ${Number(service.price).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
              </span>
            </div>
          )}
          {appointment.notes && (
            <p className="text-xs text-muted-foreground italic">"{appointment.notes}"</p>
          )}
          <p className="text-xs text-muted-foreground" title={format(created, "d MMM yyyy HH:mm", { locale: es })}>
            Solicitada {formatDistanceToNow(created, { locale: es, addSuffix: true })}
          </p>
        </div>

        {/* Derecha: badge + acciones */}
        <div className="flex flex-col items-end gap-2 shrink-0">
          <span className={`text-xs px-2.5 py-1 rounded-full border font-medium ${cfg.badge}`}>
            {cfg.label}
          </span>

          {/* Botones DIRECTOS para pendientes */}
          {isPendiente && (
            <div className="flex gap-1.5">
              <Button size="sm" onClick={() => handle('confirmada')} disabled={isPending}
                className="bg-violet-600 hover:bg-violet-500 text-white shadow-[var(--shadow-accent)] gap-1 text-xs h-7 px-2.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> Confirmar
              </Button>
              <Button size="sm" variant="outline" onClick={() => handle('cancelada')} disabled={isPending}
                className="border-white/10 hover:bg-red-500/10 hover:border-red-500/20 hover:text-red-400 text-xs h-7 px-2">
                <XCircle className="w-3.5 h-3.5" />
              </Button>
            </div>
          )}

          {/* Ver detalles */}
          <button onClick={() => setOpen((v) => !v)}
            className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-0.5 transition-colors">
            {open ? <><ChevronUp className="w-3 h-3" /> Ocultar</> : <><ChevronDown className="w-3 h-3" /> Detalles</>}
          </button>
        </div>
      </div>

      {/* Panel expandido â€” solo detalles adicionales */}
      {open && (
        <div className="mx-5 mb-4 rounded-xl border border-white/10 bg-white/3 p-4 grid sm:grid-cols-2 gap-4 text-sm">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-2">Cita</p>
            <div className="flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-muted-foreground" />
              <span className="capitalize">{format(scheduled, "EEEE d 'de' MMMM yyyy", { locale: es })}</span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-muted-foreground" />
              <span>{format(scheduled, 'HH:mm')}{endTime && ` â†’ ${endTime}`}{service && ` Â· ${service.duration_minutes} min`}</span>
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-2">Solicitud</p>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-muted-foreground" />
              <span>{format(created, "d 'de' MMMM yyyy 'a las' HH:mm", { locale: es })}</span>
            </div>
            {customer?.phone && (
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-muted-foreground" />
                <a href={`tel:${customer.phone}`} className="text-[var(--ds-accent)] hover:text-[var(--ds-accent-2)]">{customer.phone}</a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

