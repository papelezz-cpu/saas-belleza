'use client'

import { useState, useTransition, useRef, useEffect } from 'react'
import { addDays, format, isSameDay, parseISO, isToday, startOfDay } from 'date-fns'
import { es } from 'date-fns/locale'
import { createPublicAppointment, lookupCustomerByPhone, createGroupBooking } from '@/lib/actions/bookings'
import { ChevronLeft, Loader2, CheckCircle2, AlertCircle, Shuffle, Mail, Users, Lock } from 'lucide-react'
import { findGroupSlots, type GroupSlotOption } from '@/lib/group-slots'

type BookingType   = 'individual' | 'separate' | 'same_staff' | 'auto_assign'
type Tenant        = { id: string; name: string; brand_color: string; booking_mode: string; business_type: string; slug?: string | null; public_page_enabled?: boolean }
type Service       = { id: string; name: string; description: string | null; duration_minutes: number; price: number }
type ExistingAppt  = { scheduled_at: string; service_id: string | null; staff_id: string | null }
type StaffMember   = { id: string; full_name: string; speciality: string | null }
type StaffService  = { staff_id: string; service_id: string }
type StaffSchedule = { staff_id: string; day_of_week: number; start_time: string; end_time: string; is_working: boolean; break_start: string | null; break_end: string | null }

interface Props {
  tenant: Tenant; services: Service[]; existingAppointments: ExistingAppt[]
  staff: StaffMember[]; staffServices: StaffService[]
  staffSchedules?: StaffSchedule[]
}

function rgb(hex: string): [number, number, number] {
  const m = hex.replace('#', '').match(/^([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i)
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [198, 161, 91]
}
function a(hex: string, alpha: number) { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${alpha})` }
function fg(hex: string) {
  const [r, g, b] = rgb(hex).map(c => { const n = c / 255; return n <= .04 ? n / 12.92 : Math.pow((n + .055) / 1.055, 2.4) })
  return .2126 * r + .7152 * g + .0722 * b > .35 ? '#0a0a0a' : '#ffffff'
}
function ini(name: string) { return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() }

function toMin(t: string) { const [h, m] = t.split(':').map(Number); return h * 60 + m }
function padTime(t: number) { return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` }

function computeSlots(dur: number, appts: ExistingAppt[], date: Date, svcs: Service[], sid: string | null, schedules: StaffSchedule[]): string[] {
  const dow = date.getDay()
  let dayStart = 540, dayEnd = 1140, breakStart: number | null = null, breakEnd: number | null = null
  if (sid && sid !== 'auto') {
    const sched = schedules.find(s => s.staff_id === sid && s.day_of_week === dow)
    if (sched && !sched.is_working) return []
    if (sched) {
      dayStart = toMin(sched.start_time); dayEnd = toMin(sched.end_time)
      if (sched.break_start && sched.break_end) { breakStart = toMin(sched.break_start); breakEnd = toMin(sched.break_end) }
    }
  } else {
    const ok = schedules.filter(s => s.day_of_week === dow && s.is_working)
    if (ok.length) { dayStart = Math.min(...ok.map(s => toMin(s.start_time))); dayEnd = Math.max(...ok.map(s => toMin(s.end_time))) }
  }
  const busy = appts
    .filter(x => { const d = parseISO(x.scheduled_at); return d.getUTCFullYear() === date.getFullYear() && d.getUTCMonth() === date.getMonth() && d.getUTCDate() === date.getDate() && (!sid || sid === 'auto' || x.staff_id === sid) })
    .map(x => { const d = parseISO(x.scheduled_at), s = d.getUTCHours() * 60 + d.getUTCMinutes(); return { s, e: s + (svcs.find(v => v.id === x.service_id)?.duration_minutes ?? 30) } })
  const out: string[] = []
  for (let t = dayStart; t + dur <= dayEnd; t += 30) {
    if (busy.some(b => t < b.e && t + dur > b.s)) continue
    if (breakStart !== null && breakEnd !== null && t < breakEnd && t + dur > breakStart) continue
    out.push(padTime(t))
  }
  return out
}

/* ── Paleta de avatares — oscura (para fondo negro) ── */
const AV_COLORS: [string, string][] = [
  ['rgba(198,161,91,.18)', '#C6A15B'], ['rgba(94,172,224,.16)', '#5EACE0'],
  ['rgba(82,208,142,.14)', '#52D08E'], ['rgba(224,169,74,.16)', '#E0A94A'],
  ['rgba(178,120,212,.15)', '#B278D4'], ['rgba(200,200,200,.12)', '#AAAAAA'],
]
function avColor(id: string): [string, string] { let h = 0; for (const c of id) h = c.charCodeAt(0) + ((h << 5) - h); return AV_COLORS[Math.abs(h) % AV_COLORS.length] }

/* ================================================================
   MAIN
   ================================================================ */
export function BookingPage({ tenant, services, existingAppointments, staff, staffServices, staffSchedules = [] }: Props) {
  const [step, setStep]       = useState<1 | 2 | 3 | 4 | 5>(1)
  const [groupSize, setGS]    = useState(1)
  const [bookingType, setBT]  = useState<BookingType>('individual')
  const [perSvcs,   setPerSvcs]   = useState<(Service | null)[]>([null])
  const [perTimes,  setPerTimes]  = useState<(string | null)[]>([null])
  const [persons,   setPersons]   = useState([{ name: '', phone: '', email: '' }])
  const [staffSel, setStaff]      = useState<StaffMember | 'auto' | null>(null)
  const [date,        setDate]    = useState<Date | null>(null)
  const [groupOption, setGroupOpt]= useState<GroupSlotOption | null>(null)
  const [timePeriod, setTimePeriod] = useState<'todos'|'mañana'|'tarde'|'noche'>('todos')
  const [name,  setName]  = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [notes, setNotes] = useState('')
  const [result,    setResult]    = useState<{ status: string } | null>(null)
  const [error,     setError]     = useState<string | null>(null)
  const [isPending, start]        = useTransition()
  const [lookingUp, setLookingUp] = useState(false)
  const [prefilled, setPrefilled] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  const ac  = tenant.brand_color || '#C6A15B'
  const fgc = fg(ac)
  const days = Array.from({ length: 28 }, (_, i) => addDays(startOfDay(new Date()), i))
  const staffSid = staffSel === 'auto' ? 'auto' : (staffSel as StaffMember | null)?.id ?? null

  const eligibleAll = (() => {
    const ids = [...new Set(perSvcs.filter(Boolean).map(s => s!.id))]
    if (!ids.length) return staff
    return staff.filter(m => ids.every(id => staffServices.some(ss => ss.staff_id === m.id && ss.service_id === id)))
  })()
  const eligibleForSvc = (svcId: string) => staff.filter(m => staffServices.some(ss => ss.staff_id === m.id && ss.service_id === svcId))
  const eligibleStaff = bookingType === 'same_staff' ? eligibleAll : perSvcs[0] ? eligibleForSvc(perSvcs[0].id) : staff

  const groupStaffIds = (() => {
    if (bookingType === 'same_staff' && staffSel && staffSel !== 'auto') return [(staffSel as StaffMember).id]
    if (bookingType === 'auto_assign') { const id = perSvcs[0]?.id; return id ? eligibleForSvc(id).map(s => s.id) : [] }
    return []
  })()
  const maxDur = Math.max(...perSvcs.filter(Boolean).map(s => s!.duration_minutes), 30)
  const groupOptions = (bookingType === 'same_staff' || bookingType === 'auto_assign') && date && groupStaffIds.length > 0
    ? findGroupSlots(groupSize, maxDur, existingAppointments, date, services, groupStaffIds, staffSchedules) : []

  function slotsForPerson(idx: number): string[] {
    const svc = perSvcs[idx]; if (!svc || !date) return []
    const base = computeSlots(svc.duration_minutes, existingAppointments, date, services, staffSid, staffSchedules)
    if (bookingType === 'separate' && staffSid && staffSid !== 'auto') {
      const dur = svc.duration_minutes
      const picked = perTimes.map((t, j) => j !== idx && t ? { s: toMin(t), e: toMin(t) + (perSvcs[j]?.duration_minutes ?? dur) } : null).filter(Boolean) as { s: number; e: number }[]
      return base.filter(t => { const m = toMin(t); return !picked.some(p => m < p.e && m + dur > p.s) })
    }
    return base
  }

  useEffect(() => {
    const fill = <T,>(arr: T[], def: T): T[] => arr.length >= groupSize ? arr.slice(0, groupSize) : [...arr, ...Array(groupSize - arr.length).fill(def)]
    setPerSvcs(prev => fill(prev, null)); setPerTimes(prev => fill(prev, null))
    setPersons(prev => fill(prev, { name: '', phone: '', email: '' }))
    if (groupSize === 1) setBT('individual')
  }, [groupSize])

  useEffect(() => {
    setStaff(bookingType === 'auto_assign' ? 'auto' : null)
    setDate(null); setPerTimes(Array(groupSize).fill(null)); setGroupOpt(null)
  }, [bookingType])

  useEffect(() => { scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' }) }, [step])

  const canGo =
    step === 1 ? true :
    step === 2 ? perSvcs.every(s => s !== null) :
    step === 3 ? (bookingType === 'auto_assign' || !!staffSel) :
    step === 4 ? (bookingType === 'individual' ? !!(date && perTimes[0]) : bookingType === 'separate' ? !!(date && perTimes.every(t => t !== null)) : !!(date && groupOption)) :
    step === 5 ? (groupSize === 1 ? (name.trim().length > 1 || phone.replace(/\D/g, '').length >= 7) : persons.every(p => p.name.trim().length > 1 || p.phone.replace(/\D/g, '').length >= 7)) : false

  function handleNext() { if (step < 5) setStep(s => (s + 1) as 1|2|3|4|5); else submit() }

  async function handlePhoneBlur() {
    if (phone.replace(/\D/g, '').length < 7) return
    setLookingUp(true)
    try { const f = await lookupCustomerByPhone(tenant.id, phone); if (f) { setName(f.full_name); setEmail(f.email ?? ''); setPrefilled(true) } }
    finally { setLookingUp(false) }
  }

  async function submit() {
    setError(null)
    if (bookingType === 'individual') {
      const svc = perSvcs[0]; if (!svc || !date || !perTimes[0]) return
      const fd = new FormData()
      fd.set('tenant_id', tenant.id); fd.set('service_id', svc.id); fd.set('staff_id', staffSid ?? 'auto')
      const [h, m] = perTimes[0].split(':').map(Number)
      fd.set('scheduled_at', new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), h, m)).toISOString())
      fd.set('name', name); fd.set('phone', phone); fd.set('email', email); fd.set('notes', notes)
      start(async () => { const r = await createPublicAppointment(fd); if (r.error) setError(r.error); else setResult({ status: r.status! }) })
      return
    }
    if (!date) return
    const fd = new FormData(); fd.set('tenant_id', tenant.id); fd.set('group_id', crypto.randomUUID())
    const payloads = persons.map((p, i) => {
      const svc = perSvcs[i]; let scheduledAt: string, staffId: string
      if (bookingType === 'separate') {
        const [h, m] = perTimes[i]!.split(':').map(Number)
        scheduledAt = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), h, m)).toISOString()
        staffId = staffSid ?? 'auto'
      } else {
        const asgn = groupOption!.assignments[i]; const [h, m] = asgn.time.split(':').map(Number)
        scheduledAt = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), h, m)).toISOString()
        staffId = asgn.staffId
      }
      return { name: p.name, phone: p.phone, email: p.email, serviceId: svc?.id ?? '', staffId, scheduledAt }
    })
    fd.set('persons', JSON.stringify(payloads))
    start(async () => { const r = await createGroupBooking(fd); if (r.error) setError(r.error); else setResult({ status: r.status! }) })
  }

  const STEP_TITLES = ['Personas', 'Servicio', 'Profesional', 'Agenda', 'Datos']

  /* ── Shared design tokens ── */
  const BG   = '#080808'
  const LINE = 'rgba(255,255,255,.07)'
  const SUB  = 'rgba(255,255,255,.38)'
  const DIM  = 'rgba(255,255,255,.18)'

  return (
    <div style={{ position: 'fixed', inset: 0, background: BG, display: 'flex', flexDirection: 'column', fontFamily: '"Inter", system-ui, sans-serif', WebkitFontSmoothing: 'antialiased', overscrollBehavior: 'none', color: '#FFFFFF' }}>

      {/* ── HEADER ── */}
      <header style={{ flexShrink: 0, position: 'relative' }}>
        {/* Progress bar — thin accent line at very top */}
        {!result && (
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: 'rgba(255,255,255,.05)' }}>
            <div style={{ height: '100%', background: ac, width: `${(step / 5) * 100}%`, transition: 'width .5s cubic-bezier(.4,0,.2,1)', boxShadow: `0 0 12px ${a(ac, .6)}` }} />
          </div>
        )}

        <div style={{ padding: `max(22px,env(safe-area-inset-top)) 24px 18px`, paddingTop: `calc(max(22px,env(safe-area-inset-top)) + 2px)` }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            {/* Back / Home */}
            {step > 1 && !result
              ? <button onClick={() => setStep(s => (s-1) as 1|2|3|4|5)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: SUB, fontSize: 22, padding: '0 0 0 0', lineHeight: 1, display: 'flex', alignItems: 'center' }}>←</button>
              : tenant.public_page_enabled && tenant.slug
              ? <a href={`/${tenant.slug}`} style={{ fontSize: 13, color: DIM, textDecoration: 'none' }}>← Volver</a>
              : <div style={{ width: 24 }} />}

            {/* Business name */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: '#FFFFFF', letterSpacing: '.01em' }}>{tenant.name}</span>
              <div style={{ width: 5, height: 5, borderRadius: '50%', background: ac, boxShadow: `0 0 8px ${a(ac, .8)}` }} />
            </div>

            {/* Step counter */}
            {!result && (
              <span style={{ fontSize: 11, color: DIM, fontVariantNumeric: 'tabular-nums' }}>{step}&thinsp;/&thinsp;5</span>
            )}
          </div>
        </div>
      </header>

      {/* ── CONTENT ── */}
      <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', WebkitOverflowScrolling: 'touch', paddingBottom: result ? 'max(48px,env(safe-area-inset-bottom))' : 110 }}>

        {/* ═══════════════════════════════════ STEP 1 ══ */}
        {step === 1 && !result && (
          <div style={{ padding: '8px 24px 0' }}>
            {/* Ghost step number */}
            <div style={{ position: 'relative', marginBottom: 24 }}>
              <span style={{ fontSize: 140, fontWeight: 900, color: '#FFFFFF', opacity: .03, lineHeight: 1, pointerEvents: 'none', userSelect: 'none', letterSpacing: '-.06em', display: 'block' }}>01</span>
              <div style={{ position: 'absolute', bottom: 0, left: 0 }}>
                <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.2em', textTransform: 'uppercase', color: a(ac, .8), marginBottom: 8 }}>Reserva · Personas</p>
                <h1 style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-.035em', lineHeight: 1, color: '#FFFFFF' }}>¿Cuántas<br />personas?</h1>
              </div>
            </div>

            {/* Size tiles */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8, marginBottom: 40 }}>
              {[1,2,3,4].map(n => {
                const sel = groupSize === n
                return (
                  <button key={n} onClick={() => { setGS(n); if (n === 1) setBT('individual') }}
                    style={{ height: 80, borderRadius: 14, border: `1px solid ${sel ? ac : LINE}`, cursor: 'pointer', fontFamily: 'inherit', fontSize: 32, fontWeight: 900, background: sel ? a(ac, .12) : 'rgba(255,255,255,.03)', color: sel ? ac : 'rgba(255,255,255,.4)', boxShadow: sel ? `inset 0 0 0 1px ${a(ac, .4)}, 0 0 24px ${a(ac, .12)}` : 'none', transition: 'all .22s', letterSpacing: '-.04em' }}>
                    {n}
                  </button>
                )
              })}
            </div>

            {/* Booking type — borderless list */}
            {groupSize > 1 && (
              <div>
                <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.2em', textTransform: 'uppercase', color: DIM, marginBottom: 16 }}>Tipo de reserva</p>
                {([
                  { type: 'separate'    as BookingType, label: 'Citas separadas',         sub: 'Cada persona elige su horario.' },
                  { type: 'same_staff'  as BookingType, label: 'Mismo profesional',       sub: 'Turnos consecutivos, un solo barbero.' },
                  { type: 'auto_assign' as BookingType, label: 'El sistema decide',       sub: 'Asignación y horario óptimo automático.' },
                ]).map((opt, idx) => {
                  const sel = bookingType === opt.type
                  return (
                    <button key={opt.type} onClick={() => setBT(opt.type)}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', textAlign: 'left', background: sel ? a(ac, .06) : 'transparent', padding: '16px 0', border: 'none', borderTop: idx === 0 ? `1px solid ${LINE}` : 'none', borderBottom: `1px solid ${LINE}`, cursor: 'pointer', fontFamily: 'inherit', transition: 'background .15s' }}>
                      <div>
                        <p style={{ fontSize: 15, fontWeight: sel ? 700 : 500, color: sel ? ac : '#FFFFFF', marginBottom: 3, letterSpacing: '-.01em' }}>{opt.label}</p>
                        <p style={{ fontSize: 12, color: SUB }}>{opt.sub}</p>
                      </div>
                      <div style={{ width: 20, height: 20, borderRadius: '50%', border: `1.5px solid ${sel ? ac : 'rgba(255,255,255,.2)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginLeft: 16, background: sel ? a(ac, .15) : 'transparent', transition: 'all .15s' }}>
                        {sel && <div style={{ width: 8, height: 8, borderRadius: '50%', background: ac }} />}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* ═══════════════════════════════════ STEP 2 ══ */}
        {step === 2 && !result && (
          <div style={{ padding: '8px 24px 0' }}>
            <div style={{ position: 'relative', marginBottom: 32 }}>
              <span style={{ fontSize: 140, fontWeight: 900, color: '#FFFFFF', opacity: .03, lineHeight: 1, pointerEvents: 'none', userSelect: 'none', letterSpacing: '-.06em', display: 'block' }}>02</span>
              <div style={{ position: 'absolute', bottom: 0, left: 0 }}>
                <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.2em', textTransform: 'uppercase', color: a(ac, .8), marginBottom: 8 }}>Reserva · Servicio</p>
                <h1 style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-.035em', lineHeight: 1, color: '#FFFFFF' }}>{groupSize === 1 ? '¿Qué servicio\ndeseas?' : 'Servicio por\npersona'}</h1>
              </div>
            </div>

            {groupSize === 1 ? (
              /* Single — editorial menu list */
              <div>
                {services.map((svc, idx) => {
                  const sel = perSvcs[0]?.id === svc.id
                  return (
                    <button key={svc.id} onClick={() => setPerSvcs([svc])}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', textAlign: 'left', background: sel ? a(ac, .06) : 'transparent', padding: '20px 0', border: 'none', borderTop: idx === 0 ? `1px solid ${LINE}` : 'none', borderBottom: `1px solid ${LINE}`, cursor: 'pointer', fontFamily: 'inherit', transition: 'background .15s' }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 5 }}>
                          {sel && <div style={{ width: 3, height: 18, borderRadius: 2, background: ac, flexShrink: 0 }} />}
                          <p style={{ fontSize: 18, fontWeight: 700, color: sel ? ac : '#FFFFFF', letterSpacing: '-.025em', lineHeight: 1.2 }}>{svc.name}</p>
                        </div>
                        <p style={{ fontSize: 12, color: SUB, paddingLeft: sel ? 13 : 0 }}>{svc.duration_minutes} min{svc.description ? ` · ${svc.description.slice(0, 40)}` : ''}</p>
                      </div>
                      <p style={{ fontSize: 24, fontWeight: 900, color: sel ? ac : 'rgba(255,255,255,.55)', letterSpacing: '-.04em', flexShrink: 0, marginLeft: 16 }}>
                        ${Number(svc.price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}
                      </p>
                    </button>
                  )
                })}
                {services.length === 0 && <p style={{ padding: '48px 0', textAlign: 'center', color: DIM, fontSize: 14 }}>No hay servicios disponibles.</p>}
              </div>
            ) : (
              /* Group — per-person */
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {persons.map((_, idx) => (
                  <div key={idx} style={{ border: `1px solid ${perSvcs[idx] ? a(ac, .25) : LINE}`, borderRadius: 14, overflow: 'hidden', transition: 'border-color .2s' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 16px', background: 'rgba(255,255,255,.03)', borderBottom: `1px solid ${LINE}` }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div style={{ width: 22, height: 22, borderRadius: 6, background: a(ac, .15), border: `1px solid ${a(ac, .3)}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <span style={{ fontSize: 10, fontWeight: 800, color: ac }}>{idx+1}</span>
                        </div>
                        <span style={{ fontSize: 12, fontWeight: 600 }}>Persona {idx+1}</span>
                      </div>
                      {perSvcs[idx] && <span style={{ fontSize: 11, color: ac, fontWeight: 600 }}>{perSvcs[idx]!.name}</span>}
                    </div>
                    <div style={{ padding: '4px 0' }}>
                      {services.map((svc, si) => {
                        const sel = perSvcs[idx]?.id === svc.id
                        return (
                          <button key={svc.id} onClick={() => setPerSvcs(prev => prev.map((x,j) => j===idx ? svc : x))}
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', textAlign: 'left', padding: '12px 16px', background: sel ? a(ac, .08) : 'transparent', border: 'none', cursor: 'pointer', fontFamily: 'inherit', transition: 'background .12s' }}>
                            <p style={{ fontSize: 13, fontWeight: sel ? 700 : 400, color: sel ? ac : 'rgba(255,255,255,.7)' }}>{svc.name} <span style={{ color: 'rgba(255,255,255,.3)', fontWeight: 400 }}>· {svc.duration_minutes}min</span></p>
                            <p style={{ fontSize: 14, fontWeight: 800, color: sel ? ac : 'rgba(255,255,255,.35)' }}>${Number(svc.price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}</p>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ═══════════════════════════════════ STEP 3 ══ */}
        {step === 3 && !result && (
          <div style={{ padding: '8px 24px 0' }}>
            <div style={{ position: 'relative', marginBottom: 32 }}>
              <span style={{ fontSize: 140, fontWeight: 900, color: '#FFFFFF', opacity: .03, lineHeight: 1, pointerEvents: 'none', userSelect: 'none', letterSpacing: '-.06em', display: 'block' }}>03</span>
              <div style={{ position: 'absolute', bottom: 0, left: 0 }}>
                <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.2em', textTransform: 'uppercase', color: a(ac, .8), marginBottom: 8 }}>Reserva · Profesional</p>
                <h1 style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-.035em', lineHeight: 1, color: '#FFFFFF' }}>¿Con quién<br />prefieres?</h1>
              </div>
            </div>

            {bookingType === 'auto_assign' ? (
              <div style={{ padding: '28px 24px', borderRadius: 16, border: `1px solid ${LINE}`, background: 'rgba(255,255,255,.03)', display: 'flex', alignItems: 'flex-start', gap: 16 }}>
                <div style={{ width: 44, height: 44, borderRadius: 12, background: a(ac, .12), border: `1px solid ${a(ac, .25)}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Users style={{ width: 18, height: 18, color: ac }} />
                </div>
                <div>
                  <p style={{ fontSize: 15, fontWeight: 700, color: '#FFFFFF', marginBottom: 6 }}>Asignación automática</p>
                  <p style={{ fontSize: 13, color: SUB, lineHeight: 1.6 }}>El sistema asignará el profesional más disponible para cada integrante del grupo.</p>
                </div>
              </div>
            ) : (
              <>
                {eligibleStaff.length < staff.length && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 20, padding: '8px 12px', borderRadius: 8, background: a(ac, .06), border: `1px solid ${a(ac, .15)}` }}>
                    <Lock style={{ width: 11, height: 11, color: a(ac, .7) }} />
                    <p style={{ fontSize: 11, color: SUB }}>Mostrando solo los disponibles para tu servicio.</p>
                  </div>
                )}

                {/* Auto option */}
                {bookingType !== 'same_staff' && (
                  <div style={{ marginBottom: 24 }}>
                    <button onClick={() => setStaff('auto')}
                      style={{ display: 'flex', alignItems: 'center', width: '100%', padding: '16px 0', background: 'transparent', border: 'none', borderBottom: `1px solid ${LINE}`, cursor: 'pointer', fontFamily: 'inherit', gap: 16 }}>
                      <div style={{ width: 56, height: 56, borderRadius: '50%', background: staffSel === 'auto' ? a(ac, .12) : 'rgba(255,255,255,.05)', border: `2px solid ${staffSel === 'auto' ? ac : 'rgba(255,255,255,.1)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'all .18s', boxShadow: staffSel === 'auto' ? `0 0 20px ${a(ac, .2)}` : 'none' }}>
                        <Shuffle style={{ width: 18, height: 18, color: staffSel === 'auto' ? ac : 'rgba(255,255,255,.3)' }} />
                      </div>
                      <div style={{ textAlign: 'left' }}>
                        <p style={{ fontSize: 15, fontWeight: 600, color: staffSel === 'auto' ? ac : '#FFFFFF', marginBottom: 2 }}>Sin preferencia</p>
                        <p style={{ fontSize: 12, color: SUB }}>El más disponible</p>
                      </div>
                    </button>
                  </div>
                )}

                {/* Staff list */}
                <div>
                  {eligibleStaff.map((member, idx) => {
                    const [avBg, avFg] = avColor(member.id)
                    const sel = staffSel !== 'auto' && (staffSel as StaffMember | null)?.id === member.id
                    return (
                      <button key={member.id} onClick={() => setStaff(member)}
                        style={{ display: 'flex', alignItems: 'center', width: '100%', padding: '16px 0', background: 'transparent', border: 'none', borderTop: idx === 0 ? `1px solid ${LINE}` : 'none', borderBottom: `1px solid ${LINE}`, cursor: 'pointer', fontFamily: 'inherit', gap: 16, transition: 'background .12s' }}>
                        <div style={{ position: 'relative', flexShrink: 0 }}>
                          <div style={{ width: 56, height: 56, borderRadius: '50%', background: avBg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 800, color: avFg, border: `2px solid ${sel ? ac : 'transparent'}`, transition: 'all .18s', boxShadow: sel ? `0 0 20px ${a(ac, .25)}` : 'none' }}>
                            {ini(member.full_name)}
                          </div>
                          {sel && <div style={{ position: 'absolute', bottom: -2, right: -2, width: 18, height: 18, borderRadius: '50%', background: ac, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px solid #080808' }}>
                            <svg width="8" height="8" viewBox="0 0 8 8" fill="none"><path d="M1 4l2 2 4-3" stroke={fgc} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
                          </div>}
                        </div>
                        <div style={{ textAlign: 'left', flex: 1 }}>
                          <p style={{ fontSize: 15, fontWeight: sel ? 700 : 500, color: sel ? ac : '#FFFFFF', marginBottom: 2 }}>{member.full_name}</p>
                          <p style={{ fontSize: 12, color: SUB }}>{member.speciality ?? 'Profesional'}</p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* ═══════════════════════════════════ STEP 4 ══ */}
        {step === 4 && !result && (
          <div>
            <div style={{ padding: '8px 24px 0' }}>
              <div style={{ position: 'relative', marginBottom: 28 }}>
                <span style={{ fontSize: 140, fontWeight: 900, color: '#FFFFFF', opacity: .03, lineHeight: 1, pointerEvents: 'none', userSelect: 'none', letterSpacing: '-.06em', display: 'block' }}>04</span>
                <div style={{ position: 'absolute', bottom: 0, left: 0 }}>
                  <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.2em', textTransform: 'uppercase', color: a(ac, .8), marginBottom: 8 }}>Reserva · Fecha y hora</p>
                  <h1 style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-.035em', lineHeight: 1, color: '#FFFFFF' }}>¿Cuándo<br />nos vemos?</h1>
                </div>
              </div>
            </div>

            {/* Date strip — dark editorial style */}
            <div style={{ overflow: 'hidden', marginBottom: 28 }}>
              <div style={{ display: 'flex', gap: 6, overflowX: 'auto', scrollbarWidth: 'none', padding: '4px 24px 8px', WebkitOverflowScrolling: 'touch' }}>
                {days.map(day => {
                  const active = date ? isSameDay(day, date) : false
                  const todayF = isToday(day)
                  return (
                    <button key={day.toISOString()} onClick={() => { setDate(day); setPerTimes(Array(groupSize).fill(null)); setGroupOpt(null) }}
                      style={{ flexShrink: 0, width: 62, cursor: 'pointer', border: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '14px 6px 12px', borderRadius: 14, fontFamily: 'inherit', background: active ? ac : todayF ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.04)', boxShadow: active ? `0 8px 28px ${a(ac, .35)}` : 'none', outline: `1px solid ${active ? ac : todayF ? 'rgba(255,255,255,.14)' : 'transparent'}`, transition: 'all .2s' }}>
                      <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: active ? fg(ac) + '90' : todayF ? ac : DIM, marginBottom: 5 }}>
                        {todayF ? 'HOY' : format(day, 'EEE', { locale: es }).toUpperCase()}
                      </span>
                      <span style={{ fontSize: 28, fontWeight: 900, lineHeight: 1, color: active ? fg(ac) : '#FFFFFF', letterSpacing: '-.04em', marginBottom: 3 }}>
                        {format(day, 'd')}
                      </span>
                      <span style={{ fontSize: 9, textTransform: 'uppercase', fontWeight: 500, letterSpacing: '.05em', color: active ? fg(ac) + '70' : DIM }}>
                        {format(day, 'MMM', { locale: es })}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Time slots */}
            <div style={{ padding: '0 24px' }}>
              {!date && (
                <p style={{ fontSize: 13, color: DIM, textAlign: 'center', padding: '32px 0' }}>Elige un día para ver los horarios.</p>
              )}

              {date && bookingType === 'individual' && (() => {
                const allTimes = computeSlots(perSvcs[0]?.duration_minutes ?? 30, existingAppointments, date, services, staffSid, staffSchedules)
                const pCounts = {
                  mañana: allTimes.filter(t => { const h = parseInt(t); return h >= 6 && h < 12 }).length,
                  tarde:  allTimes.filter(t => { const h = parseInt(t); return h >= 12 && h < 18 }).length,
                  noche:  allTimes.filter(t => { const h = parseInt(t); return h >= 18 }).length,
                }
                const times = timePeriod === 'todos' ? allTimes : allTimes.filter(t => {
                  const h = parseInt(t)
                  if (timePeriod === 'mañana') return h >= 6 && h < 12
                  if (timePeriod === 'tarde')  return h >= 12 && h < 18
                  if (timePeriod === 'noche')  return h >= 18
                  return true
                })
                return (
                  <div>
                    {/* Filtro Mañana/Tarde/Noche */}
                    {allTimes.length > 0 && (
                      <div style={{ display: 'flex', gap: 5, marginBottom: 18, padding: '3px', background: 'rgba(255,255,255,.05)', borderRadius: 12 }}>
                        {([
                          { k: 'todos' as const,   label: 'Todos',   count: allTimes.length },
                          { k: 'mañana' as const,  label: 'Mañana',  count: pCounts.mañana  },
                          { k: 'tarde' as const,   label: 'Tarde',   count: pCounts.tarde   },
                          { k: 'noche' as const,   label: 'Noche',   count: pCounts.noche   },
                        ]).map(p => {
                          const sel = timePeriod === p.k
                          return (
                            <button key={p.k} onClick={() => setTimePeriod(p.k)}
                              style={{ flex: 1, height: 34, borderRadius: 9, border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 11, fontWeight: sel ? 700 : 400, background: sel ? 'rgba(255,255,255,.12)' : 'transparent', color: sel ? '#FFFFFF' : 'rgba(255,255,255,.38)', transition: 'all .18s', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                              {p.label}
                              {p.count > 0 && <span style={{ fontSize: 10, fontWeight: 700, color: sel ? ac : 'rgba(255,255,255,.22)' }}>{p.count}</span>}
                            </button>
                          )
                        })}
                      </div>
                    )}
                    {times.length === 0 ? (
                      <div style={{ textAlign: 'center', padding: '28px 0' }}>
                        <p style={{ fontSize: 14, color: 'rgba(255,255,255,.4)' }}>{allTimes.length === 0 ? 'Sin horarios disponibles — elige otro día' : 'Sin horarios en este periodo'}</p>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {times.map(t => {
                          const sel = perTimes[0] === t
                          return (
                            <button key={t} onClick={() => setPerTimes([t])}
                              style={{ height: 52, minWidth: 82, padding: '0 16px', borderRadius: 12, border: `1px solid ${sel ? ac : 'rgba(255,255,255,.12)'}`, cursor: 'pointer', fontFamily: 'inherit', fontSize: 16, fontWeight: 700, letterSpacing: '-.01em', fontVariantNumeric: 'tabular-nums', background: sel ? ac : 'rgba(255,255,255,.04)', color: sel ? fg(ac) : 'rgba(255,255,255,.75)', boxShadow: sel ? `0 0 24px ${a(ac, .35)}` : 'none', transition: 'all .18s' }}>
                              {t}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })()}

              {date && bookingType === 'separate' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <p style={{ fontSize: 12, color: SUB, borderTop: `1px solid ${LINE}`, paddingTop: 14 }}>Cada persona elige su horario.</p>
                  {persons.map((_, idx) => {
                    const slotsP = slotsForPerson(idx); const svc = perSvcs[idx]
                    return (
                      <div key={idx} style={{ border: `1px solid ${perTimes[idx] ? a(ac, .3) : LINE}`, borderRadius: 14, overflow: 'hidden' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: 'rgba(255,255,255,.03)', borderBottom: `1px solid ${LINE}` }}>
                          <span style={{ fontSize: 12, fontWeight: 600 }}>{svc?.name ?? `Persona ${idx+1}`}</span>
                          {perTimes[idx] && <span style={{ fontSize: 13, fontWeight: 700, color: ac, fontVariantNumeric: 'tabular-nums' }}>{perTimes[idx]}</span>}
                        </div>
                        <div style={{ padding: '12px 12px', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {slotsP.length === 0 ? <p style={{ fontSize: 12, color: DIM, width: '100%', textAlign: 'center', padding: '8px 0' }}>Sin disponibilidad.</p> :
                            slotsP.map(t => {
                              const sel = perTimes[idx] === t
                              return (
                                <button key={t} onClick={() => setPerTimes(prev => prev.map((x,j) => j===idx?t:x))}
                                  style={{ height: 44, minWidth: 70, padding: '0 12px', borderRadius: 10, border: `1px solid ${sel ? ac : 'rgba(255,255,255,.1)'}`, cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 700, fontVariantNumeric: 'tabular-nums', background: sel ? ac : 'rgba(255,255,255,.04)', color: sel ? fg(ac) : 'rgba(255,255,255,.65)', transition: 'all .15s' }}>
                                  {t}
                                </button>
                              )
                            })
                          }
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {date && (bookingType === 'same_staff' || bookingType === 'auto_assign') && (
                groupOptions.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '32px 0', borderTop: `1px solid ${LINE}` }}>
                    <p style={{ fontSize: 15, color: 'rgba(255,255,255,.4)' }}>Sin opciones para {groupSize} personas este día.</p>
                  </div>
                ) : (
                  <div>
                    <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.2em', textTransform: 'uppercase', color: DIM, marginBottom: 14, borderTop: `1px solid ${LINE}`, paddingTop: 14 }}>Opciones de horario</p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {groupOptions.map(opt => {
                        const sel = groupOption?.key === opt.key
                        return (
                          <button key={opt.key} onClick={() => setGroupOpt(opt)}
                            style={{ textAlign: 'left', border: `1px solid ${sel ? ac : 'rgba(255,255,255,.1)'}`, cursor: 'pointer', fontFamily: 'inherit', background: sel ? a(ac, .1) : 'rgba(255,255,255,.03)', borderRadius: 14, padding: '16px 18px', transition: 'all .18s', boxShadow: sel ? `0 0 28px ${a(ac, .15)}` : 'none' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
                              <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.1em', padding: '3px 10px', borderRadius: 999, background: opt.type === 'parallel' ? 'rgba(82,208,142,.15)' : 'rgba(224,169,74,.12)', color: opt.type === 'parallel' ? '#52D08E' : '#E0A94A' }}>
                                {opt.type === 'parallel' ? '✦ SIMULTÁNEO' : `⟳ MÁX ${opt.maxWaitMinutes}MIN`}
                              </span>
                              <span style={{ fontSize: 22, fontWeight: 900, color: sel ? ac : '#FFFFFF', fontVariantNumeric: 'tabular-nums', letterSpacing: '-.04em' }}>{opt.startTime}</span>
                            </div>
                            <p style={{ fontSize: 11, color: SUB, letterSpacing: '.02em' }}>
                              {opt.assignments.map((a, i) => `P${i+1} · ${a.time}`).join('  ·  ')}
                            </p>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              )}
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════ STEP 5 ══ */}
        {step === 5 && !result && (
          <div style={{ padding: '8px 24px 0' }}>
            <div style={{ position: 'relative', marginBottom: 32 }}>
              <span style={{ fontSize: 140, fontWeight: 900, color: '#FFFFFF', opacity: .03, lineHeight: 1, pointerEvents: 'none', userSelect: 'none', letterSpacing: '-.06em', display: 'block' }}>05</span>
              <div style={{ position: 'absolute', bottom: 0, left: 0 }}>
                <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.2em', textTransform: 'uppercase', color: a(ac, .8), marginBottom: 8 }}>Reserva · Datos</p>
                <h1 style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-.035em', lineHeight: 1, color: '#FFFFFF' }}>{groupSize === 1 ? 'Tus datos' : 'Datos del grupo'}</h1>
              </div>
            </div>

            {groupSize === 1 ? (
              <div>
                {/* Compact summary */}
                <div style={{ padding: '14px 16px', borderRadius: 12, background: a(ac, .08), border: `1px solid ${a(ac, .2)}`, marginBottom: 32, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <div>
                    <p style={{ fontSize: 13, fontWeight: 700, color: '#FFFFFF', marginBottom: 2 }}>{perSvcs[0]?.name}</p>
                    <p style={{ fontSize: 11, color: SUB, textTransform: 'capitalize' }}>
                      {date ? format(date, "d MMM", { locale: es }) : ''} · {perTimes[0]}
                      {staffSel && staffSel !== 'auto' ? ` · ${(staffSel as StaffMember).full_name.split(' ')[0]}` : ''}
                    </p>
                  </div>
                  <p style={{ fontSize: 20, fontWeight: 900, color: ac, letterSpacing: '-.04em', flexShrink: 0 }}>
                    ${Number(perSvcs[0]?.price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}
                  </p>
                </div>

                {/* Underline-style fields */}
                {[
                  { key: 'phone', label: 'Teléfono', type: 'tel', value: phone, onChange: (v: string) => { setPhone(v); setPrefilled(false) }, onBlur: handlePhoneBlur, placeholder: '555 · 0000', autoComplete: 'tel' },
                  { key: 'name',  label: 'Nombre completo *', type: 'text', value: name,  onChange: (v: string) => setName(v),  placeholder: 'Tu nombre',     autoComplete: 'name' },
                  { key: 'email', label: 'Correo electrónico · opcional', type: 'email', value: email, onChange: (v: string) => setEmail(v), placeholder: 'tu@correo.com', autoComplete: 'email' },
                ].map(f => (
                  <div key={f.key} style={{ marginBottom: 24 }}>
                    <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '.16em', textTransform: 'uppercase', color: DIM, marginBottom: 10 }}>{f.label}</label>
                    <div style={{ position: 'relative' }}>
                      <input
                        type={f.type} placeholder={f.placeholder} value={f.value}
                        onChange={e => f.onChange(e.target.value)}
                        onBlur={f.key === 'phone' ? f.onBlur : undefined}
                        autoComplete={f.autoComplete}
                        style={{ width: '100%', background: 'transparent', border: 'none', borderBottom: `1px solid ${f.value ? a(ac, .4) : 'rgba(255,255,255,.15)'}`, padding: '10px 0', fontSize: 18, color: '#FFFFFF', fontFamily: 'inherit', outline: 'none', transition: 'border-color .2s', fontWeight: 500, WebkitAppearance: 'none' }}
                      />
                      {f.key === 'phone' && lookingUp && (
                        <div style={{ position: 'absolute', right: 0, top: '50%', transform: 'translateY(-50%)' }}>
                          <Loader2 style={{ width: 16, height: 16, color: DIM, animation: 'bk-spin 1s linear infinite' }} />
                        </div>
                      )}
                    </div>
                    {f.key === 'phone' && prefilled && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8 }}>
                        <CheckCircle2 style={{ width: 12, height: 12, color: ac }} />
                        <span style={{ fontSize: 11, color: a(ac, .8) }}>Datos precargados.</span>
                      </div>
                    )}
                    {f.key === 'email' && (
                      <p style={{ fontSize: 11, color: DIM, marginTop: 8, display: 'flex', alignItems: 'center', gap: 5 }}>
                        <Mail style={{ width: 11, height: 11 }} /> Para recordatorio automático
                      </p>
                    )}
                  </div>
                ))}

                {/* Notes */}
                <div style={{ marginBottom: 20 }}>
                  <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '.16em', textTransform: 'uppercase', color: DIM, marginBottom: 10 }}>Notas · opcional</label>
                  <textarea placeholder="Preferencias, alergias..." value={notes} onChange={e => setNotes(e.target.value)} rows={2}
                    style={{ width: '100%', background: 'transparent', border: 'none', borderBottom: '1px solid rgba(255,255,255,.15)', padding: '10px 0', fontSize: 16, color: '#FFFFFF', fontFamily: 'inherit', outline: 'none', resize: 'none', lineHeight: 1.5, WebkitAppearance: 'none' }} />
                </div>

                {error && (
                  <div style={{ display: 'flex', gap: 8, padding: '12px 14px', borderRadius: 12, background: 'rgba(232,103,90,.12)', border: '1px solid rgba(232,103,90,.25)', alignItems: 'flex-start' }}>
                    <AlertCircle style={{ width: 14, height: 14, color: '#E8675A', flexShrink: 0, marginTop: 1 }} />
                    <p style={{ fontSize: 13, color: '#E8675A', lineHeight: 1.4 }}>{error}</p>
                  </div>
                )}
              </div>
            ) : (
              /* Group data forms */
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ padding: '10px 14px', borderRadius: 10, background: a(ac, .08), border: `1px solid ${a(ac, .2)}` }}>
                  <p style={{ fontSize: 12, color: a(ac, .9), fontWeight: 600 }}>
                    {bookingType === 'separate' ? `Citas separadas · ${date ? format(date, "d 'de' MMMM", { locale: es }) : ''}` :
                     `${groupOption?.type === 'parallel' ? 'Simultáneo' : `Espera máx. ${groupOption?.maxWaitMinutes}min`} · Desde las ${groupOption?.startTime}`}
                  </p>
                </div>
                {persons.map((p, i) => {
                  const t = bookingType === 'separate' ? perTimes[i] : groupOption?.assignments[i]?.time
                  return (
                    <div key={i} style={{ border: `1px solid ${LINE}`, borderRadius: 14, overflow: 'hidden' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 16px', background: 'rgba(255,255,255,.03)', borderBottom: `1px solid ${LINE}` }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{ width: 22, height: 22, borderRadius: 6, background: a(ac, .15), border: `1px solid ${a(ac, .3)}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <span style={{ fontSize: 10, fontWeight: 800, color: ac }}>{i+1}</span>
                          </div>
                          <span style={{ fontSize: 12, fontWeight: 600 }}>Persona {i+1}</span>
                        </div>
                        {t && <span style={{ fontSize: 12, color: ac, fontWeight: 700 }}>{t} hrs</span>}
                      </div>
                      <div style={{ padding: '16px' }}>
                        {[
                          { label: 'Teléfono', type: 'tel', value: p.phone, onChange: (v: string) => setPersons(prev => prev.map((x,j) => j===i ? {...x, phone: v} : x)), placeholder: '555-0000' },
                          { label: 'Nombre *', type: 'text', value: p.name,  onChange: (v: string) => setPersons(prev => prev.map((x,j) => j===i ? {...x, name: v} : x)),  placeholder: 'Nombre completo' },
                          { label: 'Correo · opcional', type: 'email', value: p.email, onChange: (v: string) => setPersons(prev => prev.map((x,j) => j===i ? {...x, email: v} : x)), placeholder: 'correo@' },
                        ].map((f, fi) => (
                          <div key={f.label} style={{ marginBottom: fi < 2 ? 16 : 0 }}>
                            <label style={{ fontSize: 9, fontWeight: 700, letterSpacing: '.15em', textTransform: 'uppercase', color: DIM, display: 'block', marginBottom: 6 }}>{f.label}</label>
                            <input type={f.type} placeholder={f.placeholder} value={f.value} onChange={e => f.onChange(e.target.value)}
                              style={{ width: '100%', background: 'transparent', border: 'none', borderBottom: `1px solid ${f.value ? a(ac, .35) : 'rgba(255,255,255,.1)'}`, padding: '8px 0', fontSize: 16, color: '#FFFFFF', fontFamily: 'inherit', outline: 'none', transition: 'border-color .18s', WebkitAppearance: 'none' }} />
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })}
                {error && (
                  <div style={{ display: 'flex', gap: 8, padding: '12px 14px', borderRadius: 12, background: 'rgba(232,103,90,.1)', border: '1px solid rgba(232,103,90,.2)', alignItems: 'flex-start' }}>
                    <AlertCircle style={{ width: 14, height: 14, color: '#E8675A', flexShrink: 0, marginTop: 1 }} />
                    <p style={{ fontSize: 13, color: '#E8675A', lineHeight: 1.4 }}>{error}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ═══════════ CONFIRMACIÓN ═══════════ */}
        {result && date && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '64px 28px 48px', minHeight: 'calc(100dvh - 76px)' }}>
            {/* Glowing checkmark */}
            <div style={{ width: 72, height: 72, borderRadius: '50%', background: result.status === 'confirmada' ? 'rgba(82,208,142,.12)' : 'rgba(224,169,74,.1)', border: `1px solid ${result.status === 'confirmada' ? 'rgba(82,208,142,.3)' : 'rgba(224,169,74,.25)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 32, boxShadow: result.status === 'confirmada' ? '0 0 40px rgba(82,208,142,.15)' : '0 0 40px rgba(224,169,74,.1)' }}>
              <CheckCircle2 style={{ width: 32, height: 32, color: result.status === 'confirmada' ? '#52D08E' : '#E0A94A' }} />
            </div>

            <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.2em', textTransform: 'uppercase', color: DIM, marginBottom: 14 }}>
              {result.status === 'confirmada' ? 'Confirmado' : 'Solicitud enviada'}
            </p>
            <h1 style={{ fontSize: 40, fontWeight: 900, color: '#FFFFFF', letterSpacing: '-.04em', lineHeight: 1.02, textAlign: 'center', marginBottom: 14 }}>
              {result.status === 'confirmada' ? 'Te esperamos.' : 'Lo tenemos.'}
            </h1>
            <p style={{ fontSize: 14, color: SUB, textAlign: 'center', lineHeight: 1.7, maxWidth: 280, marginBottom: 48 }}>
              {result.status === 'confirmada'
                ? groupSize > 1 ? `${groupSize} citas el ${format(date, "d 'de' MMMM", { locale: es })} · ${tenant.name}` : `${format(date, "d 'de' MMMM", { locale: es })} a las ${perTimes[0]} · ${tenant.name}`
                : `${tenant.name} revisará tu solicitud y te confirmará pronto.`}
            </p>

            {/* Summary card — dark with accent stripe */}
            <div style={{ width: '100%', borderRadius: 16, overflow: 'hidden', border: `1px solid ${LINE}` }}>
              <div style={{ height: 2, background: ac, boxShadow: `0 0 12px ${a(ac, .5)}` }} />
              <div style={{ padding: '20px 22px', background: 'rgba(255,255,255,.03)', display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <p style={{ fontSize: 16, fontWeight: 700, color: '#FFFFFF', marginBottom: 3 }}>{perSvcs[0]?.name ?? 'Reserva grupal'}</p>
                    <p style={{ fontSize: 12, color: SUB }}>{groupSize > 1 ? `${groupSize} personas` : `${perSvcs[0]?.duration_minutes} min`}</p>
                  </div>
                  {perSvcs[0]?.price && <p style={{ fontSize: 22, fontWeight: 900, color: ac, letterSpacing: '-.04em' }}>${Number(perSvcs[0].price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}</p>}
                </div>
                <div style={{ height: 1, background: LINE }} />
                <div>
                  <p style={{ fontSize: 14, fontWeight: 600, color: '#FFFFFF', textTransform: 'capitalize', marginBottom: 2 }}>{format(date, "EEEE d 'de' MMMM", { locale: es })}</p>
                  <p style={{ fontSize: 12, color: SUB }}>
                    {groupSize === 1 && perTimes[0] ? `${perTimes[0]} hrs` : ''}
                    {groupOption ? `Desde las ${groupOption.startTime} hrs` : ''}
                  </p>
                </div>
              </div>
            </div>

            <button onClick={() => { setStep(1); setGS(1); setBT('individual'); setPerSvcs([null]); setPerTimes([null]); setPersons([{name:'',phone:'',email:''}]); setStaff(null); setDate(null); setGroupOpt(null); setName(''); setPhone(''); setEmail(''); setNotes(''); setResult(null); setPrefilled(false) }}
              style={{ marginTop: 32, fontSize: 13, fontWeight: 600, color: SUB, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '.04em', textTransform: 'uppercase' }}>
              Nueva reserva →
            </button>
          </div>
        )}
      </div>

      {/* ── STICKY CTA ── */}
      {!result && (
        <div style={{ flexShrink: 0, background: 'rgba(8,8,8,.92)', backdropFilter: 'blur(32px)', WebkitBackdropFilter: 'blur(32px)', borderTop: `1px solid ${LINE}`, padding: `14px 24px max(26px,env(safe-area-inset-bottom))`, zIndex: 20 }}>
          <button onClick={handleNext} disabled={!canGo || isPending}
            style={{ width: '100%', height: 64, borderRadius: 18, border: `1px solid ${canGo ? a(ac, .4) : LINE}`, cursor: canGo && !isPending ? 'pointer' : 'default', fontFamily: 'inherit', fontSize: 16, fontWeight: 700, letterSpacing: '.01em', background: canGo ? a(ac, .12) : 'transparent', color: canGo ? ac : 'rgba(255,255,255,.2)', boxShadow: canGo ? `0 0 32px ${a(ac, .18)}, inset 0 0 32px ${a(ac, .04)}` : 'none', transition: 'all .28s cubic-bezier(.4,0,.2,1)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            {isPending
              ? <><Loader2 style={{ width: 17, height: 17, animation: 'bk-spin 1s linear infinite' }} /> Reservando...</>
              : <>{step === 5 ? 'Confirmar reserva' : 'Continuar'} <span style={{ opacity: .5 }}>→</span></>
            }
          </button>
        </div>
      )}

      <style>{`
        @keyframes bk-spin { to { transform: rotate(360deg); } }
        * { -webkit-tap-highlight-color: transparent; box-sizing: border-box; }
        ::-webkit-scrollbar { display: none; }
        input::placeholder, textarea::placeholder { color: rgba(255,255,255,.18); }
        input:focus, textarea:focus { border-bottom-color: ${ac} !important; }
      `}</style>
    </div>
  )
}
