'use client'

import { useState, useTransition } from 'react'
import { format, startOfWeek, addDays, isSameDay, parseISO, isToday, addMinutes, formatDistanceToNow, isPast } from 'date-fns'
import { es } from 'date-fns/locale'
import {
  ChevronLeft, ChevronRight, Plus, CalendarDays, Globe,
  User, Scissors, Clock, DollarSign, CheckCircle2, XCircle,
  Trash2, MessageSquare, ChevronDown, ChevronUp, TrendingUp, Phone, Users2,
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
  confirmada: { label: 'Confirmada', dot: 'bg-violet-400',  badge: 'bg-violet-500/10 text-violet-400 border-violet-500/20' },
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

export function AgendaView({ appointments, publicAppointments, customers, services, staff, bookingMode }: Props) {
  const [tab, setTab]               = useState<'citas' | 'web'>('citas')
  const [selectedDate, setDate]     = useState(new Date())
  const [weekStart, setWeekStart]   = useState(startOfWeek(new Date(), { weekStartsOn: 1 }))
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
            tab === 'citas' ? 'bg-violet-600 text-white shadow' : 'text-muted-foreground hover:text-foreground'
          }`}>
          <CalendarDays className="w-4 h-4" /> Citas
        </button>
        <button onClick={() => setTab('web')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
            tab === 'web' ? 'bg-violet-600 text-white shadow' : 'text-muted-foreground hover:text-foreground'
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

      {/* ── TAB CITAS ─────────────────────────────────────────────── */}
      {tab === 'citas' && (
        <div className="space-y-4">
          {/* Header del día */}
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold capitalize">
                {format(selectedDate, "EEEE d 'de' MMMM", { locale: es })}
              </h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                {active.length} cita{active.length !== 1 ? 's' : ''}
                {totalMinutes > 0 && ` · ${Math.floor(totalMinutes / 60)}h${totalMinutes % 60 > 0 ? ` ${totalMinutes % 60}min` : ''}`}
              </p>
            </div>
            <Button onClick={() => setShowForm(true)}
              className="bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-500/20 gap-2">
              <Plus className="w-4 h-4" /> Nueva cita
            </Button>
          </div>

          {/* Filtro por empleado */}
          {staff.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <Users2 className="w-3.5 h-3.5 text-muted-foreground" />
              <div className="flex gap-1.5 p-1 rounded-xl bg-white/5 border border-white/10 flex-wrap">
                <button onClick={() => setStaffFilter('todos')}
                  className={`text-xs px-3 py-1.5 rounded-lg transition-all ${staffFilter === 'todos' ? 'bg-violet-600 text-white' : 'text-muted-foreground hover:text-foreground'}`}>
                  Todos
                </button>
                {staff.map((s) => (
                  <button key={s.id} onClick={() => setStaffFilter(s.id)}
                    className={`text-xs px-3 py-1.5 rounded-lg transition-all ${staffFilter === s.id ? 'bg-violet-600 text-white' : 'text-muted-foreground hover:text-foreground'}`}>
                    {s.full_name.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Calendario semanal */}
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
            <div className="grid grid-cols-7 gap-1">
              {weekDays.map((day) => {
                const count  = appointments.filter((a) => isSameDay(parseISO(a.scheduled_at), day) && a.status !== 'cancelada').length
                const active = isSameDay(day, selectedDate)
                const today  = isToday(day)
                return (
                  <button key={day.toISOString()} onClick={() => setDate(day)}
                    className={`flex flex-col items-center py-2.5 rounded-xl transition-all duration-150 ${
                      active ? 'bg-violet-600 text-white shadow-lg shadow-violet-500/20'
                             : 'hover:bg-white/10 text-muted-foreground hover:text-foreground'
                    }`}>
                    <span className={`text-xs mb-1 ${active ? 'text-violet-200' : ''}`}>
                      {format(day, 'EEE', { locale: es })}
                    </span>
                    <span className={`text-sm font-bold ${today && !active ? 'text-violet-400' : ''}`}>
                      {format(day, 'd')}
                    </span>
                    {count > 0 ? (
                      <span className={`mt-1 text-xs font-semibold ${active ? 'text-violet-200' : 'text-violet-400'}`}>
                        {count}
                      </span>
                    ) : <span className="mt-1 h-4" />}
                  </button>
                )
              })}
            </div>
          </div>

          {showForm && (
            <AppointmentForm customers={customers} services={services} staff={staff} defaultDate={selectedDate} onClose={() => setShowForm(false)} />
          )}

          {/* Timeline */}
          {dayAppointments.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center rounded-2xl border border-dashed border-white/10">
              <div className="p-4 rounded-2xl bg-white/5 mb-4">
                <CalendarDays className="w-7 h-7 text-muted-foreground" />
              </div>
              <p className="font-medium">Sin citas para este día</p>
              <button onClick={() => setShowForm(true)} className="text-sm text-violet-400 hover:text-violet-300 mt-2 transition-colors">
                + Agregar cita
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-white/5 overflow-hidden">
              <div className="flex items-center gap-3 px-5 py-3 border-b border-white/8 bg-white/3">
                <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">
                  Línea de tiempo — {format(selectedDate, "d 'de' MMMM", { locale: es })}
                </span>
              </div>
              <div className="divide-y divide-white/5">
                {dayAppointments.map((appt, index) => {
                  const customer    = customers.find((c) => c.id === appt.customer_id)
                  const service     = services.find((s)  => s.id === appt.service_id)
                  const staffMember = staff.find((s)     => s.id === appt.staff_id)
                  const startDate   = parseISO(appt.scheduled_at)
                  const endDate     = addMinutes(startDate, service?.duration_minutes ?? 0)
                  const startTime   = format(startDate, 'HH:mm')
                  const endTime     = service ? format(endDate, 'HH:mm') : null
                  const next        = dayAppointments[index + 1]
                  const gapMins     = next
                    ? Math.round((parseISO(next.scheduled_at).getTime() - endDate.getTime()) / 60000)
                    : null
                  return (
                    <TimelineRow key={appt.id} appointment={appt} customer={customer} service={service}
                      staffMember={staffMember} startTime={startTime} endTime={endTime} gapMinutes={gapMins} />
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB RESERVAS WEB ──────────────────────────────────────── */}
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

// ─── Timeline row ─────────────────────────────────────────────────────────────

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
    if (!confirm('¿Eliminar esta cita?')) return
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
          {endTime && <p className="text-xs text-muted-foreground mt-0.5">→ {endTime}</p>}
          {service && <p className="text-xs text-muted-foreground">{service.duration_minutes} min</p>}
        </div>

        {/* Dot + línea */}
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
                    className="bg-violet-600 hover:bg-violet-500 text-white text-xs gap-1 shadow-violet-500/20 h-7 px-2.5">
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
            Registrar cobro — ${Number(service?.price ?? 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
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

// ─── Reservas web (tab) ───────────────────────────────────────────────────────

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
        <p className="font-medium">Sin reservas web aún</p>
        <p className="text-sm text-muted-foreground mt-1 max-w-xs">
          Las reservas desde tu página pública aparecerán aquí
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
                filter === f ? 'bg-violet-600 text-white' : 'text-muted-foreground hover:text-foreground'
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
          {endTime && <span className="text-xs text-muted-foreground">→ {endTime}</span>}
          <div className="text-xs text-muted-foreground capitalize mt-0.5">
            {isToday(scheduled) ? 'Hoy' : format(scheduled, "d MMM", { locale: es })}
          </div>
        </div>

        {/* Info cliente + servicio */}
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold truncate">{customer?.full_name ?? 'Sin nombre'}</span>
            {customer?.phone && (
              <a href={`tel:${customer.phone}`} className="text-xs text-violet-400 hover:text-violet-300 shrink-0">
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
                className="bg-violet-600 hover:bg-violet-500 text-white shadow-violet-500/20 gap-1 text-xs h-7 px-2.5">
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

      {/* Panel expandido — solo detalles adicionales */}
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
              <span>{format(scheduled, 'HH:mm')}{endTime && ` → ${endTime}`}{service && ` · ${service.duration_minutes} min`}</span>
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
                <a href={`tel:${customer.phone}`} className="text-violet-400 hover:text-violet-300">{customer.phone}</a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
