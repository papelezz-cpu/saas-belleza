'use client'

import { useState, useTransition } from 'react'
import { addDays, format, isSameDay, parseISO, isToday, startOfDay } from 'date-fns'
import { es } from 'date-fns/locale'
import { createPublicAppointment } from '@/lib/actions/bookings'
import {
  Scissors, Clock, DollarSign, ChevronRight, ChevronLeft,
  User, Phone, CheckCircle2, AlertCircle, Loader2, CalendarDays,
  StickyNote, Users2, Shuffle,
} from 'lucide-react'

type Tenant = {
  id: string; name: string; brand_color: string
  booking_mode: string; business_type: string
}
type Service = {
  id: string; name: string; description: string | null
  duration_minutes: number; price: number
}
type ExistingAppt = { scheduled_at: string; service_id: string | null; staff_id: string | null }
type StaffMember  = { id: string; full_name: string; speciality: string | null }
type StaffService = { staff_id: string; service_id: string }

interface Props {
  tenant:               Tenant
  services:             Service[]
  existingAppointments: ExistingAppt[]
  staff:                StaffMember[]
  staffServices:        StaffService[]
}

function getAvailableSlots(
  serviceDuration: number,
  existingAppts:   ExistingAppt[],
  selectedDate:    Date,
  allServices:     Service[],
  staffId:         string | null, // null = todos
): string[] {
  const DAY_START = 9 * 60
  const DAY_END   = 19 * 60
  const slots: string[] = []

  const relevant = existingAppts.filter((a) => {
    if (!isSameDay(parseISO(a.scheduled_at), selectedDate)) return false
    if (staffId && staffId !== 'auto' && a.staff_id !== staffId) return false
    return true
  })

  const dayAppts = relevant.map((a) => {
    const d        = parseISO(a.scheduled_at)
    const start    = d.getHours() * 60 + d.getMinutes()
    const svc      = allServices.find((s) => s.id === a.service_id)
    const duration = svc?.duration_minutes ?? 30
    return { start, end: start + duration }
  })

  for (let t = DAY_START; t + serviceDuration <= DAY_END; t += 30) {
    const slotEnd  = t + serviceDuration
    const conflict = dayAppts.some((a) => t < a.end && slotEnd > a.start)
    if (!conflict) {
      const h = Math.floor(t / 60).toString().padStart(2, '0')
      const m = (t % 60).toString().padStart(2, '0')
      slots.push(`${h}:${m}`)
    }
  }
  return slots
}

export function BookingPage({ tenant, services, existingAppointments, staff, staffServices }: Props) {
  const [step, setStep]             = useState<1 | 2 | 3 | 4>(1)
  const [selectedService, setService] = useState<Service | null>(null)
  const [selectedStaff, setStaff]   = useState<StaffMember | 'auto' | null>(null)
  const [selectedDate, setDate]     = useState<Date | null>(null)
  const [selectedTime, setTime]     = useState<string | null>(null)
  const [name, setName]             = useState('')
  const [phone, setPhone]           = useState('')
  const [notes, setNotes]           = useState('')
  const [result, setResult]         = useState<{ status: string } | null>(null)
  const [error, setError]           = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const accent = tenant.brand_color ?? '#7c3aed'

  const availableDays = Array.from({ length: 30 }, (_, i) => addDays(startOfDay(new Date()), i))

  // Empleados que ofrecen el servicio seleccionado
  const staffForService = selectedService
    ? staff.filter((s) => staffServices.some((ss) => ss.staff_id === s.id && ss.service_id === selectedService.id))
    : []

  const selectedStaffId = selectedStaff === 'auto' ? 'auto' : selectedStaff?.id ?? null

  const slots = selectedService && selectedDate
    ? getAvailableSlots(selectedService.duration_minutes, existingAppointments, selectedDate, services, selectedStaffId)
    : []

  async function handleSubmit() {
    if (!selectedService || !selectedDate || !selectedTime || !name) return
    setError(null)

    const formData = new FormData()
    formData.set('tenant_id',  tenant.id)
    formData.set('service_id', selectedService.id)
    formData.set('staff_id',   selectedStaffId ?? 'auto')
    formData.set('date',       format(selectedDate, 'yyyy-MM-dd'))
    formData.set('time',       selectedTime)
    formData.set('name',       name)
    formData.set('phone',      phone)
    formData.set('notes',      notes)

    startTransition(async () => {
      const res = await createPublicAppointment(formData)
      if (res.error) { setError(res.error) }
      else { setResult({ status: res.status! }); setStep(4) }
    })
  }

  const btnStyle = { backgroundColor: accent, boxShadow: `0 8px 24px ${accent}30` }

  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col">
      {/* Header */}
      <header className="border-b border-white/8 bg-zinc-900/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-xl mx-auto px-5 py-4 flex items-center gap-3">
          <div className="flex items-center justify-center w-9 h-9 rounded-xl shrink-0"
            style={{ backgroundColor: `${accent}25`, border: `1px solid ${accent}40` }}>
            <Scissors className="w-4 h-4" style={{ color: accent }} />
          </div>
          <div>
            <p className="font-semibold text-sm text-white">{tenant.name}</p>
            <p className="text-xs text-zinc-400">Reserva de cita en línea</p>
          </div>
        </div>
      </header>

      {/* Indicador de pasos — ahora son 4 */}
      {step < 4 && (
        <div className="max-w-xl mx-auto w-full px-5 pt-6">
          <div className="flex items-center gap-1.5">
            {[
              { n: 1, label: 'Servicio' },
              { n: 2, label: 'Empleado' },
              { n: 3, label: 'Fecha y hora' },
              { n: 4, label: 'Tus datos' },
            ].map(({ n, label }, idx, arr) => (
              <div key={n} className="flex items-center gap-1.5 flex-1">
                <div className="flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold shrink-0 transition-all"
                  style={step === n
                    ? { backgroundColor: `${accent}30`, color: accent, border: `1px solid ${accent}50` }
                    : step > n
                      ? { backgroundColor: '#10b98120', color: '#10b981' }
                      : { backgroundColor: 'rgba(255,255,255,0.05)', color: '#71717a' }}>
                  {step > n ? <CheckCircle2 className="w-4 h-4" /> : n}
                </div>
                <span className={`text-xs ${step === n ? 'text-white' : 'text-zinc-500'}`}>{label}</span>
                {idx < arr.length - 1 && <div className="flex-1 h-px bg-white/10" />}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="max-w-xl mx-auto w-full px-5 py-6 flex-1">

        {/* ── PASO 1: Servicio ── */}
        {step === 1 && (
          <div className="space-y-4 animate-fade-in">
            <div>
              <h1 className="text-xl font-bold text-white">¿Qué servicio necesitas?</h1>
              <p className="text-sm text-zinc-400 mt-1">Selecciona el servicio que deseas reservar</p>
            </div>
            {services.length === 0 ? (
              <p className="text-center py-12 text-zinc-500">No hay servicios disponibles.</p>
            ) : (
              <div className="space-y-3">
                {services.map((svc) => (
                  <button key={svc.id} onClick={() => { setService(svc); setStaff(null); setDate(null); setTime(null); setStep(2) }}
                    className="w-full text-left p-4 rounded-2xl border border-white/10 bg-white/5 hover:bg-white/8 hover:border-white/20 transition-all group">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-white">{svc.name}</p>
                        {svc.description && <p className="text-xs text-zinc-400 mt-0.5 line-clamp-1">{svc.description}</p>}
                        <div className="flex items-center gap-3 mt-2">
                          <span className="flex items-center gap-1 text-xs text-zinc-400">
                            <Clock className="w-3.5 h-3.5" /> {svc.duration_minutes} min
                          </span>
                          <span className="flex items-center gap-1 text-sm font-bold text-white">
                            <DollarSign className="w-3.5 h-3.5 text-zinc-400" />
                            {Number(svc.price).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="w-5 h-5 text-zinc-500 group-hover:text-white transition-colors shrink-0" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── PASO 2: Empleado ── */}
        {step === 2 && selectedService && (
          <div className="space-y-4 animate-fade-in">
            <div className="flex items-center gap-3">
              <button onClick={() => setStep(1)} className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div>
                <h1 className="text-xl font-bold text-white">¿Con quién?</h1>
                <p className="text-sm text-zinc-400 mt-0.5">{selectedService.name}</p>
              </div>
            </div>

            <div className="space-y-3">
              {/* Opción sin preferencia */}
              <button
                onClick={() => { setStaff('auto'); setDate(null); setTime(null); setStep(3) }}
                className={`w-full text-left p-4 rounded-2xl border transition-all ${
                  selectedStaff === 'auto'
                    ? 'border-white/30 bg-white/10'
                    : 'border-white/10 bg-white/5 hover:bg-white/8 hover:border-white/20'
                }`}>
                <div className="flex items-center gap-3">
                  <div className="flex items-center justify-center w-11 h-11 rounded-full bg-white/10 shrink-0">
                    <Shuffle className="w-5 h-5 text-zinc-400" />
                  </div>
                  <div>
                    <p className="font-semibold text-white">Sin preferencia</p>
                    <p className="text-xs text-zinc-400 mt-0.5">El sistema asignará al empleado más disponible</p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-zinc-500 ml-auto shrink-0" />
                </div>
              </button>

              {/* Empleados disponibles para este servicio */}
              {staffForService.length > 0 && (
                <>
                  <p className="text-xs text-zinc-500 uppercase tracking-widest px-1">O elige uno específico</p>
                  {staffForService.map((member) => {
                    const initials = member.full_name.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase()
                    return (
                      <button key={member.id}
                        onClick={() => { setStaff(member); setDate(null); setTime(null); setStep(3) }}
                        className="w-full text-left p-4 rounded-2xl border border-white/10 bg-white/5 hover:bg-white/8 hover:border-white/20 transition-all group">
                        <div className="flex items-center gap-3">
                          <div className="flex items-center justify-center w-11 h-11 rounded-full bg-violet-500/20 border border-violet-500/30 shrink-0 text-sm font-bold text-violet-300">
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-white">{member.full_name}</p>
                            {member.speciality && <p className="text-xs text-zinc-400 mt-0.5">{member.speciality}</p>}
                          </div>
                          <ChevronRight className="w-5 h-5 text-zinc-500 group-hover:text-white transition-colors ml-auto shrink-0" />
                        </div>
                      </button>
                    )
                  })}
                </>
              )}
            </div>
          </div>
        )}

        {/* ── PASO 3: Fecha y hora ── */}
        {step === 3 && selectedService && (
          <div className="space-y-5 animate-fade-in">
            <div className="flex items-center gap-3">
              <button onClick={() => setStep(2)} className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div>
                <h1 className="text-xl font-bold text-white">Elige fecha y hora</h1>
                <p className="text-sm text-zinc-400 mt-0.5">
                  {selectedService.name}
                  {selectedStaff !== 'auto' && selectedStaff && ` · ${selectedStaff.full_name}`}
                </p>
              </div>
            </div>

            {/* Selector de fecha */}
            <div>
              <p className="text-xs text-zinc-500 uppercase tracking-widest mb-3">Fecha</p>
              <div className="flex gap-2 overflow-x-auto pb-2">
                {availableDays.map((day) => {
                  const active = selectedDate && isSameDay(day, selectedDate)
                  const today  = isToday(day)
                  return (
                    <button key={day.toISOString()} onClick={() => { setDate(day); setTime(null) }}
                      className={`flex flex-col items-center px-3 py-2.5 rounded-xl border shrink-0 min-w-[60px] transition-all ${
                        active ? 'text-white' : 'border-white/10 bg-white/5 text-zinc-400 hover:bg-white/8 hover:text-white'
                      }`}
                      style={active ? { backgroundColor: `${accent}25`, borderColor: `${accent}50`, color: accent } : {}}>
                      <span className="text-xs font-medium capitalize">
                        {today ? 'Hoy' : format(day, 'EEE', { locale: es })}
                      </span>
                      <span className="text-lg font-bold leading-tight mt-0.5">{format(day, 'd')}</span>
                      <span className="text-xs opacity-60">{format(day, 'MMM', { locale: es })}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Slots de hora */}
            {selectedDate && (
              <div>
                <p className="text-xs text-zinc-500 uppercase tracking-widest mb-3">Hora disponible</p>
                {slots.length === 0 ? (
                  <div className="text-center py-8 rounded-2xl border border-dashed border-white/10 text-zinc-500 text-sm">
                    No hay horarios disponibles para este día
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-2">
                    {slots.map((slot) => {
                      const active = selectedTime === slot
                      return (
                        <button key={slot} onClick={() => setTime(slot)}
                          className={`py-2.5 rounded-xl border text-sm font-semibold tabular-nums transition-all ${
                            active ? 'text-white' : 'border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10 hover:text-white'
                          }`}
                          style={active ? { backgroundColor: `${accent}25`, borderColor: `${accent}50`, color: accent } : {}}>
                          {slot}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {selectedDate && selectedTime && (
              <button onClick={() => setStep(4)} style={btnStyle}
                className="w-full py-3.5 rounded-2xl text-white font-semibold text-sm transition-all hover:opacity-90">
                Continuar →
              </button>
            )}
          </div>
        )}

        {/* ── PASO 4: Datos del cliente ── */}
        {step === 4 && selectedService && selectedDate && selectedTime && !result && (
          <div className="space-y-5 animate-fade-in">
            <div className="flex items-center gap-3">
              <button onClick={() => setStep(3)} className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors">
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div>
                <h1 className="text-xl font-bold text-white">Tus datos</h1>
                <p className="text-sm text-zinc-400 mt-0.5">Solo necesitamos tu nombre para reservar</p>
              </div>
            </div>

            {/* Resumen */}
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm">
                <CalendarDays className="w-4 h-4 text-zinc-400 shrink-0" />
                <span className="text-white capitalize font-medium">
                  {format(selectedDate, "EEEE d 'de' MMMM", { locale: es })} a las {selectedTime}
                </span>
              </div>
              <div className="flex items-center gap-2 text-sm text-zinc-400">
                <Scissors className="w-4 h-4 shrink-0" />
                <span>{selectedService.name} · {selectedService.duration_minutes} min</span>
              </div>
              {selectedStaff !== 'auto' && selectedStaff && (
                <div className="flex items-center gap-2 text-sm text-zinc-400">
                  <Users2 className="w-4 h-4 shrink-0" />
                  <span>{selectedStaff.full_name}</span>
                </div>
              )}
              {selectedStaff === 'auto' && (
                <div className="flex items-center gap-2 text-sm text-zinc-400">
                  <Shuffle className="w-4 h-4 shrink-0" />
                  <span>Empleado asignado automáticamente</span>
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs text-zinc-400">Nombre completo *</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                  <input type="text" placeholder="Tu nombre" value={name} onChange={(e) => setName(e.target.value)} required
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-zinc-600 text-sm focus:outline-none focus:border-white/30 transition-colors" />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-zinc-400">Teléfono <span className="text-zinc-600">(opcional)</span></label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
                  <input type="tel" placeholder="555-0000" value={phone} onChange={(e) => setPhone(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-zinc-600 text-sm focus:outline-none focus:border-white/30 transition-colors" />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-zinc-400">Notas <span className="text-zinc-600">(opcional)</span></label>
                <div className="relative">
                  <StickyNote className="absolute left-3 top-3.5 w-4 h-4 text-zinc-500" />
                  <textarea placeholder="Preferencias u otra información..." value={notes} onChange={(e) => setNotes(e.target.value)} rows={2}
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-zinc-600 text-sm focus:outline-none focus:border-white/30 transition-colors resize-none" />
                </div>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2.5 rounded-xl bg-red-500/10 border border-red-500/20 px-4 py-3">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <p className="text-sm text-red-400">{error}</p>
              </div>
            )}

            <button onClick={handleSubmit} disabled={!name.trim() || isPending} style={btnStyle}
              className="w-full py-3.5 rounded-2xl text-white font-semibold text-sm transition-all hover:opacity-90 disabled:opacity-40 flex items-center justify-center gap-2">
              {isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> Reservando...</> : 'Confirmar reserva'}
            </button>
            <p className="text-center text-xs text-zinc-600">No necesitas crear una cuenta para reservar</p>
          </div>
        )}

        {/* ── PASO 5: Confirmación ── */}
        {result && selectedService && selectedDate && selectedTime && (
          <div className="flex flex-col items-center justify-center py-12 text-center animate-fade-in">
            <div className="flex items-center justify-center w-20 h-20 rounded-full mb-6"
              style={{ backgroundColor: result.status === 'confirmada' ? '#10b98120' : '#f59e0b20' }}>
              <CheckCircle2 className="w-10 h-10" style={{ color: result.status === 'confirmada' ? '#10b981' : '#f59e0b' }} />
            </div>
            <h1 className="text-2xl font-bold text-white mb-2">
              {result.status === 'confirmada' ? '¡Cita confirmada!' : '¡Solicitud enviada!'}
            </h1>
            <p className="text-zinc-400 text-sm max-w-xs mb-6">
              {result.status === 'confirmada'
                ? `Te esperamos el ${format(selectedDate, "d 'de' MMMM", { locale: es })} a las ${selectedTime} en ${tenant.name}.`
                : `Tu solicitud fue recibida. ${tenant.name} la revisará y te confirmará próximamente.`}
            </p>
            <div className="w-full rounded-2xl border border-white/10 bg-white/5 p-5 text-left space-y-3 mb-8">
              <div className="flex items-center gap-2 text-sm">
                <CalendarDays className="w-4 h-4 text-zinc-400" />
                <span className="text-white capitalize">{format(selectedDate, "EEEE d 'de' MMMM", { locale: es })} — {selectedTime}</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-zinc-400">
                <Scissors className="w-4 h-4" /> <span>{selectedService.name} · {selectedService.duration_minutes} min</span>
              </div>
              {selectedStaff !== 'auto' && selectedStaff && (
                <div className="flex items-center gap-2 text-sm text-zinc-400">
                  <Users2 className="w-4 h-4" /> <span>{selectedStaff.full_name}</span>
                </div>
              )}
            </div>
            <button onClick={() => { setStep(1); setService(null); setStaff(null); setDate(null); setTime(null); setName(''); setPhone(''); setNotes(''); setResult(null) }}
              className="text-sm underline underline-offset-4 transition-colors" style={{ color: accent }}>
              Hacer otra reserva
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
