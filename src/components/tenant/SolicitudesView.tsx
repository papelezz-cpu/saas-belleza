'use client'

import { useState, useTransition } from 'react'
import { format, parseISO, formatDistanceToNow, addMinutes, isToday, isTomorrow, isPast } from 'date-fns'
import { es } from 'date-fns/locale'
import { toast } from 'sonner'
import {
  CheckCircle2, XCircle, User, Scissors, CalendarDays,
  Globe, Phone, Clock, DollarSign, MessageSquare,
  ChevronDown, ChevronUp, TrendingUp,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { updateAppointmentStatus } from '@/lib/actions/appointments'
import type { Database, AppointmentStatus } from '@/lib/supabase/types'

type Appointment = Pick<
  Database['public']['Tables']['appointments']['Row'],
  'id' | 'scheduled_at' | 'created_at' | 'status' | 'notes' | 'customer_id' | 'service_id'
>
type Customer = Pick<Database['public']['Tables']['customers']['Row'], 'id' | 'full_name' | 'phone' | 'email'>
type Service  = Pick<Database['public']['Tables']['services']['Row'],  'id' | 'name' | 'duration_minutes' | 'price'>

type FilterStatus = 'todas' | AppointmentStatus

const STATUS_CONFIG: Record<AppointmentStatus, { label: string; badge: string; dot: string }> = {
  pendiente:  { label: 'Pendiente',  badge: 'bg-amber-500/10 text-amber-400 border-amber-500/20',    dot: 'bg-amber-400'   },
  confirmada: { label: 'Confirmada', badge: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20', dot: 'bg-emerald-400' },
  completada: { label: 'Completada', badge: 'bg-[var(--ds-accent-bg)] text-[var(--ds-accent)] border-[var(--ds-accent-line)]',  dot: 'bg-violet-400'  },
  cancelada:  { label: 'Cancelada',  badge: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20',        dot: 'bg-zinc-500'    },
}

function dayLabel(iso: string) {
  const d = parseISO(iso)
  if (isToday(d))    return 'Hoy'
  if (isTomorrow(d)) return 'MaÃ±ana'
  return format(d, "EEE d MMM", { locale: es })
}

interface Props {
  appointments: Appointment[]
  customers:    Customer[]
  services:     Service[]
  bookingMode:  string
}

export function SolicitudesView({ appointments, customers, services, bookingMode }: Props) {
  const [filter, setFilter] = useState<FilterStatus>('todas')

  // Conteos
  const total     = appointments.length
  const pending   = appointments.filter((a) => a.status === 'pendiente').length
  const confirmed = appointments.filter((a) => a.status === 'confirmada').length
  const upcoming  = appointments.filter((a) =>
    (a.status === 'confirmada' || a.status === 'pendiente') && !isPast(parseISO(a.scheduled_at))
  ).length
  const totalRevenue = appointments
    .filter((a) => a.status !== 'cancelada')
    .reduce((sum, a) => sum + Number(services.find((s) => s.id === a.service_id)?.price ?? 0), 0)

  const filtered = appointments.filter((a) => filter === 'todas' || a.status === filter)

  if (total === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center rounded-2xl border border-dashed border-white/10">
        <div className="p-4 rounded-2xl bg-white/5 mb-4">
          <Globe className="w-8 h-8 text-muted-foreground" />
        </div>
        <p className="font-medium">Sin reservas en lÃ­nea aÃºn</p>
        <p className="text-sm text-muted-foreground mt-1 max-w-xs">
          Cuando los clientes reserven desde tu pÃ¡gina pÃºblica aparecerÃ¡n aquÃ­ con todos sus detalles
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-5">

      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Total recibidas</p>
          <p className="text-3xl font-bold">{total}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">PrÃ³ximas</p>
          <p className="text-3xl font-bold text-emerald-400">{upcoming}</p>
          <p className="text-xs text-muted-foreground mt-1">sin cancelar</p>
        </div>
        {bookingMode === 'manual' && (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Pendientes</p>
            <p className={`text-3xl font-bold ${pending > 0 ? 'text-amber-400' : ''}`}>{pending}</p>
            {pending > 0 && <p className="text-xs text-amber-400 mt-1">requieren aprobaciÃ³n</p>}
          </div>
        )}
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Ingresos estimados</p>
          <p className="text-2xl font-bold tabular-nums">
            ${totalRevenue.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
          </p>
          <p className="text-xs text-muted-foreground mt-1">sin canceladas</p>
        </div>
      </div>

      {/* Filtro por estado */}
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs text-muted-foreground">Filtrar:</span>
        <div className="flex gap-1.5 p-1 rounded-xl bg-white/5 border border-white/10">
          {(['todas', 'pendiente', 'confirmada', 'completada', 'cancelada'] as FilterStatus[]).map((f) => {
            const count = f === 'todas' ? total : appointments.filter((a) => a.status === f).length
            if (f !== 'todas' && count === 0) return null
            return (
              <button key={f} onClick={() => setFilter(f)}
                className={`text-xs px-3 py-1.5 rounded-lg capitalize transition-all gap-1.5 flex items-center ${
                  filter === f ? 'bg-[var(--ds-accent)] text-[var(--ds-accent-fg)]' : 'text-muted-foreground hover:text-foreground'
                }`}>
                {f === 'todas' ? 'Todas' : STATUS_CONFIG[f as AppointmentStatus].label}
                <span className={`text-xs ${filter === f ? 'opacity-70' : 'text-muted-foreground'}`}>({count})</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Tabla / Lista */}
      {filtered.length === 0 ? (
        <div className="py-10 text-center text-muted-foreground text-sm rounded-2xl border border-white/10 bg-white/5">
          No hay reservas con ese estado
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 overflow-hidden">
          {/* Header de la tabla */}
          <div className="grid grid-cols-[140px_1fr_1fr_120px_140px] gap-0 px-5 py-2.5 bg-white/3 border-b border-white/10 hidden lg:grid">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">Cita programada</span>
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">Cliente</span>
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">Servicio</span>
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">Estado</span>
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-widest text-right">Solicitada</span>
          </div>

          <div className="divide-y divide-white/5 bg-white/[0.02]">
            {filtered.map((appt) => (
              <SolicitudRow
                key={appt.id}
                appointment={appt}
                customer={customers.find((c) => c.id === appt.customer_id)}
                service={services.find((s)  => s.id === appt.service_id)}
                bookingMode={bookingMode}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// â”€â”€â”€ Fila expandible â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function SolicitudRow({
  appointment, customer, service, bookingMode,
}: {
  appointment: Appointment
  customer?:   Customer
  service?:    Service
  bookingMode: string
}) {
  const [isPending, startTransition] = useTransition()
  const [open, setOpen]              = useState(false)

  const cfg       = STATUS_CONFIG[appointment.status]
  const scheduled = parseISO(appointment.scheduled_at)
  const created   = parseISO(appointment.created_at)
  const endTime   = service ? format(addMinutes(scheduled, service.duration_minutes), 'HH:mm') : null
  const past      = isPast(scheduled)

  function handle(status: AppointmentStatus) {
    startTransition(async () => {
      const result = await updateAppointmentStatus(appointment.id, status)
      if (result?.error) toast.error(result.error)
      else toast.success(status === 'confirmada' ? 'Cita confirmada' : 'Solicitud rechazada')
    })
  }

  return (
    <div className={past && appointment.status !== 'completada' ? 'opacity-60' : ''}>
      {/* Fila principal */}
      <button onClick={() => setOpen((v) => !v)} className="w-full text-left hover:bg-white/5 transition-colors">
        <div className="flex items-center px-5 py-4 gap-4">

          {/* Indicador lateral */}
          <div className={`w-1 h-10 rounded-full shrink-0 ${cfg.dot}`} />

          {/* Fecha y hora */}
          <div className="w-32 shrink-0">
            <div className="flex items-baseline gap-1">
              <span className="text-xl font-bold tabular-nums">{format(scheduled, 'HH:mm')}</span>
              {endTime && <span className="text-xs text-muted-foreground">â†’{endTime}</span>}
            </div>
            <span className="text-xs text-muted-foreground capitalize">{dayLabel(appointment.scheduled_at)}</span>
            {service && <span className="text-xs text-muted-foreground block">{service.duration_minutes} min</span>}
          </div>

          {/* Cliente */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <User className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <span className="font-semibold truncate">{customer?.full_name ?? 'Sin nombre'}</span>
            </div>
            {customer?.phone && (
              <div className="flex items-center gap-1.5 mt-0.5">
                <Phone className="w-3 h-3 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">{customer.phone}</span>
              </div>
            )}
          </div>

          {/* Servicio */}
          <div className="flex-1 min-w-0 hidden sm:block">
            {service ? (
              <>
                <div className="flex items-center gap-1.5">
                  <Scissors className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <span className="text-sm truncate">{service.name}</span>
                </div>
                <div className="flex items-center gap-1 mt-0.5">
                  <DollarSign className="w-3 h-3 text-muted-foreground" />
                  <span className="text-xs font-semibold">
                    {Number(service.price).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </>
            ) : (
              <span className="text-xs text-muted-foreground">Sin servicio</span>
            )}
          </div>

          {/* Estado */}
          <div className="shrink-0">
            <span className={`text-xs px-2.5 py-1 rounded-full border font-medium ${cfg.badge}`}>
              {cfg.label}
            </span>
          </div>

          {/* CuÃ¡ndo se solicitÃ³ */}
          <div className="w-28 shrink-0 text-right hidden lg:block">
            <span className="text-xs text-muted-foreground" title={format(created, "d MMM yyyy HH:mm", { locale: es })}>
              {formatDistanceToNow(created, { locale: es, addSuffix: true })}
            </span>
          </div>

          {/* Chevron */}
          <div className="shrink-0 text-muted-foreground">
            {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </div>
        </div>
      </button>

      {/* Panel expandido */}
      {open && (
        <div className="mx-5 mb-4 rounded-xl border border-white/10 bg-white/3 overflow-hidden">
          <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-white/8">

            {/* Detalle de la cita */}
            <div className="p-4 space-y-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">Cita programada</p>
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-muted-foreground shrink-0" />
                  <span className="capitalize">
                    {format(scheduled, "EEEE d 'de' MMMM yyyy", { locale: es })}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-muted-foreground shrink-0" />
                  <span>
                    {format(scheduled, 'HH:mm')}
                    {endTime && ` â†’ ${endTime}`}
                    {service && ` (${service.duration_minutes} min)`}
                  </span>
                </div>
                {service && (
                  <div className="flex items-center gap-2">
                    <Scissors className="w-4 h-4 text-muted-foreground shrink-0" />
                    <span>{service.name}</span>
                  </div>
                )}
                {service && (
                  <div className="flex items-center gap-2">
                    <DollarSign className="w-4 h-4 text-muted-foreground shrink-0" />
                    <span className="font-semibold">
                      ${Number(service.price).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )}
                {appointment.notes && (
                  <div className="flex items-start gap-2 pt-1">
                    <MessageSquare className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                    <p className="text-muted-foreground italic text-xs">"{appointment.notes}"</p>
                  </div>
                )}
              </div>
            </div>

            {/* Detalle del cliente */}
            <div className="p-4 space-y-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">Cliente</p>
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-muted-foreground shrink-0" />
                  <span className="font-semibold">{customer?.full_name ?? 'Sin nombre'}</span>
                </div>
                {customer?.phone && (
                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-muted-foreground shrink-0" />
                    <a href={`tel:${customer.phone}`}
                      className="text-[var(--ds-accent)] hover:text-[var(--ds-accent-2)] transition-colors">
                      {customer.phone}
                    </a>
                  </div>
                )}
                <div className="flex items-start gap-2 pt-2 border-t border-white/8">
                  <TrendingUp className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-muted-foreground">Solicitud recibida</p>
                    <p className="text-xs font-medium">
                      {format(created, "d 'de' MMMM yyyy 'a las' HH:mm", { locale: es })}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      ({formatDistanceToNow(created, { locale: es, addSuffix: true })})
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Acciones â€” solo si estÃ¡ pendiente y el modo es manual */}
          {appointment.status === 'pendiente' && bookingMode === 'manual' && (
            <div className="flex gap-2 p-4 border-t border-white/8">
              <Button onClick={() => handle('confirmada')} disabled={isPending}
                className="flex-1 bg-[var(--ds-accent)] hover:bg-[var(--ds-accent-2)] text-[var(--ds-accent-fg)] shadow-[var(--shadow-accent)] gap-2">
                <CheckCircle2 className="w-4 h-4" /> Confirmar cita
              </Button>
              <Button variant="outline" onClick={() => handle('cancelada')} disabled={isPending}
                className="flex-1 border-white/10 hover:bg-red-500/10 hover:border-red-500/20 hover:text-red-400 gap-2">
                <XCircle className="w-4 h-4" /> Rechazar
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

