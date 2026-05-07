'use client'

import { useState, useTransition } from 'react'
import { format, parseISO } from 'date-fns'
import { User, Scissors, Trash2, CheckCircle2, Clock, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { updateAppointmentStatus, deleteAppointment, completeAppointmentWithPayment } from '@/lib/actions/appointments'
import { toast } from 'sonner'
import type { Database, AppointmentStatus } from '@/lib/supabase/types'

type Appointment = Pick<
  Database['public']['Tables']['appointments']['Row'],
  'id' | 'scheduled_at' | 'status' | 'notes' | 'reminder_sent' | 'customer_id' | 'service_id'
>
type Customer = Pick<Database['public']['Tables']['customers']['Row'], 'id' | 'full_name' | 'phone'>
type Service  = Pick<Database['public']['Tables']['services']['Row'],  'id' | 'name' | 'duration_minutes' | 'price'>

const STATUS_CONFIG: Record<AppointmentStatus, { label: string; className: string }> = {
  pendiente:  { label: 'Pendiente',  className: 'bg-amber-500/10 text-amber-400 border-amber-500/20' },
  confirmada: { label: 'Confirmada', className: 'bg-violet-500/10 text-violet-400 border-violet-500/20' },
  completada: { label: 'Completada', className: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' },
  cancelada:  { label: 'Cancelada',  className: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20' },
}

const NEXT_STATUS: Partial<Record<AppointmentStatus, AppointmentStatus>> = {
  pendiente:  'confirmada',
  confirmada: 'completada',
}

interface Props {
  appointment:     Appointment
  customer?:       Customer
  service?:        Service
  onCancelRequest?: (appointment: Appointment) => void
}

const PAY_OPTS_CARD = [
  { key: 'efectivo'      as const, label: 'Efectivo',     icon: '💵' },
  { key: 'tarjeta'       as const, label: 'Tarjeta',       icon: '💳' },
  { key: 'transferencia' as const, label: 'Transf.',       icon: '📱' },
]

export function AppointmentCard({ appointment, customer, service, onCancelRequest }: Props) {
  const [isPending, startTransition] = useTransition()
  const [payStep,   setPayStep]      = useState(false)
  const [payMethod, setPayMethod]    = useState<'efectivo'|'tarjeta'|'transferencia'|null>(null)

  const time       = format(parseISO(appointment.scheduled_at), 'HH:mm')
  const nextStatus = NEXT_STATUS[appointment.status]
  const isDone     = appointment.status === 'completada' || appointment.status === 'cancelada'
  const config     = STATUS_CONFIG[appointment.status]
  const price      = Number(service?.price ?? 0)

  function handleAdvance() {
    if (!nextStatus) return
    if (nextStatus === 'completada') { setPayStep(true); return }
    startTransition(async () => {
      const result = await updateAppointmentStatus(appointment.id, nextStatus)
      if (result?.error) toast.error(result.error)
    })
  }

  function handleConfirmPayment() {
    if (!payMethod) return
    startTransition(async () => {
      const result = await completeAppointmentWithPayment(appointment.id, payMethod, price)
      if (result?.error) toast.error(result.error)
      else { toast.success('Cita completada e ingreso registrado'); setPayStep(false) }
    })
  }

  function handleCancel() {
    if (onCancelRequest) {
      onCancelRequest(appointment)
      return
    }
    startTransition(async () => {
      const result = await updateAppointmentStatus(appointment.id, 'cancelada')
      if (result?.error) toast.error(result.error)
    })
  }

  function handleDelete() {
    if (!confirm('¿Eliminar esta cita? Esta acción no se puede deshacer.')) return
    startTransition(async () => {
      const result = await deleteAppointment(appointment.id)
      if (result?.error) toast.error(result.error)
      else toast.success('Cita eliminada')
    })
  }

  return (
    <div className={`rounded-2xl border border-white/10 bg-white/5 p-4 transition-all duration-200 ${isDone ? 'opacity-50' : 'hover:border-violet-500/20'}`}>
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-violet-500/10 border border-violet-500/20">
            <Clock className="w-4 h-4 text-violet-400" />
          </div>
          <div>
            <p className="text-xl font-bold tabular-nums">{time}</p>
            {service && <p className="text-xs text-muted-foreground">{service.duration_minutes} min</p>}
          </div>
        </div>
        <span className={`text-xs px-2.5 py-1 rounded-full border font-medium ${config.className}`}>
          {config.label}
        </span>
      </div>

      <div className="space-y-1.5 mb-4">
        <div className="flex items-center gap-2 text-sm">
          <User className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
          <span className="font-medium">{customer?.full_name ?? 'Sin nombre'}</span>
          {customer?.phone && <span className="text-muted-foreground text-xs">{customer.phone}</span>}
        </div>
        {service && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Scissors className="w-3.5 h-3.5 shrink-0" />
            <span>{service.name}</span>
            <span className="text-xs">${Number(service.price).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</span>
          </div>
        )}
        {appointment.notes && (
          <p className="text-xs text-muted-foreground pl-5">{appointment.notes}</p>
        )}
      </div>

      {payStep ? (
        <div>
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Método de pago</p>
            {price > 0 && (
              <p className="text-sm font-bold text-emerald-400">${price.toLocaleString('es-MX')}</p>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2 mb-3">
            {PAY_OPTS_CARD.map(opt => (
              <button key={opt.key} type="button" onClick={() => setPayMethod(opt.key)}
                className={`flex flex-col items-center gap-1 p-2.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                  payMethod === opt.key
                    ? 'border-violet-500/50 bg-violet-500/10 text-violet-300'
                    : 'border-white/10 text-muted-foreground hover:border-white/20'
                }`}>
                <span className="text-base">{opt.icon}</span>
                {opt.label}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => { setPayStep(false); setPayMethod(null) }}
              className="flex-1 border-white/10 hover:bg-white/5 text-xs">Cancelar</Button>
            <Button size="sm" onClick={handleConfirmPayment} disabled={!payMethod || isPending}
              className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs gap-1">
              <CheckCircle2 className="w-3 h-3" />
              {isPending ? 'Registrando...' : 'Confirmar cobro'}
            </Button>
          </div>
        </div>
      ) : !isDone ? (
        <div className="flex gap-2">
          {nextStatus && (
            <Button size="sm" onClick={handleAdvance} disabled={isPending}
              className="flex-1 bg-violet-600 hover:bg-violet-500 text-white text-xs gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Marcar {STATUS_CONFIG[nextStatus].label.toLowerCase()}
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={handleCancel} disabled={isPending}
            className="text-xs border-white/10 hover:bg-white/5 gap-1">
            <XCircle className="w-3.5 h-3.5" /> Cancelar
          </Button>
          <Button size="sm" variant="outline" onClick={handleDelete} disabled={isPending}
            className="border-white/10 hover:bg-red-500/10 hover:border-red-500/20 hover:text-red-400">
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      ) : (
        <Button size="sm" variant="outline" onClick={handleDelete} disabled={isPending}
          className="w-full text-xs border-white/10 hover:bg-red-500/10 hover:border-red-500/20 hover:text-red-400 gap-1.5">
          <Trash2 className="w-3 h-3" /> Eliminar
        </Button>
      )}
    </div>
  )
}
