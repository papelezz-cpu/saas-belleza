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

  const inp = 'flex h-10 w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)] px-3 text-sm focus:outline-none focus:border-[var(--accent)] transition-colors [color-scheme:inherit]'
  const lbl = 'text-[10px] font-bold tracking-[.1em] uppercase text-[var(--text-faint)] mb-2 block'

  return (
    <div style={{ borderRadius: 18, border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', overflow: 'hidden', boxShadow: 'var(--shadow-lg)' }}>

      {/* ── Header ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--accent-subtle)', border: '1px solid var(--border-strong)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <CalendarDays style={{ width: 14, height: 14, color: 'var(--accent)' }} />
          </div>
          <div>
            <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.2 }}>Nueva cita</p>
            <p style={{ fontSize: 11, color: 'var(--text-faint)' }}>Paso {step} de 4 · {STEP_LABELS[step-1]}</p>
          </div>
        </div>
        <button type="button" onClick={onClose} style={{ width: 32, height: 32, borderRadius: 8, border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', transition: 'background .12s' }}
          onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--bg-primary)' }}
          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'transparent' }}>
          <X style={{ width: 15, height: 15 }} />
        </button>
      </div>

      {/* ── Step bar ── */}
      <div style={{ display: 'flex', padding: '0 20px', borderBottom: '1px solid var(--border-subtle)', gap: 0 }}>
        {STEP_LABELS.map((label, i) => {
          const n = i + 1; const done = n < step; const active = n === step
          return (
            <div key={n} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '10px 4px', position: 'relative' }}>
              {/* Connecting line */}
              {i < 3 && <div style={{ position: 'absolute', top: 18, left: '50%', width: '100%', height: 1, background: done ? 'var(--accent)' : 'var(--border-subtle)', opacity: .6, transition: 'background .3s' }} />}
              <div style={{ width: 22, height: 22, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 800, background: done ? 'var(--accent)' : active ? 'transparent' : 'transparent', color: done ? 'var(--accent-fg)' : active ? 'var(--accent)' : 'var(--text-faint)', border: done ? 'none' : active ? '1.5px solid var(--accent)' : '1.5px solid var(--border-default)', transition: 'all .25s', zIndex: 1, position: 'relative' }}>
                {done ? '✓' : n}
              </div>
              <span style={{ fontSize: 9, fontWeight: active ? 700 : 400, color: active ? 'var(--text-primary)' : done ? 'var(--accent)' : 'var(--text-faint)', marginTop: 4, letterSpacing: '.04em', textTransform: 'uppercase', transition: 'color .2s', textAlign: 'center', lineHeight: 1.2 }}>
                {label}
              </span>
            </div>
          )
        })}
      </div>

      {/* ── Content ── */}
      <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: 16 }}>

        {/* ═══ STEP 1 ═══ */}
        {step === 1 && (
          <>
            <div>
              <label className={lbl}>¿Cuántas personas?</label>
              <div style={{ display: 'flex', gap: 10 }}>
                {[1,2,3,4].map(n => {
                  const sel = groupSize === n
                  return (
                    <button key={n} type="button" onClick={() => { setGroupSize(n); if (n===1) setBT('individual') }}
                      style={{ flex: 1, height: 56, borderRadius: 12, border: `1.5px solid ${sel ? 'var(--accent)' : 'var(--border-default)'}`, cursor: 'pointer', fontFamily: 'inherit', fontSize: 20, fontWeight: 800, background: sel ? 'var(--accent)' : 'var(--bg-elevated)', color: sel ? 'var(--accent-fg)' : 'var(--text-primary)', boxShadow: sel ? 'var(--shadow-accent)' : 'none', transition: 'all .18s' }}>
                      {n}
                    </button>
                  )
                })}
              </div>
            </div>

            {groupSize > 1 && (
              <div>
                <label className={lbl}>Tipo de reserva</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {([
                    { type: 'separate'    as BookingType, icon: '↗', title: 'Citas separadas',          desc: 'Cada persona elige su propio horario independientemente.' },
                    { type: 'same_staff'  as BookingType, icon: '⊙', title: 'Mismo profesional',        desc: 'El grupo quiere el mismo profesional en turnos consecutivos.' },
                    { type: 'auto_assign' as BookingType, icon: '◎', title: 'El sistema asigna',        desc: 'Búsqueda automática del mejor horario grupal disponible.' },
                  ]).map(opt => {
                    const sel = bookingType === opt.type
                    return (
                      <button key={opt.type} type="button" onClick={() => setBT(opt.type)}
                        style={{ textAlign: 'left', border: `1.5px solid ${sel ? 'var(--accent)' : 'var(--border-default)'}`, cursor: 'pointer', fontFamily: 'inherit', background: sel ? 'var(--accent-subtle)' : 'var(--bg-elevated)', borderRadius: 12, padding: '12px 14px', transition: 'all .15s', display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{ width: 32, height: 32, borderRadius: 8, background: sel ? 'var(--accent-subtle-2)' : 'var(--bg-surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, color: sel ? 'var(--accent)' : 'var(--text-muted)', flexShrink: 0, border: sel ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)' }}>
                          {opt.icon}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ fontSize: 13, fontWeight: 700, color: sel ? 'var(--accent)' : 'var(--text-primary)', marginBottom: 2 }}>{opt.title}</p>
                          <p style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.4 }}>{opt.desc}</p>
                        </div>
                        {sel && <div style={{ width: 16, height: 16, borderRadius: '50%', background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><svg width="8" height="8" viewBox="0 0 8 8" fill="none"><path d="M1 4l2 2 4-3" stroke="var(--accent-fg)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg></div>}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {/* ═══ STEP 2 ═══ */}
        {step === 2 && (
          <>
            {groupSize === 1 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label className={lbl}>Servicio</label>
                {services.map(s => {
                  const sel = perSvcs[0] === s.id
                  return (
                    <button key={s.id} type="button" onClick={() => setPerSvcs([s.id])}
                      style={{ textAlign: 'left', border: `1.5px solid ${sel ? 'var(--accent)' : 'var(--border-subtle)'}`, cursor: 'pointer', fontFamily: 'inherit', background: sel ? 'var(--accent-subtle)' : 'var(--bg-elevated)', borderRadius: 12, padding: '12px 14px', transition: 'all .15s', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                      <div>
                        <p style={{ fontSize: 13, fontWeight: 700, color: sel ? 'var(--accent)' : 'var(--text-primary)', marginBottom: 2 }}>{s.name}</p>
                        <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.duration_minutes} min</p>
                      </div>
                      <p style={{ fontSize: 15, fontWeight: 800, color: sel ? 'var(--accent)' : 'var(--text-secondary)', flexShrink: 0 }}>
                        ${Number(s.price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}
                      </p>
                    </button>
                  )
                })}
              </div>
            ) : (
              <>
                <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Elige el servicio para cada persona.</p>
                {Array.from({ length: groupSize }, (_, i) => (
                  <div key={i} style={{ borderRadius: 12, border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px', background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border-subtle)' }}>
                      <div style={{ width: 20, height: 20, borderRadius: 6, background: 'var(--accent-subtle)', border: '1px solid var(--border-strong)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span style={{ fontSize: 9, fontWeight: 800, color: 'var(--accent)' }}>{i+1}</span>
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>Persona {i+1}</span>
                      {perSvcs[i] && <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--accent)' }}>{services.find(s => s.id === perSvcs[i])?.name}</span>}
                    </div>
                    <div style={{ padding: '8px' }}>
                      <select className={inp} value={perSvcs[i]} onChange={e => setPerSvcs(prev => prev.map((x,j) => j===i ? e.target.value : x))}>
                        <option value="">Selecciona servicio</option>
                        {services.map(s => <option key={s.id} value={s.id}>{s.name} · {s.duration_minutes} min · ${Number(s.price).toLocaleString('es-MX')}</option>)}
                      </select>
                    </div>
                  </div>
                ))}
              </>
            )}
          </>
        )}

        {/* ═══ STEP 3 ═══ */}
        {step === 3 && (
          <>
            {bookingType !== 'auto_assign' && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <label className={lbl} style={{ marginBottom: 0 }}>Profesional</label>
                  {staffServices.length > 0 && eligibleStaff.length < activeStaff.length && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <Lock style={{ width: 10, height: 10, color: 'var(--accent)' }} />
                      <span style={{ fontSize: 10, color: 'var(--accent)' }}>Filtrado por servicio</span>
                    </div>
                  )}
                </div>
                <select className={inp} value={staffId} onChange={e => { setStaffId(e.target.value); setPerTimes(Array(groupSize).fill(null)); setGroupOption(null) }}>
                  <option value="">{bookingType === 'same_staff' ? 'Elige un profesional' : 'Sin preferencia (auto)'}</option>
                  {eligibleStaff.map(s => <option key={s.id} value={s.id}>{s.full_name}{s.speciality ? ` · ${s.speciality}` : ''}</option>)}
                </select>
              </div>
            )}

            {bookingType === 'auto_assign' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 12, border: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
                <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--accent-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Users style={{ width: 15, height: 15, color: 'var(--accent)' }} />
                </div>
                <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>El sistema asignará el profesional más disponible para cada persona del grupo.</p>
              </div>
            )}

            {/* Calendario */}
            <div style={{ borderRadius: 12, border: '1px solid var(--border-subtle)', overflow: 'hidden', background: 'var(--bg-elevated)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', borderBottom: '1px solid var(--border-subtle)' }}>
                <button type="button" onClick={() => setPickerMonth(subMonths(pickerMonth, 1))} style={{ padding: 6, borderRadius: 8, border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <ChevronLeft style={{ width: 15, height: 15 }} />
                </button>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', textTransform: 'capitalize' }}>{format(pickerMonth, 'MMMM yyyy', { locale: es })}</span>
                <button type="button" onClick={() => setPickerMonth(addMonths(pickerMonth, 1))} style={{ padding: 6, borderRadius: 8, border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <ChevronRight style={{ width: 15, height: 15 }} />
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', borderBottom: '1px solid var(--border-subtle)' }}>
                {['L','M','X','J','V','S','D'].map(d => (
                  <div key={d} style={{ textAlign: 'center', fontSize: 10, fontWeight: 700, color: 'var(--text-faint)', padding: '7px 0', textTransform: 'uppercase', letterSpacing: '.06em' }}>{d}</div>
                ))}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 3, padding: 8 }}>
                {calDays.map(day => {
                  const inMonth = isSameMonth(day, pickerMonth)
                  const isSel   = date ? isSameDay(day, date) : false
                  const isDis   = isPast(startOfDay(day)) && !isToday(day)
                  return (
                    <button key={day.toISOString()} type="button" disabled={isDis || !inMonth}
                      onClick={() => { setDate(day); setPerTimes(Array(groupSize).fill(null)); setGroupOption(null) }}
                      style={{ height: 34, borderRadius: 8, border: isSel ? 'none' : isToday(day) ? '1.5px solid var(--accent)' : '1.5px solid transparent', cursor: isDis || !inMonth ? 'not-allowed' : 'pointer', fontFamily: 'inherit', fontSize: 12, fontWeight: isSel ? 700 : 400, background: isSel ? 'var(--accent)' : 'transparent', color: isSel ? 'var(--accent-fg)' : isToday(day) ? 'var(--accent)' : 'var(--text-primary)', opacity: !inMonth || isDis ? .25 : 1, transition: 'all .12s' }}>
                      {format(day, 'd')}
                    </button>
                  )
                })}
              </div>

              {date && (
                <div style={{ borderTop: '1px solid var(--border-subtle)', padding: '10px 10px 12px' }}>
                  <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 10, textTransform: 'capitalize' }}>
                    {format(date, "EEEE d 'de' MMMM", { locale: es })}
                  </p>

                  {(bookingType === 'individual' || bookingType === 'separate') && (() => {
                    return slotsP0.length === 0
                      ? <p style={{ fontSize: 11, color: 'var(--text-faint)', textAlign: 'center', padding: '8px 0' }}>Sin horarios disponibles.</p>
                      : (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 6 }}>
                          {slotsP0.map(slot => {
                            const sel = perTimes[0] === slot
                            return (
                              <button key={slot} type="button" onClick={() => setPerTimes(prev => [slot, ...prev.slice(1)])}
                                style={{ height: 36, borderRadius: 8, border: `1.5px solid ${sel ? 'var(--accent)' : 'var(--border-default)'}`, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, fontWeight: 700, fontVariantNumeric: 'tabular-nums', background: sel ? 'var(--accent)' : 'var(--bg-surface)', color: sel ? 'var(--accent-fg)' : 'var(--text-primary)', transition: 'all .12s' }}>
                                {slot}
                              </button>
                            )
                          })}
                        </div>
                      )
                  })()}

                  {(bookingType === 'same_staff' || bookingType === 'auto_assign') && (() => {
                    if (bookingType === 'same_staff' && !staffId) return <p style={{ fontSize: 11, color: 'var(--text-faint)', textAlign: 'center', padding: '8px 0' }}>Selecciona un profesional primero.</p>
                    if (groupOptions.length === 0) return <p style={{ fontSize: 11, color: 'var(--text-faint)', textAlign: 'center', padding: '8px 0' }}>Sin disponibilidad para {groupSize} personas. Prueba otro día.</p>
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {groupOptions.map(opt => {
                          const sel = groupOption?.key === opt.key
                          return (
                            <button key={opt.key} type="button" onClick={() => setGroupOption(opt)}
                              style={{ textAlign: 'left', border: `1.5px solid ${sel ? 'var(--accent)' : 'var(--border-subtle)'}`, cursor: 'pointer', fontFamily: 'inherit', background: sel ? 'var(--accent-subtle)' : 'var(--bg-surface)', borderRadius: 10, padding: '10px 12px', transition: 'all .12s' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                                <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: opt.type === 'parallel' ? 'var(--ok-bg)' : 'var(--warn-bg)', color: opt.type === 'parallel' ? 'var(--ok)' : 'var(--warn)' }}>
                                  {opt.type === 'parallel' ? '✦ Simultáneo' : `⟳ Máx. ${opt.maxWaitMinutes} min`}
                                </span>
                                <span style={{ fontSize: 14, fontWeight: 800, color: sel ? 'var(--accent)' : 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>{opt.startTime}</span>
                              </div>
                              <p style={{ fontSize: 10, color: 'var(--text-muted)' }}>{opt.assignments.map((a,i) => `P${i+1}: ${a.time}`).join(' · ')}</p>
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
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 10, background: 'var(--accent-subtle)', border: '1px solid var(--border-strong)' }}>
                <CheckCircle2 style={{ width: 12, height: 12, color: 'var(--accent)', flexShrink: 0 }} />
                <p style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 500 }}>
                  {format(date, "d 'de' MMMM", { locale: es })} a las {perTimes[0]}
                </p>
              </div>
            )}
          </>
        )}

        {/* ═══ STEP 4 ═══ */}
        {step === 4 && (
          <>
            {Array.from({ length: groupSize }, (_, i) => (
              <div key={i} style={{ borderRadius: 14, border: '1px solid var(--border-subtle)', overflow: 'hidden' }}>
                {groupSize > 1 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px', background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border-subtle)' }}>
                    <div style={{ width: 20, height: 20, borderRadius: 6, background: 'var(--accent-subtle)', border: '1px solid var(--border-strong)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span style={{ fontSize: 9, fontWeight: 800, color: 'var(--accent)' }}>{i+1}</span>
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>Persona {i+1}</span>
                    {(bookingType === 'separate' ? perTimes[i] : groupOption?.assignments[i]?.time) && (
                      <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--accent)', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                        {bookingType === 'separate' ? perTimes[i] : groupOption?.assignments[i]?.time} hrs
                      </span>
                    )}
                  </div>
                )}
                <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {/* Toggle */}
                  <div style={{ display: 'flex', gap: 4, padding: 3, background: 'var(--bg-elevated)', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
                    {(['existing', 'new'] as const).map(m => (
                      <button key={m} type="button" onClick={() => setModes(prev => prev.map((x,j) => j===i ? m : x))}
                        style={{ flex: 1, height: 30, borderRadius: 8, border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, fontWeight: 600, background: modes[i] === m ? 'var(--accent)' : 'transparent', color: modes[i] === m ? 'var(--accent-fg)' : 'var(--text-muted)', transition: 'all .15s' }}>
                        {m === 'existing' ? 'Existente' : 'Nuevo'}
                      </button>
                    ))}
                  </div>

                  {modes[i] === 'existing' ? (
                    <div>
                      <label className={lbl}>Cliente</label>
                      <select className={inp} value={custIds[i]} onChange={e => setCustIds(prev => prev.map((x,j) => j===i ? e.target.value : x))}>
                        <option value="">Sin asignar</option>
                        {customers.map(c => <option key={c.id} value={c.id}>{c.full_name}{c.phone ? ` · ${c.phone}` : ''}</option>)}
                      </select>
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <div>
                        <label className={lbl}>Nombre *</label>
                        <input className={inp} placeholder="Nombre" value={newNames[i]} onChange={e => setNewNames(prev => prev.map((x,j) => j===i ? e.target.value : x))} />
                      </div>
                      <div>
                        <label className={lbl}>Teléfono</label>
                        <input className={inp} placeholder="555-0000" value={newPhones[i]} onChange={e => setNewPhones(prev => prev.map((x,j) => j===i ? e.target.value : x))} />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}

            <div>
              <label className={lbl}>Notas</label>
              <input className={inp} placeholder="Indicaciones, preferencias..." value={notes} onChange={e => setNotes(e.target.value)} />
            </div>
          </>
        )}
      </div>

      {/* ── Navegación ── */}
      <div style={{ display: 'flex', gap: 10, padding: '14px 20px', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
        {step > 1 ? (
          <button type="button" onClick={() => setStep(s => (s-1) as 1|2|3|4)}
            style={{ height: 42, padding: '0 16px', borderRadius: 12, border: '1px solid var(--border-default)', background: 'transparent', color: 'var(--text-muted)', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 6, transition: 'background .12s' }}>
            <ChevronLeft style={{ width: 14, height: 14 }} /> Atrás
          </button>
        ) : (
          <button type="button" onClick={onClose}
            style={{ height: 42, padding: '0 16px', borderRadius: 12, border: '1px solid var(--border-default)', background: 'transparent', color: 'var(--text-muted)', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', transition: 'background .12s' }}>
            Cancelar
          </button>
        )}

        {step < 4 ? (
          <button type="button" disabled={!canNext} onClick={() => setStep(s => (s+1) as 1|2|3|4)}
            style={{ flex: 1, height: 42, borderRadius: 12, border: 'none', background: canNext ? 'var(--accent)' : 'var(--bg-elevated)', color: canNext ? 'var(--accent-fg)' : 'var(--text-faint)', fontSize: 13, fontWeight: 700, cursor: canNext ? 'pointer' : 'not-allowed', fontFamily: 'inherit', transition: 'all .18s', boxShadow: canNext ? 'var(--shadow-accent)' : 'none' }}>
            Continuar
          </button>
        ) : (
          <button type="button" disabled={!canNext || isPending} onClick={handleSubmit}
            style={{ flex: 1, height: 42, borderRadius: 12, border: 'none', background: canNext && !isPending ? 'var(--accent)' : 'var(--bg-elevated)', color: canNext && !isPending ? 'var(--accent-fg)' : 'var(--text-faint)', fontSize: 13, fontWeight: 700, cursor: canNext && !isPending ? 'pointer' : 'not-allowed', fontFamily: 'inherit', transition: 'all .18s', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, boxShadow: canNext && !isPending ? 'var(--shadow-accent)' : 'none' }}>
            {isPending ? <><Loader2 style={{ width: 14, height: 14, animation: 'form-spin .8s linear infinite' }} /> Guardando...</> : 'Crear cita'}
          </button>
        )}
      </div>
      <style>{`@keyframes form-spin { to { transform: rotate(360deg) } }`}</style>
    </div>
  )
}
