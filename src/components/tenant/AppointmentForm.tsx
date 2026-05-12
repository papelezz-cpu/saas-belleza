'use client'

import { useState, useTransition, useMemo, useEffect } from 'react'
import {
  format, addMonths, subMonths, startOfMonth,
  startOfWeek, addDays, isSameMonth, isSameDay, isToday,
  isPast, startOfDay, parseISO, addMinutes, isBefore,
} from 'date-fns'
import { es } from 'date-fns/locale'
import { X, CalendarDays, ChevronLeft, ChevronRight, Users, Lock, Shuffle, CheckCircle2, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { createAppointment, createCustomerAndAppointment } from '@/lib/actions/appointments'
import { createGroupBooking } from '@/lib/actions/bookings'
import { findGroupSlots, type GroupSlotOption } from '@/lib/group-slots'
import type { Database, StaffRow } from '@/lib/supabase/types'

type BookingType = 'individual' | 'separate' | 'same_staff' | 'auto_assign'
type Customer    = Pick<Database['public']['Tables']['customers']['Row'], 'id' | 'full_name' | 'phone'>
type Service     = Pick<Database['public']['Tables']['services']['Row'],  'id' | 'name' | 'duration_minutes' | 'price'>
type Appt        = Pick<Database['public']['Tables']['appointments']['Row'], 'scheduled_at' | 'service_id' | 'staff_id'>

interface Props {
  customers:             Customer[]
  services:              Service[]
  staff:                 StaffRow[]
  staffServices?:        { staff_id: string; service_id: string }[]
  existingAppointments?: Appt[]
  defaultDate:           Date
  tenantId?:             string
  onClose:               () => void
}

/* ── Helpers ─────────────────────────────────────────────────── */
function toMin(t: string) { const [h, m] = t.split(':').map(Number); return h * 60 + m }
function padTime(t: number) { return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` }

function getSlots(dur: number, existing: Appt[], date: Date, staffId: string, allSvcs: Service[]): string[] {
  const DAY_START = 8 * 60, DAY_END = 20 * 60
  const dayAppts = existing.filter(a => {
    const d = parseISO(a.scheduled_at)
    const sameDay = d.getUTCFullYear() === date.getFullYear() && d.getUTCMonth() === date.getMonth() && d.getUTCDate() === date.getDate()
    return sameDay && (!staffId || a.staff_id === staffId)
  }).map(a => {
    const d = parseISO(a.scheduled_at)
    const s = d.getUTCHours() * 60 + d.getUTCMinutes()
    return { s, e: s + (allSvcs.find(v => v.id === a.service_id)?.duration_minutes ?? 30) }
  })

  const out: string[] = []
  for (let t = DAY_START; t + dur <= DAY_END; t += 30) {
    if (dayAppts.some(a => t < a.e && t + dur > a.s)) continue
    const slotDate = new Date(date)
    slotDate.setHours(Math.floor(t / 60), t % 60, 0, 0)
    if (isToday(date) && isBefore(slotDate, new Date())) continue
    out.push(padTime(t))
  }
  return out
}

function makeLocalIso(date: Date, timeHHMM: string): string {
  const [h, m] = timeHHMM.split(':').map(Number)
  // Dashboard: usa hora local del negocio (no UTC) para display correcto en agenda
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), h, m).toISOString()
}

const STEP_LABELS = ['Personas', 'Servicio', 'Fecha y hora', 'Cliente']

export function AppointmentForm({
  customers, services, staff, staffServices = [],
  existingAppointments = [], defaultDate, tenantId, onClose,
}: Props) {
  const [isPending, startT] = useTransition()

  /* ── Paso actual ── */
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)

  /* ── Paso 1: personas + tipo ── */
  const [groupSize, setGroupSize]  = useState(1)
  const [bookingType, setBT]       = useState<BookingType>('individual')

  /* ── Paso 2: servicios ── */
  const [perSvcs, setPerSvcs] = useState<(string)[]>([''])  // service IDs per person

  /* ── Paso 3: fecha / hora ── */
  const [staffId, setStaffId]          = useState('')
  const [pickerMonth, setPickerMonth]  = useState(startOfMonth(defaultDate))
  const [date, setDate]                = useState<Date | null>(defaultDate)
  const [perTimes, setPerTimes]        = useState<(string | null)[]>([null])
  const [groupOption, setGroupOption]  = useState<GroupSlotOption | null>(null)

  /* ── Paso 4: clientes ── */
  const [modes,    setModes]    = useState<('existing' | 'new')[]>(['existing'])
  const [custIds,  setCustIds]  = useState<string[]>([''])
  const [newNames, setNewNames] = useState<string[]>([''])
  const [newPhones,setNewPhones]= useState<string[]>([''])
  const [notes,    setNotes]    = useState('')

  /* Sync arrays when groupSize changes */
  useEffect(() => {
    const fill = <T,>(arr: T[], def: T): T[] =>
      arr.length >= groupSize ? arr.slice(0, groupSize) : [...arr, ...Array(groupSize - arr.length).fill(def)]
    setPerSvcs(prev => fill(prev, ''))
    setPerTimes(prev => fill(prev, null))
    setModes(prev   => fill(prev, 'existing'))
    setCustIds(prev => fill(prev, ''))
    setNewNames(prev => fill(prev, ''))
    setNewPhones(prev => fill(prev, ''))
    if (groupSize === 1) setBT('individual')
  }, [groupSize])

  useEffect(() => {
    if (bookingType === 'auto_assign') setStaffId('')
    setPerTimes(Array(groupSize).fill(null))
    setGroupOption(null)
  }, [bookingType])

  /* ── Derived ── */
  const activeStaff = staff.filter(s => s.is_active)

  const eligibleAll = useMemo(() => {
    const ids = [...new Set(perSvcs.filter(Boolean))]
    if (!ids.length || !staffServices.length) return activeStaff
    return activeStaff.filter(m => ids.every(sid => staffServices.some(ss => ss.staff_id === m.id && ss.service_id === sid)))
  }, [perSvcs, staffServices, activeStaff])

  const eligibleForFirst = useMemo(() => {
    if (!perSvcs[0] || !staffServices.length) return activeStaff
    return activeStaff.filter(m => staffServices.some(ss => ss.staff_id === m.id && ss.service_id === perSvcs[0]))
  }, [perSvcs, staffServices, activeStaff])

  const eligibleStaff = bookingType === 'same_staff' ? eligibleAll : eligibleForFirst

  const maxDur = Math.max(...perSvcs.map(id => services.find(s => s.id === id)?.duration_minutes ?? 30), 30)

  const groupStaffIds = (() => {
    if (bookingType === 'same_staff' && staffId) return [staffId]
    if (bookingType === 'auto_assign') return eligibleForFirst.map(s => s.id)
    return []
  })()

  const groupOptions = useMemo(() => {
    if (!date || groupSize < 2) return []
    if (bookingType !== 'same_staff' && bookingType !== 'auto_assign') return []
    if (!groupStaffIds.length) return []
    return findGroupSlots(groupSize, maxDur, existingAppointments as Parameters<typeof findGroupSlots>[2], date, services as Parameters<typeof findGroupSlots>[4], groupStaffIds, [])
  }, [date, groupSize, bookingType, staffId, maxDur, existingAppointments])

  const slotsP0 = useMemo(() => {
    if (!date || bookingType === 'same_staff' || bookingType === 'auto_assign') return []
    const svc = services.find(s => s.id === perSvcs[0])
    return getSlots(svc?.duration_minutes ?? 30, existingAppointments, date, staffId, services)
  }, [date, perSvcs, staffId, existingAppointments])

  /* ── Calendar ── */
  const calStart = startOfWeek(pickerMonth, { weekStartsOn: 1 })
  const calDays  = Array.from({ length: 42 }, (_, i) => addDays(calStart, i))

  /* ── Validation ── */
  const canNext =
    step === 1 ? true :
    step === 2 ? perSvcs.every(id => id !== '') :
    step === 3 ? (
      bookingType === 'individual' || bookingType === 'separate'
        ? !!(date && perTimes[0])
        : !!(date && groupOption)
    ) :
    step === 4 ? (
      groupSize === 1
        ? (modes[0] === 'existing' ? true : newNames[0].trim().length > 0)
        : modes.every((m, i) => m === 'existing' || newNames[i].trim().length > 0)
    ) : false

  /* ── Submit ── */
  async function handleSubmit() {
    if (!date) return
    startT(async () => {
      try {
        if (groupSize === 1) {
          /* Individual */
          const fd = new FormData()
          fd.set('service_id', perSvcs[0])
          fd.set('staff_id', staffId)
          fd.set('scheduled_at', makeLocalIso(date, perTimes[0]!))
          fd.set('notes', notes)

          const result = modes[0] === 'existing'
            ? (() => { fd.set('customer_id', custIds[0]); return createAppointment(fd) })()
            : (() => { fd.set('new_customer_name', newNames[0]); fd.set('new_customer_phone', newPhones[0]); return createCustomerAndAppointment(fd) })()

          const res = await result
          if (res?.error) { toast.error(res.error); return }
          toast.success('Cita creada')
          onClose()
        } else {
          /* Grupo */
          if (!tenantId) { toast.error('Error de configuración. Recarga la página.'); return }

          const payloads = Array.from({ length: groupSize }, (_, i) => {
            let scheduledAt: string
            if (bookingType === 'separate') {
              scheduledAt = makeLocalIso(date, perTimes[i]!)
            } else {
              const asgn = groupOption!.assignments[i]
              scheduledAt = makeLocalIso(date, asgn.time)
            }
            const assignedStaffId = (bookingType === 'same_staff' || bookingType === 'separate') ? staffId : (groupOption?.assignments[i]?.staffId ?? '')
            return {
              name:       modes[i] === 'new' ? newNames[i] : (customers.find(c => c.id === custIds[i])?.full_name ?? ''),
              phone:      modes[i] === 'new' ? newPhones[i] : (customers.find(c => c.id === custIds[i])?.phone ?? ''),
              email:      '',
              serviceId:  perSvcs[i],
              staffId:    assignedStaffId,
              scheduledAt,
            }
          })

          const fd = new FormData()
          fd.set('tenant_id', tenantId)
          fd.set('group_id', crypto.randomUUID())
          fd.set('source', 'dashboard')
          fd.set('persons', JSON.stringify(payloads))

          const res = await createGroupBooking(fd)
          if (res?.error) { toast.error(res.error); return }
          toast.success(`${groupSize} citas creadas`)
          onClose()
        }
      } catch { toast.error('Ocurrió un error. Intenta de nuevo.') }
    })
  }

  /* ── Shared style tokens ── */
  const T = {
    card:    'rounded-xl border border-white/10 bg-white/5 p-4',
    input:   'flex h-9 w-full rounded-xl border border-white/10 bg-[var(--bg-elevated)] text-[var(--text-primary)] px-3 text-sm focus:outline-none focus:border-[var(--ds-accent)] transition-colors [color-scheme:dark]',
    label:   'text-xs text-muted-foreground mb-1.5 block',
    muted:   'text-xs text-muted-foreground',
  }

  return (
    <div className="rounded-2xl border border-[var(--ds-accent-line)] bg-violet-500/5 overflow-hidden">

      {/* ── Header ── */}
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <CalendarDays className="w-4 h-4 text-[var(--ds-accent)]" />
          <p className="font-semibold text-sm">Nueva cita</p>
        </div>
        <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* ── Step indicator ── */}
      <div className="flex items-center gap-0 px-5 py-3 border-b border-white/8">
        {STEP_LABELS.map((label, i) => {
          const n    = i + 1
          const done = n < step
          const active = n === step
          return (
            <div key={n} className="flex items-center">
              <div className="flex items-center gap-1.5">
                <div className={`w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                  done   ? 'bg-[var(--ds-accent)] text-[var(--ds-accent-fg)]' :
                  active ? 'border border-[var(--ds-accent)] text-[var(--ds-accent)]' :
                           'border border-white/15 text-white/30'
                }`}>
                  {done ? '✓' : n}
                </div>
                <span className={`text-xs transition-colors ${active ? 'text-foreground font-medium' : done ? 'text-[var(--ds-accent)]/70' : 'text-white/30'}`}>
                  {label}
                </span>
              </div>
              {i < 3 && <div className="w-6 h-px bg-white/10 mx-2" />}
            </div>
          )
        })}
      </div>

      {/* ── Content ── */}
      <div className="p-5 space-y-4">

        {/* ═══ STEP 1: Personas y tipo ═══ */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <p className={T.label}>¿Para cuántas personas?</p>
              <div className="flex gap-2">
                {[1, 2, 3, 4].map(n => (
                  <button key={n} type="button" onClick={() => { setGroupSize(n); if (n === 1) setBT('individual') }}
                    className={`w-12 h-12 rounded-xl text-lg font-bold transition-all border ${
                      groupSize === n
                        ? 'bg-[var(--ds-accent)] border-[var(--ds-accent)] text-[var(--ds-accent-fg)] shadow-lg shadow-violet-500/20'
                        : 'border-white/10 bg-white/5 text-foreground hover:bg-white/10'
                    }`}>
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {groupSize > 1 && (
              <div className="space-y-2">
                <p className={T.label}>¿Cómo son las citas?</p>
                {([
                  {
                    type: 'separate' as BookingType,
                    label: 'Citas separadas',
                    desc: 'Cada persona elige su horario de forma independiente. Útil para amigos que vienen el mismo día pero en diferentes momentos.',
                  },
                  {
                    type: 'same_staff' as BookingType,
                    label: 'Juntos · mismo profesional',
                    desc: 'Todo el grupo quiere ser atendido por el mismo profesional, uno tras otro en turnos consecutivos.',
                  },
                  {
                    type: 'auto_assign' as BookingType,
                    label: 'Juntos · el sistema asigna',
                    desc: 'El sistema busca el horario donde el grupo pueda atenderse al mismo tiempo o con la menor espera posible, repartiendo entre los profesionales disponibles.',
                  },
                ]).map(opt => {
                  const sel = bookingType === opt.type
                  return (
                    <button key={opt.type} type="button" onClick={() => setBT(opt.type)}
                      className={`w-full text-left rounded-xl border p-3 transition-all ${sel ? 'border-[var(--ds-accent)] bg-[var(--ds-accent)]/8' : 'border-white/10 bg-white/5 hover:bg-white/8'}`}>
                      <p className={`text-sm font-semibold mb-0.5 ${sel ? 'text-[var(--ds-accent)]' : 'text-foreground'}`}>{opt.label}</p>
                      <p className="text-xs text-muted-foreground leading-relaxed">{opt.desc}</p>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* ═══ STEP 2: Servicio(s) ═══ */}
        {step === 2 && (
          <div className="space-y-3">
            {groupSize === 1 ? (
              <div>
                <label className={T.label}>Servicio</label>
                <select className={T.input} value={perSvcs[0]} onChange={e => setPerSvcs([e.target.value])}>
                  <option value="">Selecciona un servicio</option>
                  {services.map(s => <option key={s.id} value={s.id}>{s.name} · {s.duration_minutes} min</option>)}
                </select>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-muted-foreground">Elige el servicio para cada persona.</p>
                {Array.from({ length: groupSize }, (_, i) => (
                  <div key={i} className="rounded-xl border border-white/10 overflow-hidden">
                    <div className="flex items-center gap-2 px-3 py-2 bg-white/5 border-b border-white/8">
                      <div className="w-5 h-5 rounded-full bg-[var(--ds-accent)]/15 flex items-center justify-center">
                        <span className="text-[10px] font-bold text-[var(--ds-accent)]">{i + 1}</span>
                      </div>
                      <span className="text-xs font-semibold">Persona {i + 1}</span>
                      {perSvcs[i] && <span className="ml-auto text-xs text-[var(--ds-accent)]/80">{services.find(s => s.id === perSvcs[i])?.name}</span>}
                    </div>
                    <div className="p-2.5">
                      <select className={T.input} value={perSvcs[i]} onChange={e => setPerSvcs(prev => prev.map((x, j) => j === i ? e.target.value : x))}>
                        <option value="">Selecciona servicio</option>
                        {services.map(s => <option key={s.id} value={s.id}>{s.name} · {s.duration_minutes} min · ${Number(s.price).toLocaleString('es-MX')}</option>)}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ═══ STEP 3: Fecha y hora ═══ */}
        {step === 3 && (
          <div className="space-y-4">

            {/* Staff — no mostrar para auto_assign */}
            {bookingType !== 'auto_assign' && (
              <div>
                <div className="flex items-center gap-1.5 mb-1.5">
                  <label className={T.label + ' mb-0'}>Profesional</label>
                  {staffServices.length > 0 && eligibleStaff.length < activeStaff.length && (
                    <div className="flex items-center gap-1 ml-auto">
                      <Lock className="w-3 h-3 text-[var(--ds-accent)]" />
                      <span className="text-[10px] text-[var(--ds-accent)]">Filtrado por servicio</span>
                    </div>
                  )}
                </div>
                <select className={T.input} value={staffId} onChange={e => { setStaffId(e.target.value); setPerTimes(Array(groupSize).fill(null)); setGroupOption(null) }}>
                  <option value="">{bookingType === 'same_staff' ? 'Elige un profesional' : 'Sin preferencia'}</option>
                  {eligibleStaff.map(s => <option key={s.id} value={s.id}>{s.full_name}{s.speciality ? ` · ${s.speciality}` : ''}</option>)}
                </select>
                {!staffId && bookingType !== 'same_staff' && (
                  <p className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1">
                    <Shuffle className="w-3 h-3" /> Se asignará el profesional más disponible
                  </p>
                )}
              </div>
            )}

            {bookingType === 'auto_assign' && (
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
                <Users className="w-4 h-4 text-[var(--ds-accent)] shrink-0" />
                <p className="text-xs text-muted-foreground leading-relaxed">
                  El sistema buscará los horarios donde el grupo pueda ser atendido al mismo tiempo o con la menor espera, asignando automáticamente el profesional más disponible para cada persona.
                </p>
              </div>
            )}

            {/* Calendario */}
            <div className="rounded-xl border border-white/10 bg-white/5 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/8">
                <button type="button" onClick={() => setPickerMonth(subMonths(pickerMonth, 1))}
                  className="p-1 rounded-lg hover:bg-white/10 transition-colors text-muted-foreground">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-sm font-semibold capitalize">{format(pickerMonth, 'MMMM yyyy', { locale: es })}</span>
                <button type="button" onClick={() => setPickerMonth(addMonths(pickerMonth, 1))}
                  className="p-1 rounded-lg hover:bg-white/10 transition-colors text-muted-foreground">
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 border-b border-white/8">
                {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => (
                  <div key={d} className="text-center text-xs text-muted-foreground py-2 font-medium">{d}</div>
                ))}
              </div>

              <div className="grid grid-cols-7 p-2 gap-1">
                {calDays.map(day => {
                  const inMonth    = isSameMonth(day, pickerMonth)
                  const isSelected = date ? isSameDay(day, date) : false
                  const isDisabled = isPast(startOfDay(day)) && !isToday(day)
                  return (
                    <button key={day.toISOString()} type="button"
                      disabled={isDisabled || !inMonth}
                      onClick={() => { setDate(day); setPerTimes(Array(groupSize).fill(null)); setGroupOption(null) }}
                      className={`relative flex items-center justify-center h-9 rounded-lg text-sm transition-all ${
                        !inMonth || isDisabled ? 'opacity-25 cursor-not-allowed' :
                        isSelected ? 'bg-[var(--ds-accent)] text-[var(--ds-accent-fg)] font-semibold shadow-lg shadow-violet-500/20' :
                        isToday(day) ? 'border border-violet-500/50 text-[var(--ds-accent)] hover:bg-[var(--ds-accent-bg)]' :
                        'hover:bg-white/10 text-foreground'
                      }`}>
                      {format(day, 'd')}
                    </button>
                  )
                })}
              </div>

              {/* Slots / opciones de grupo */}
              {date && (
                <div className="border-t border-white/8 p-3">
                  <p className="text-xs text-muted-foreground mb-2.5 capitalize">
                    {format(date, "EEEE d 'de' MMMM", { locale: es })}
                  </p>

                  {/* Individual / separate → grilla de horas */}
                  {(bookingType === 'individual' || bookingType === 'separate') && (() => {
                    if (slotsP0.length === 0) return (
                      <p className="text-xs text-muted-foreground text-center py-2">Sin horarios disponibles para este día.</p>
                    )
                    return (
                      <div className="grid grid-cols-5 gap-1.5">
                        {slotsP0.map(slot => (
                          <button key={slot} type="button" onClick={() => setPerTimes(prev => [slot, ...prev.slice(1)])}
                            className={`py-1.5 rounded-lg text-xs font-semibold tabular-nums transition-all ${
                              perTimes[0] === slot
                                ? 'bg-[var(--ds-accent)] text-[var(--ds-accent-fg)] shadow-lg shadow-violet-500/20'
                                : 'bg-white/5 border border-white/10 text-foreground hover:bg-white/10'
                            }`}>
                            {slot}
                          </button>
                        ))}
                      </div>
                    )
                  })()}

                  {/* same_staff / auto_assign → opciones de grupo */}
                  {(bookingType === 'same_staff' || bookingType === 'auto_assign') && (() => {
                    if (bookingType === 'same_staff' && !staffId) return (
                      <p className="text-xs text-muted-foreground text-center py-2">Selecciona un profesional primero.</p>
                    )
                    if (groupOptions.length === 0) return (
                      <p className="text-xs text-muted-foreground text-center py-2">Sin disponibilidad para {groupSize} personas este día. Prueba con otro día.</p>
                    )
                    return (
                      <div className="space-y-1.5">
                        {groupOptions.map(opt => {
                          const sel = groupOption?.key === opt.key
                          return (
                            <button key={opt.key} type="button" onClick={() => setGroupOption(opt)}
                              className={`w-full text-left rounded-xl border p-2.5 transition-all ${sel ? 'border-[var(--ds-accent)] bg-[var(--ds-accent)]/8' : 'border-white/10 bg-white/5 hover:bg-white/8'}`}>
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${opt.type === 'parallel' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'}`}>
                                  {opt.type === 'parallel' ? '✦ Todos al mismo tiempo' : `⟳ Espera máx. ${opt.maxWaitMinutes} min`}
                                </span>
                                <span className={`text-sm font-bold tabular-nums ${sel ? 'text-[var(--ds-accent)]' : 'text-foreground'}`}>{opt.startTime}</span>
                              </div>
                              <p className="text-[11px] text-muted-foreground">
                                {opt.assignments.map((a, i) => `P${i + 1}: ${a.time}`).join(' · ')}
                              </p>
                            </button>
                          )
                        })}
                      </div>
                    )
                  })()}
                </div>
              )}
            </div>

            {date && perTimes[0] && (
              <p className="text-xs text-[var(--ds-accent)] flex items-center gap-1.5">
                <CheckCircle2 className="w-3 h-3" />
                {format(date, "d 'de' MMMM", { locale: es })} a las {perTimes[0]}
              </p>
            )}
          </div>
        )}

        {/* ═══ STEP 4: Cliente(s) ═══ */}
        {step === 4 && (
          <div className="space-y-4">
            {Array.from({ length: groupSize }, (_, i) => (
              <div key={i} className="rounded-xl border border-white/10 overflow-hidden">
                {groupSize > 1 && (
                  <div className="flex items-center gap-2 px-3 py-2 bg-white/5 border-b border-white/8">
                    <div className="w-5 h-5 rounded-full bg-[var(--ds-accent)]/15 flex items-center justify-center">
                      <span className="text-[10px] font-bold text-[var(--ds-accent)]">{i + 1}</span>
                    </div>
                    <span className="text-xs font-semibold">Persona {i + 1}</span>
                    {(bookingType === 'separate' ? perTimes[i] : groupOption?.assignments[i]?.time) && (
                      <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                        {bookingType === 'separate' ? perTimes[i] : groupOption?.assignments[i]?.time} hrs
                      </span>
                    )}
                  </div>
                )}
                <div className="p-3 space-y-3">
                  {/* Toggle existente / nuevo */}
                  <div className="flex gap-1.5 p-0.5 rounded-lg bg-white/5 border border-white/10">
                    {(['existing', 'new'] as const).map(m => (
                      <button key={m} type="button" onClick={() => setModes(prev => prev.map((x, j) => j === i ? m : x))}
                        className={`flex-1 text-xs py-1 rounded-md transition-all font-medium ${modes[i] === m ? 'bg-[var(--ds-accent)] text-[var(--ds-accent-fg)]' : 'text-muted-foreground hover:text-foreground'}`}>
                        {m === 'existing' ? 'Cliente existente' : 'Cliente nuevo'}
                      </button>
                    ))}
                  </div>

                  {modes[i] === 'existing' ? (
                    <select className={T.input} value={custIds[i]} onChange={e => setCustIds(prev => prev.map((x, j) => j === i ? e.target.value : x))}>
                      <option value="">Sin asignar</option>
                      {customers.map(c => <option key={c.id} value={c.id}>{c.full_name}{c.phone ? ` · ${c.phone}` : ''}</option>)}
                    </select>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className={T.label}>Nombre *</label>
                        <input className={T.input} placeholder="Nombre completo" value={newNames[i]}
                          onChange={e => setNewNames(prev => prev.map((x, j) => j === i ? e.target.value : x))} />
                      </div>
                      <div>
                        <label className={T.label}>Teléfono</label>
                        <input className={T.input} placeholder="555-0000" value={newPhones[i]}
                          onChange={e => setNewPhones(prev => prev.map((x, j) => j === i ? e.target.value : x))} />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {/* Notas — solo en paso final */}
            <div>
              <label className={T.label}>Notas (opcional)</label>
              <input className={T.input} placeholder="Indicaciones, preferencias..." value={notes} onChange={e => setNotes(e.target.value)} />
            </div>
          </div>
        )}
      </div>

      {/* ── Navegación ── */}
      <div className="flex gap-2 px-5 pb-5 pt-1 border-t border-white/8 mt-2">
        {step > 1 ? (
          <button type="button" onClick={() => setStep(s => (s - 1) as 1 | 2 | 3 | 4)}
            className="h-9 px-4 rounded-xl border border-white/10 bg-white/5 text-sm font-medium text-muted-foreground hover:bg-white/10 transition-colors flex items-center gap-1.5">
            <ChevronLeft className="w-3.5 h-3.5" /> Atrás
          </button>
        ) : (
          <button type="button" onClick={onClose}
            className="h-9 px-4 rounded-xl border border-white/10 bg-white/5 text-sm font-medium text-muted-foreground hover:bg-white/10 transition-colors">
            Cancelar
          </button>
        )}

        {step < 4 ? (
          <button type="button" disabled={!canNext} onClick={() => setStep(s => (s + 1) as 1 | 2 | 3 | 4)}
            className="flex-1 h-9 rounded-xl bg-[var(--ds-accent)] text-[var(--ds-accent-fg)] text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-opacity hover:opacity-90">
            Continuar
          </button>
        ) : (
          <button type="button" disabled={!canNext || isPending} onClick={handleSubmit}
            className="flex-1 h-9 rounded-xl bg-[var(--ds-accent)] text-[var(--ds-accent-fg)] text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-opacity hover:opacity-90 flex items-center justify-center gap-2">
            {isPending ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Guardando...</> : 'Crear cita'}
          </button>
        )}
      </div>
    </div>
  )
}
