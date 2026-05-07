'use client'

import { useState, useTransition, useMemo } from 'react'
import {
  format, addMonths, subMonths, startOfMonth, endOfMonth,
  startOfWeek, addDays, isSameMonth, isSameDay, isToday,
  isPast, startOfDay, parseISO, addMinutes, isBefore,
} from 'date-fns'
import { es } from 'date-fns/locale'
import { X, CalendarDays, User2, ChevronLeft, ChevronRight } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createAppointment, createCustomerAndAppointment } from '@/lib/actions/appointments'
import type { Database, StaffRow } from '@/lib/supabase/types'

type Customer = Pick<Database['public']['Tables']['customers']['Row'], 'id' | 'full_name' | 'phone'>
type Service  = Pick<Database['public']['Tables']['services']['Row'],  'id' | 'name' | 'duration_minutes' | 'price'>
type Appt     = Pick<Database['public']['Tables']['appointments']['Row'], 'scheduled_at' | 'service_id' | 'staff_id'>

interface Props {
  customers:            Customer[]
  services:             Service[]
  staff:                StaffRow[]
  existingAppointments?: Appt[]
  defaultDate:          Date
  onClose:              () => void
}

const selectClass = 'flex h-9 w-full rounded-xl border border-white/10 bg-[var(--bg-elevated)] text-[var(--text-primary)] px-3 text-sm focus:outline-none focus:border-[var(--ds-accent)] transition-colors [color-scheme:dark]'

// Genera franjas de 30 min desde 08:00 a 19:30
function getSlots(
  serviceDuration: number,
  existing: Appt[],
  date: Date,
  staffId: string,
  allServices: Service[],
): string[] {
  const DAY_START = 8 * 60
  const DAY_END   = 20 * 60
  const slots: string[] = []

  const dayAppts = existing.filter((a) => {
    if (!isSameDay(parseISO(a.scheduled_at), date)) return false
    if (staffId && staffId !== '' && a.staff_id !== staffId) return false
    return true
  }).map((a) => {
    const d = parseISO(a.scheduled_at)
    const start = d.getHours() * 60 + d.getMinutes()
    const svc = allServices.find((s) => s.id === a.service_id)
    return { start, end: start + (svc?.duration_minutes ?? 30) }
  })

  for (let t = DAY_START; t + serviceDuration <= DAY_END; t += 30) {
    const slotEnd = t + serviceDuration
    const conflict = dayAppts.some((a) => t < a.end && slotEnd > a.start)

    // Bloquear slots pasados si es hoy
    const slotDate = new Date(date)
    slotDate.setHours(Math.floor(t / 60), t % 60, 0, 0)
    if (isToday(date) && isBefore(slotDate, new Date())) continue

    if (!conflict) {
      slots.push(`${Math.floor(t / 60).toString().padStart(2, '0')}:${(t % 60).toString().padStart(2, '0')}`)
    }
  }
  return slots
}

export function AppointmentForm({ customers, services, staff, existingAppointments = [], defaultDate, onClose }: Props) {
  const [isPending, startTransition]      = useTransition()
  const [isNewCustomer, setIsNewCustomer] = useState(customers.length === 0)
  const [selectedServiceId, setServiceId] = useState('')
  const [selectedStaffId, setStaffId]     = useState('')

  // Date/time picker state
  const [pickerMonth, setPickerMonth] = useState(startOfMonth(defaultDate))
  const [selectedDate, setSelectedDate] = useState<Date | null>(defaultDate)
  const [selectedTime, setSelectedTime] = useState<string | null>(null)

  const activeStaff = staff.filter((s) => s.is_active)
  const service     = services.find((s) => s.id === selectedServiceId)

  const slots = useMemo(() => {
    if (!selectedDate) return []
    return getSlots(
      service?.duration_minutes ?? 30,
      existingAppointments,
      selectedDate,
      selectedStaffId,
      services,
    )
  }, [selectedDate, service, selectedStaffId, existingAppointments, services])

  // Valor final para el input hidden
  const scheduledAt = selectedDate && selectedTime
    ? `${format(selectedDate, 'yyyy-MM-dd')}T${selectedTime}:00`
    : ''

  // Días del calendario
  const calStart = startOfWeek(pickerMonth, { weekStartsOn: 1 })
  const calDays  = Array.from({ length: 42 }, (_, i) => addDays(calStart, i))

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!scheduledAt) { toast.error('Selecciona fecha y hora'); return }
    const formData = new FormData(e.currentTarget)
    formData.set('scheduled_at', scheduledAt)

    startTransition(async () => {
      const result = isNewCustomer
        ? await createCustomerAndAppointment(formData)
        : await createAppointment(formData)
      if (result?.error) { toast.error(result.error) }
      else { toast.success('Cita creada'); onClose() }
    })
  }

  return (
    <div className="rounded-2xl border border-[var(--ds-accent-line)] bg-violet-500/5 p-6 animate-slide-in-from-bottom">
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="w-4 h-4 text-[var(--ds-accent)]" />
            <p className="font-semibold">Nueva cita</p>
          </div>
          <button type="button" onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toggle cliente */}
        <div className="space-y-3">
          <div className="flex gap-2 p-1 rounded-xl bg-white/5 border border-white/10">
            <button type="button" onClick={() => setIsNewCustomer(false)} disabled={customers.length === 0}
              className={`flex-1 text-xs py-1.5 rounded-lg transition-all ${!isNewCustomer ? 'bg-[var(--ds-accent)] text-[var(--ds-accent-fg)]' : 'text-muted-foreground hover:text-foreground disabled:opacity-40'}`}>
              Cliente existente
            </button>
            <button type="button" onClick={() => setIsNewCustomer(true)}
              className={`flex-1 text-xs py-1.5 rounded-lg transition-all ${isNewCustomer ? 'bg-[var(--ds-accent)] text-[var(--ds-accent-fg)]' : 'text-muted-foreground hover:text-foreground'}`}>
              Cliente nuevo
            </button>
          </div>
          {!isNewCustomer ? (
            <div className="space-y-1.5">
              <Label htmlFor="customer_id" className="text-xs text-muted-foreground">Cliente</Label>
              <select id="customer_id" name="customer_id" className={selectClass}>
                <option value="">Sin asignar</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="new_customer_name" className="text-xs text-muted-foreground">Nombre *</Label>
                <Input id="new_customer_name" name="new_customer_name" placeholder="Nombre completo"
                  required={isNewCustomer} className="bg-white/5 border-white/10 focus:border-[var(--ds-accent)]" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new_customer_phone" className="text-xs text-muted-foreground">Teléfono</Label>
                <Input id="new_customer_phone" name="new_customer_phone" placeholder="555-0000"
                  className="bg-white/5 border-white/10 focus:border-[var(--ds-accent)]" />
              </div>
            </div>
          )}
        </div>

        {/* Servicio + Empleado */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="service_id" className="text-xs text-muted-foreground">Servicio</Label>
            <select id="service_id" name="service_id" className={selectClass}
              value={selectedServiceId}
              onChange={(e) => { setServiceId(e.target.value); setSelectedTime(null) }}>
              <option value="">Sin especificar</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>{s.name} · {s.duration_minutes}min</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="staff_id" className="text-xs text-muted-foreground">
              <User2 className="w-3 h-3 inline mr-1" /> Empleado
            </Label>
            <select id="staff_id" name="staff_id" className={selectClass}
              value={selectedStaffId}
              onChange={(e) => { setStaffId(e.target.value); setSelectedTime(null) }}>
              <option value="">Sin asignar</option>
              {activeStaff.map((s) => (
                <option key={s.id} value={s.id}>{s.full_name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* â”€â”€ PICKER VISUAL DE FECHA â”€â”€ */}
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Fecha y hora *</Label>

          <div className="rounded-xl border border-white/10 bg-white/5 overflow-hidden">
            {/* Cabecera del mes */}
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/8">
              <button type="button" onClick={() => setPickerMonth(subMonths(pickerMonth, 1))}
                className="p-1 rounded-lg hover:bg-white/10 transition-colors text-muted-foreground hover:text-foreground">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-semibold capitalize">
                {format(pickerMonth, 'MMMM yyyy', { locale: es })}
              </span>
              <button type="button" onClick={() => setPickerMonth(addMonths(pickerMonth, 1))}
                className="p-1 rounded-lg hover:bg-white/10 transition-colors text-muted-foreground hover:text-foreground">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Días de la semana */}
            <div className="grid grid-cols-7 border-b border-white/8">
              {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => (
                <div key={d} className="text-center text-xs text-muted-foreground py-2 font-medium">{d}</div>
              ))}
            </div>

            {/* Días */}
            <div className="grid grid-cols-7 p-2 gap-1">
              {calDays.map((day) => {
                const inMonth  = isSameMonth(day, pickerMonth)
                const isSelected = selectedDate && isSameDay(day, selectedDate)
                const isDisabled = isPast(startOfDay(day)) && !isToday(day)
                const hasAppts = existingAppointments.some((a) => isSameDay(parseISO(a.scheduled_at), day))

                return (
                  <button
                    key={day.toISOString()}
                    type="button"
                    disabled={isDisabled || !inMonth}
                    onClick={() => { setSelectedDate(day); setSelectedTime(null) }}
                    className={`relative flex flex-col items-center justify-center h-9 rounded-lg text-sm transition-all ${
                      !inMonth || isDisabled
                        ? 'opacity-25 cursor-not-allowed'
                        : isSelected
                          ? 'bg-[var(--ds-accent)] text-[var(--ds-accent-fg)] font-semibold shadow-lg shadow-violet-500/20'
                          : isToday(day)
                            ? 'border border-violet-500/50 text-[var(--ds-accent)] hover:bg-[var(--ds-accent-bg)]'
                            : 'hover:bg-white/10 text-foreground'
                    }`}
                  >
                    {format(day, 'd')}
                    {hasAppts && inMonth && !isSelected && (
                      <span className="absolute bottom-1 w-1 h-1 rounded-full bg-violet-400" />
                    )}
                  </button>
                )
              })}
            </div>

            {/* Slots de hora */}
            {selectedDate && (
              <div className="border-t border-white/8 p-3">
                <p className="text-xs text-muted-foreground mb-2 capitalize">
                  {format(selectedDate, "EEEE d 'de' MMMM", { locale: es })}
                  {service && ` · ${service.duration_minutes} min`}
                </p>
                {slots.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-3">
                    No hay horarios disponibles para este día
                  </p>
                ) : (
                  <div className="grid grid-cols-5 gap-1.5">
                    {slots.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setSelectedTime(slot)}
                        className={`py-2 rounded-lg text-xs font-semibold tabular-nums transition-all ${
                          selectedTime === slot
                            ? 'bg-[var(--ds-accent)] text-[var(--ds-accent-fg)] shadow-lg shadow-violet-500/20'
                            : 'bg-white/5 border border-white/10 text-foreground hover:bg-[var(--ds-accent-bg)] hover:border-[var(--ds-accent-line)]'
                        }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Resumen de selección */}
          {selectedDate && selectedTime && (
            <p className="text-xs text-[var(--ds-accent)] flex items-center gap-1.5">
              <CalendarDays className="w-3 h-3" />
              {format(selectedDate, "d 'de' MMMM", { locale: es })} a las {selectedTime}
            </p>
          )}
        </div>

        {/* Input hidden con el valor final */}
        <input type="hidden" name="scheduled_at" value={scheduledAt} />

        {/* Notas */}
        <div className="space-y-1.5">
          <Label htmlFor="notes" className="text-xs text-muted-foreground">Notas</Label>
          <Input id="notes" name="notes" placeholder="Notas opcionales..."
            className="bg-white/5 border-white/10 focus:border-[var(--ds-accent)]" />
        </div>

        <div className="flex gap-2 pt-2 border-t border-white/10">
          <Button type="button" variant="outline" onClick={onClose} disabled={isPending}
            className="flex-1 border-white/10 hover:bg-white/5">Cancelar</Button>
          <Button type="submit" disabled={isPending || !scheduledAt}
            className="flex-1 bg-[var(--ds-accent)] hover:bg-[var(--ds-accent-2)] text-[var(--ds-accent-fg)] shadow-[var(--shadow-accent)] disabled:opacity-50">
            {isPending ? 'Guardando...' : 'Crear cita'}
          </Button>
        </div>
      </form>
    </div>
  )
}

