'use client'

import { useState, useTransition, useRef, useEffect } from 'react'
import { addDays, format, isSameDay, parseISO, isToday, startOfDay } from 'date-fns'
import { es } from 'date-fns/locale'
import { createPublicAppointment, lookupCustomerByPhone, createGroupBooking } from '@/lib/actions/bookings'
import { ChevronLeft, Loader2, CheckCircle2, AlertCircle, Shuffle, Mail, Users, Lock, Clock, Star } from 'lucide-react'
import { findGroupSlots, type GroupSlotOption } from '@/lib/group-slots'

/* ── Types ─────────────────────────────────────────────────── */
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

/* ── Color math ─────────────────────────────────────────────── */
function rgb(hex: string): [number, number, number] {
  const m = hex.replace('#', '').match(/^([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i)
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [124, 58, 237]
}
function a(hex: string, alpha: number) { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${alpha})` }
function fg(hex: string) {
  const [r, g, b] = rgb(hex).map(c => { const n = c / 255; return n <= .04 ? n / 12.92 : Math.pow((n + .055) / 1.055, 2.4) })
  return .2126 * r + .7152 * g + .0722 * b > .35 ? '#0a0a0a' : '#ffffff'
}

/* ── Avatar palette ─────────────────────────────────────────── */
const PAL: [string, string][] = [
  ['#1A1A1A', '#C6A15B'], ['#0F172A', '#7C9CDB'], ['#0D2818', '#52C987'],
  ['#1C0D00', '#E8A468'], ['#1A0A1E', '#C47FD4'], ['#111827', '#94A3B8'],
]
function pal(id: string): [string, string] { let h = 0; for (const c of id) h = c.charCodeAt(0) + ((h << 5) - h); return PAL[Math.abs(h) % PAL.length] }
function ini(name: string) { return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() }

/* ── Helpers ────────────────────────────────────────────────── */
function toMin(t: string): number { const [h, m] = t.split(':').map(Number); return h * 60 + m }
function padTime(t: number) { return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` }

/* ── Slot calculator ────────────────────────────────────────── */
function computeSlots(dur: number, appts: ExistingAppt[], date: Date, svcs: Service[], sid: string | null, schedules: StaffSchedule[]): string[] {
  const dow = date.getDay()
  let dayStart = 540, dayEnd = 1140
  let breakStart: number | null = null, breakEnd: number | null = null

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
    .filter(x => {
      const d = parseISO(x.scheduled_at)
      return d.getUTCFullYear() === date.getFullYear() && d.getUTCMonth() === date.getMonth() && d.getUTCDate() === date.getDate() &&
        (!sid || sid === 'auto' || x.staff_id === sid)
    })
    .map(x => { const d = parseISO(x.scheduled_at), s = d.getUTCHours() * 60 + d.getUTCMinutes(); return { s, e: s + (svcs.find(v => v.id === x.service_id)?.duration_minutes ?? 30) } })

  const out: string[] = []
  for (let t = dayStart; t + dur <= dayEnd; t += 30) {
    if (busy.some(b => t < b.e && t + dur > b.s)) continue
    if (breakStart !== null && breakEnd !== null && t < breakEnd && t + dur > breakStart) continue
    out.push(padTime(t))
  }
  return out
}

/* ================================================================
   MAIN COMPONENT
   ================================================================ */
export function BookingPage({ tenant, services, existingAppointments, staff, staffServices, staffSchedules = [] }: Props) {
  const [step, setStep]       = useState<1 | 2 | 3 | 4 | 5>(1)
  const [groupSize, setGS]    = useState(1)
  const [bookingType, setBT]  = useState<BookingType>('individual')
  const [perSvcs,   setPerSvcs]   = useState<(Service | null)[]>([null])
  const [perTimes,  setPerTimes]  = useState<(string | null)[]>([null])
  const [persons,   setPersons]   = useState([{ name: '', phone: '', email: '' }])
  const [staffSel, setStaff] = useState<StaffMember | 'auto' | null>(null)
  const [date,        setDate]      = useState<Date | null>(null)
  const [groupOption, setGroupOpt]  = useState<GroupSlotOption | null>(null)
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

  const ac   = tenant.brand_color || '#111827'
  const fgc  = fg(ac)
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
    ? findGroupSlots(groupSize, maxDur, existingAppointments, date, services, groupStaffIds, staffSchedules)
    : []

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
    setPerSvcs(prev => fill(prev, null))
    setPerTimes(prev => fill(prev, null))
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

  /* ── Design tokens ── */
  const C = { bg: '#F8F7F4', card: '#FFFFFF', text: '#0A0A0A', sub: '#6B7280', dim: '#C4C4C4', line: '#EFEFEF' }
  const STEPS = ['Personas', 'Servicios', 'Profesional', 'Fecha y hora', 'Tus datos']
  const BT_DESC: Record<string, string> = {
    separate: 'Cada persona elige su propio horario, de forma independiente.',
    same_staff: 'El grupo quiere el mismo profesional, en turnos consecutivos.',
    auto_assign: 'El sistema asigna profesionales y busca el mejor horario grupal.',
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: C.bg, display: 'flex', flexDirection: 'column', fontFamily: '"Inter", -apple-system, system-ui, sans-serif', WebkitFontSmoothing: 'antialiased', overscrollBehavior: 'none' }}>

      {/* ── HEADER ── */}
      <header style={{ flexShrink: 0, background: '#0A0A0A', position: 'relative', overflow: 'hidden' }}>
        {/* ambient glow */}
        <div style={{ position: 'absolute', top: -60, right: -40, width: 200, height: 200, borderRadius: '50%', background: `radial-gradient(circle, ${a(ac, .3)} 0%, transparent 70%)`, pointerEvents: 'none' }} />
        <div style={{ padding: `max(18px,env(safe-area-inset-top)) 22px 18px`, position: 'relative' }}>
          {/* Nav row */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
            {step > 1 && !result
              ? <button onClick={() => setStep(s => (s-1) as 1|2|3|4|5)} style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(255,255,255,.07)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}><ChevronLeft style={{ width: 18, height: 18 }} /></button>
              : tenant.public_page_enabled && tenant.slug
              ? <a href={`/${tenant.slug}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'rgba(255,255,255,.4)', textDecoration: 'none' }}><ChevronLeft style={{ width: 14, height: 14 }} />Volver</a>
              : <div style={{ width: 36 }} />}

            {!result && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {[1,2,3,4,5].map(n => (
                  <div key={n} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <div style={{ width: n === step ? 24 : 6, height: 6, borderRadius: 999, background: n === step ? ac : n < step ? a(ac, .45) : 'rgba(255,255,255,.12)', transition: 'all .35s cubic-bezier(.4,0,.2,1)' }} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Business identity */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: result ? 0 : 8 }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, background: a(ac, .15), border: `1px solid ${a(ac, .3)}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: ac, boxShadow: `0 0 10px ${a(ac, .7)}` }} />
            </div>
            <div>
              <p style={{ fontSize: 14, fontWeight: 700, color: '#FFFFFF', letterSpacing: '-.01em', lineHeight: 1.2 }}>{tenant.name}</p>
              <p style={{ fontSize: 10, color: 'rgba(255,255,255,.35)', textTransform: 'uppercase', letterSpacing: '.1em' }}>{tenant.business_type}</p>
            </div>
          </div>

          {!result && (
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
              <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: a(ac, .7) }}>
                {step} / 5 · {STEPS[step-1]}
              </p>
            </div>
          )}
        </div>
      </header>

      {/* ── CONTENT ── */}
      <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', WebkitOverflowScrolling: 'touch', paddingBottom: result ? 'max(48px,env(safe-area-inset-bottom))' : 120 }}>

        {/* ═══ STEP 1: Personas y tipo ═══ */}
        {step === 1 && !result && (
          <div style={{ padding: '40px 22px 0' }}>
            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.16em', textTransform: 'uppercase', color: a(ac, .75), marginBottom: 10 }}>Reserva</p>
            <h1 style={{ fontSize: 38, fontWeight: 800, color: C.text, letterSpacing: '-.04em', lineHeight: 1.02, marginBottom: 36 }}>¿Para cuántas<br />personas?</h1>

            {/* Selector de cantidad */}
            <div style={{ display: 'flex', gap: 12, marginBottom: 32 }}>
              {[1,2,3,4].map(n => {
                const sel = groupSize === n
                return (
                  <button key={n} onClick={() => { setGS(n); if (n === 1) setBT('individual') }}
                    style={{ flex: 1, height: 72, borderRadius: 16, border: `1.5px solid ${sel ? ac : C.line}`, cursor: 'pointer', fontFamily: 'inherit', fontSize: 26, fontWeight: 800, letterSpacing: '-.02em', background: sel ? '#0A0A0A' : C.card, color: sel ? ac : C.text, boxShadow: sel ? `0 8px 28px ${a(ac, .2)}, inset 0 1px 0 ${a(ac, .15)}` : '0 1px 3px rgba(0,0,0,.05)', transition: 'all .2s' }}>
                    {n}
                  </button>
                )
              })}
            </div>

            {/* Tipo de reserva — solo si >1 */}
            {groupSize > 1 && (
              <div>
                <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.dim, marginBottom: 12 }}>Tipo de reserva</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {([
                    { type: 'separate'    as BookingType, icon: '↗', title: 'Citas separadas'           },
                    { type: 'same_staff'  as BookingType, icon: '⊙', title: 'Mismo profesional'         },
                    { type: 'auto_assign' as BookingType, icon: '◎', title: 'El sistema asigna'         },
                  ]).map(opt => {
                    const sel = bookingType === opt.type
                    return (
                      <button key={opt.type} onClick={() => setBT(opt.type)}
                        style={{ textAlign: 'left', border: `1.5px solid ${sel ? ac : C.line}`, cursor: 'pointer', fontFamily: 'inherit', background: sel ? '#0A0A0A' : C.card, borderRadius: 16, padding: '18px 20px', transition: 'all .18s', display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                        <div style={{ width: 36, height: 36, borderRadius: 10, background: sel ? a(ac, .15) : '#F3F4F6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, color: sel ? ac : C.sub, flexShrink: 0 }}>
                          {opt.icon}
                        </div>
                        <div>
                          <p style={{ fontSize: 14, fontWeight: 700, color: sel ? '#FFFFFF' : C.text, marginBottom: 4 }}>{opt.title}</p>
                          <p style={{ fontSize: 12, color: sel ? 'rgba(255,255,255,.5)' : C.sub, lineHeight: 1.5 }}>{BT_DESC[opt.type]}</p>
                        </div>
                        {sel && <div style={{ marginLeft: 'auto', width: 20, height: 20, borderRadius: '50%', background: ac, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M1.5 5l2.5 2.5L8.5 2" stroke={fgc} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg></div>}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ═══ STEP 2: Servicios ═══ */}
        {step === 2 && !result && (
          <div style={{ padding: '40px 22px 0' }}>
            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.16em', textTransform: 'uppercase', color: a(ac, .75), marginBottom: 10 }}>Servicios</p>
            <h1 style={{ fontSize: 38, fontWeight: 800, color: C.text, letterSpacing: '-.04em', lineHeight: 1.02, marginBottom: 32 }}>
              {groupSize === 1 ? '¿Qué servicio\nnecesitas?' : 'Servicio por\npersona'}
            </h1>

            {groupSize === 1 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {services.map(svc => {
                  const sel = perSvcs[0]?.id === svc.id
                  return (
                    <button key={svc.id} onClick={() => setPerSvcs([svc])}
                      style={{ textAlign: 'left', border: 'none', cursor: 'pointer', fontFamily: 'inherit', background: 'transparent', padding: 0 }}>
                      <div style={{ background: sel ? '#0A0A0A' : C.card, borderRadius: 18, padding: '22px 22px', border: `1.5px solid ${sel ? ac : C.line}`, transition: 'all .2s', boxShadow: sel ? `0 12px 40px ${a(ac, .18)}` : '0 1px 3px rgba(0,0,0,.04)' }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ fontSize: 17, fontWeight: 700, color: sel ? '#FFFFFF' : C.text, letterSpacing: '-.025em', marginBottom: 6, lineHeight: 1.2 }}>{svc.name}</p>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <Clock style={{ width: 11, height: 11, color: sel ? 'rgba(255,255,255,.4)' : C.dim }} />
                              <span style={{ fontSize: 12, color: sel ? 'rgba(255,255,255,.45)' : C.sub }}>{svc.duration_minutes} min</span>
                            </div>
                          </div>
                          <p style={{ fontSize: 26, fontWeight: 800, color: sel ? ac : C.text, letterSpacing: '-.04em', flexShrink: 0, lineHeight: 1 }}>
                            ${Number(svc.price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}
                          </p>
                        </div>
                        {svc.description && <p style={{ fontSize: 13, color: sel ? 'rgba(255,255,255,.4)' : C.sub, marginTop: 12, lineHeight: 1.5, paddingTop: 12, borderTop: `1px solid ${sel ? 'rgba(255,255,255,.08)' : C.line}` }}>{svc.description}</p>}
                      </div>
                    </button>
                  )
                })}
                {services.length === 0 && <p style={{ textAlign: 'center', color: C.dim, padding: '64px 0', fontSize: 14 }}>No hay servicios disponibles.</p>}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {persons.map((_, idx) => (
                  <div key={idx} style={{ background: C.card, borderRadius: 18, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,.06)' }}>
                    <div style={{ background: '#0A0A0A', padding: '12px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 26, height: 26, borderRadius: 8, background: a(ac, .2), border: `1px solid ${a(ac, .35)}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <span style={{ fontSize: 12, fontWeight: 800, color: ac }}>{idx + 1}</span>
                        </div>
                        <span style={{ fontSize: 13, fontWeight: 600, color: '#FFFFFF' }}>Persona {idx + 1}</span>
                      </div>
                      {perSvcs[idx] && <span style={{ fontSize: 12, color: a(ac, .9), fontWeight: 600 }}>{perSvcs[idx]!.name}</span>}
                    </div>
                    <div style={{ padding: '12px' }}>
                      {services.map(svc => {
                        const sel = perSvcs[idx]?.id === svc.id
                        return (
                          <button key={svc.id} onClick={() => setPerSvcs(prev => prev.map((x, j) => j === idx ? svc : x))}
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', textAlign: 'left', padding: '11px 14px', borderRadius: 12, border: 'none', cursor: 'pointer', fontFamily: 'inherit', background: sel ? '#0A0A0A' : '#F8F7F4', marginBottom: 4, transition: 'all .15s' }}>
                            <div>
                              <p style={{ fontSize: 13, fontWeight: 700, color: sel ? ac : C.text }}>{svc.name}</p>
                              <p style={{ fontSize: 11, color: sel ? 'rgba(255,255,255,.4)' : C.sub }}>{svc.duration_minutes} min</p>
                            </div>
                            <p style={{ fontSize: 15, fontWeight: 800, color: sel ? ac : C.text }}>
                              ${Number(svc.price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}
                            </p>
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

        {/* ═══ STEP 3: Profesional ═══ */}
        {step === 3 && !result && (
          <div style={{ padding: '40px 22px 0' }}>
            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.16em', textTransform: 'uppercase', color: a(ac, .75), marginBottom: 10 }}>Profesional</p>
            <h1 style={{ fontSize: 38, fontWeight: 800, color: C.text, letterSpacing: '-.04em', lineHeight: 1.02, marginBottom: 32 }}>¿Con quién<br />prefieres?</h1>

            {bookingType === 'auto_assign' ? (
              <div style={{ background: '#0A0A0A', borderRadius: 20, padding: '28px 24px', position: 'relative', overflow: 'hidden' }}>
                <div style={{ position: 'absolute', top: -40, right: -40, width: 140, height: 140, borderRadius: '50%', background: `radial-gradient(circle, ${a(ac,.2)} 0%, transparent 70%)`, pointerEvents: 'none' }} />
                <div style={{ width: 48, height: 48, borderRadius: 14, background: a(ac, .15), display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
                  <Users style={{ width: 22, height: 22, color: ac }} />
                </div>
                <p style={{ fontSize: 16, fontWeight: 700, color: '#FFFFFF', marginBottom: 8 }}>Asignación automática</p>
                <p style={{ fontSize: 13, color: 'rgba(255,255,255,.45)', lineHeight: 1.6 }}>El sistema encontrará la mejor combinación de profesionales y horarios para todo el grupo.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {eligibleStaff.length < staff.length && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderRadius: 12, background: a(ac, .06), border: `1px solid ${a(ac, .15)}` }}>
                    <Lock style={{ width: 12, height: 12, color: ac }} />
                    <p style={{ fontSize: 12, color: C.sub }}>Solo profesionales disponibles para los servicios elegidos.</p>
                  </div>
                )}

                {bookingType !== 'same_staff' && (
                  <button onClick={() => setStaff('auto')}
                    style={{ textAlign: 'left', border: `1.5px solid ${staffSel === 'auto' ? ac : C.line}`, cursor: 'pointer', fontFamily: 'inherit', background: staffSel === 'auto' ? '#0A0A0A' : C.card, borderRadius: 18, padding: '18px 20px', transition: 'all .18s', display: 'flex', alignItems: 'center', gap: 16 }}>
                    <div style={{ width: 52, height: 52, borderRadius: '50%', background: staffSel === 'auto' ? a(ac, .15) : '#F3F4F6', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Shuffle style={{ width: 20, height: 20, color: staffSel === 'auto' ? ac : C.dim }} />
                    </div>
                    <div>
                      <p style={{ fontSize: 15, fontWeight: 700, color: staffSel === 'auto' ? '#FFFFFF' : C.text, marginBottom: 3 }}>Sin preferencia</p>
                      <p style={{ fontSize: 12, color: staffSel === 'auto' ? 'rgba(255,255,255,.4)' : C.sub }}>El más disponible</p>
                    </div>
                  </button>
                )}

                {eligibleStaff.map(member => {
                  const [bg, fc] = pal(member.id)
                  const sel = staffSel !== 'auto' && (staffSel as StaffMember | null)?.id === member.id
                  return (
                    <button key={member.id} onClick={() => setStaff(member)}
                      style={{ textAlign: 'left', border: `1.5px solid ${sel ? ac : C.line}`, cursor: 'pointer', fontFamily: 'inherit', background: sel ? '#0A0A0A' : C.card, borderRadius: 18, padding: '18px 20px', transition: 'all .18s', display: 'flex', alignItems: 'center', gap: 16 }}>
                      <div style={{ width: 52, height: 52, borderRadius: '50%', background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 700, color: fc, flexShrink: 0, border: sel ? `2.5px solid ${ac}` : '2.5px solid transparent', transition: 'border-color .18s' }}>
                        {ini(member.full_name)}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ fontSize: 15, fontWeight: 700, color: sel ? '#FFFFFF' : C.text, marginBottom: 3 }}>{member.full_name}</p>
                        <p style={{ fontSize: 12, color: sel ? 'rgba(255,255,255,.45)' : C.sub }}>{member.speciality ?? 'Profesional'}</p>
                      </div>
                      {sel && (
                        <div style={{ width: 22, height: 22, borderRadius: '50%', background: ac, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M1.5 5l2.5 2.5L8.5 2" stroke={fgc} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* ═══ STEP 4: Fecha y hora ═══ */}
        {step === 4 && !result && (
          <div style={{ padding: '40px 0 0' }}>
            <div style={{ padding: '0 22px', marginBottom: 28 }}>
              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.16em', textTransform: 'uppercase', color: a(ac, .75), marginBottom: 10 }}>Fecha y hora</p>
              <h1 style={{ fontSize: 38, fontWeight: 800, color: C.text, letterSpacing: '-.04em', lineHeight: 1.02 }}>¿Cuándo<br />te vemos?</h1>
            </div>

            {/* Date strip */}
            <div style={{ display: 'flex', gap: 10, overflowX: 'auto', scrollbarWidth: 'none', padding: '4px 22px 16px', WebkitOverflowScrolling: 'touch' }}>
              {days.map(day => {
                const active = date ? isSameDay(day, date) : false
                const todayF = isToday(day)
                return (
                  <button key={day.toISOString()} onClick={() => { setDate(day); setPerTimes(Array(groupSize).fill(null)); setGroupOpt(null) }}
                    style={{ flexShrink: 0, width: 68, cursor: 'pointer', outline: `1.5px solid ${active ? ac : todayF ? a(ac, .3) : 'transparent'}`, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '14px 6px 12px', borderRadius: 20, fontFamily: 'inherit', background: active ? '#0A0A0A' : C.card, boxShadow: active ? `0 12px 32px ${a(ac, .25)}` : '0 1px 4px rgba(0,0,0,.06)', border: 'none', transition: 'all .2s' }}>
                    <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: active ? a(ac, .8) : todayF ? ac : C.dim, marginBottom: 6 }}>
                      {todayF ? 'Hoy' : format(day, 'EEE', { locale: es })}
                    </span>
                    <span style={{ fontSize: 28, fontWeight: 800, lineHeight: 1, color: active ? '#FFFFFF' : C.text, letterSpacing: '-.04em', marginBottom: 4 }}>
                      {format(day, 'd')}
                    </span>
                    <span style={{ fontSize: 9, textTransform: 'capitalize', fontWeight: 500, color: active ? 'rgba(255,255,255,.45)' : C.dim }}>
                      {format(day, 'MMM', { locale: es })}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Time/group slots */}
            <div style={{ padding: '0 22px' }}>
              {date ? (
                <>
                  {/* Individual slots */}
                  {bookingType === 'individual' && (() => {
                    const times = computeSlots(perSvcs[0]?.duration_minutes ?? 30, existingAppointments, date, services, staffSid, staffSchedules)
                    return times.length === 0 ? (
                      <div style={{ padding: '32px', textAlign: 'center', background: C.card, borderRadius: 18, boxShadow: '0 1px 3px rgba(0,0,0,.05)' }}>
                        <p style={{ fontSize: 15, fontWeight: 600, color: C.sub, marginBottom: 4 }}>Sin horarios disponibles</p>
                        <p style={{ fontSize: 13, color: C.dim }}>Prueba con otro día</p>
                      </div>
                    ) : (
                      <div>
                        <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: C.dim, marginBottom: 14 }}>Horarios disponibles</p>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10 }}>
                          {times.map(t => {
                            const active = perTimes[0] === t
                            return (
                              <button key={t} onClick={() => setPerTimes([t])}
                                style={{ height: 62, borderRadius: 16, border: `1.5px solid ${active ? ac : C.line}`, cursor: 'pointer', fontFamily: 'inherit', fontSize: 17, fontWeight: 700, letterSpacing: '-.02em', fontVariantNumeric: 'tabular-nums', background: active ? '#0A0A0A' : C.card, color: active ? ac : C.text, boxShadow: active ? `0 8px 24px ${a(ac, .22)}` : '0 1px 3px rgba(0,0,0,.05)', transition: 'all .18s' }}>
                                {t}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })()}

                  {/* Separate — per-person slots */}
                  {bookingType === 'separate' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      <p style={{ fontSize: 12, color: C.sub }}>Cada persona elige su horario.</p>
                      {persons.map((_, idx) => {
                        const slotsP = slotsForPerson(idx); const svc = perSvcs[idx]
                        return (
                          <div key={idx} style={{ background: C.card, borderRadius: 18, overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,.05)' }}>
                            <div style={{ background: '#0A0A0A', padding: '10px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <div style={{ width: 22, height: 22, borderRadius: 6, background: a(ac, .2), display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                  <span style={{ fontSize: 10, fontWeight: 800, color: ac }}>{idx+1}</span>
                                </div>
                                <span style={{ fontSize: 12, fontWeight: 600, color: '#FFFFFF' }}>{svc?.name ?? `Persona ${idx+1}`}</span>
                              </div>
                              {perTimes[idx] && <span style={{ fontSize: 13, fontWeight: 700, color: ac }}>{perTimes[idx]} hrs</span>}
                            </div>
                            <div style={{ padding: '12px' }}>
                              {slotsP.length === 0 ? <p style={{ fontSize: 12, color: C.dim, textAlign: 'center', padding: '10px 0' }}>Sin horarios disponibles.</p> : (
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
                                  {slotsP.map(t => {
                                    const active = perTimes[idx] === t
                                    return (
                                      <button key={t} onClick={() => setPerTimes(prev => prev.map((x,j) => j===idx?t:x))}
                                        style={{ height: 50, borderRadius: 12, border: `1.5px solid ${active ? ac : C.line}`, cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 700, fontVariantNumeric: 'tabular-nums', background: active ? '#0A0A0A' : '#F8F7F4', color: active ? ac : C.text, transition: 'all .15s' }}>
                                        {t}
                                      </button>
                                    )
                                  })}
                                </div>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {/* Group slots */}
                  {(bookingType === 'same_staff' || bookingType === 'auto_assign') && (
                    groupOptions.length === 0 ? (
                      <div style={{ padding: '32px', textAlign: 'center', background: C.card, borderRadius: 18, boxShadow: '0 1px 3px rgba(0,0,0,.05)' }}>
                        <p style={{ fontSize: 15, fontWeight: 600, color: C.sub, marginBottom: 4 }}>Sin opciones disponibles</p>
                        <p style={{ fontSize: 13, color: C.dim }}>Prueba con otro día para {groupSize} personas.</p>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: C.dim, marginBottom: 4 }}>Opciones disponibles</p>
                        {groupOptions.map(opt => {
                          const sel = groupOption?.key === opt.key
                          return (
                            <button key={opt.key} onClick={() => setGroupOpt(opt)}
                              style={{ textAlign: 'left', border: `1.5px solid ${sel ? ac : C.line}`, cursor: 'pointer', fontFamily: 'inherit', background: sel ? '#0A0A0A' : C.card, borderRadius: 18, padding: '18px 20px', transition: 'all .18s', boxShadow: sel ? `0 8px 28px ${a(ac, .2)}` : '0 1px 3px rgba(0,0,0,.05)' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10, fontWeight: 700, letterSpacing: '.08em', padding: '4px 10px', borderRadius: 999, background: opt.type === 'parallel' ? (sel ? a(ac,.2) : '#ECFDF5') : (sel ? 'rgba(255,255,255,.08)' : '#FEF3C7'), color: opt.type === 'parallel' ? (sel ? ac : '#059669') : (sel ? '#FCD34D' : '#D97706') }}>
                                  {opt.type === 'parallel' ? '✦ Simultáneo' : `⟳ Máx. ${opt.maxWaitMinutes} min`}
                                </span>
                                <span style={{ fontSize: 22, fontWeight: 800, color: sel ? ac : C.text, letterSpacing: '-.04em' }}>{opt.startTime}</span>
                              </div>
                              <p style={{ fontSize: 12, color: sel ? 'rgba(255,255,255,.4)' : C.sub }}>
                                {opt.assignments.map((a, i) => `P${i+1}: ${a.time}`).join(' · ')}
                              </p>
                            </button>
                          )
                        })}
                      </div>
                    )
                  )}
                </>
              ) : (
                <div style={{ padding: '32px', textAlign: 'center', background: C.card, borderRadius: 18, boxShadow: '0 1px 3px rgba(0,0,0,.05)' }}>
                  <p style={{ fontSize: 14, color: C.dim }}>Elige un día para ver los horarios.</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ═══ STEP 5: Datos ═══ */}
        {step === 5 && !result && (
          <div style={{ padding: '40px 22px 0' }}>
            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.16em', textTransform: 'uppercase', color: a(ac, .75), marginBottom: 10 }}>Datos</p>
            <h1 style={{ fontSize: 38, fontWeight: 800, color: C.text, letterSpacing: '-.04em', lineHeight: 1.02, marginBottom: 28 }}>
              {groupSize === 1 ? 'Tus datos' : 'Datos del grupo'}
            </h1>

            {groupSize === 1 ? (
              <div>
                {/* Resumen */}
                <div style={{ background: '#0A0A0A', borderRadius: 20, padding: '20px 22px', marginBottom: 28, position: 'relative', overflow: 'hidden' }}>
                  <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: ac }} />
                  <div style={{ position: 'absolute', top: -30, right: -30, width: 120, height: 120, borderRadius: '50%', background: `radial-gradient(circle, ${a(ac, .18)} 0%, transparent 70%)`, pointerEvents: 'none' }} />
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                    <div>
                      <p style={{ fontSize: 16, fontWeight: 700, color: '#FFFFFF', marginBottom: 4 }}>{perSvcs[0]?.name}</p>
                      <p style={{ fontSize: 12, color: 'rgba(255,255,255,.4)', textTransform: 'capitalize' }}>
                        {date ? format(date, "EEEE d 'de' MMMM", { locale: es }) : ''} · {perTimes[0]} hrs
                        {staffSel && staffSel !== 'auto' ? ` · ${(staffSel as StaffMember).full_name}` : ''}
                      </p>
                    </div>
                    <p style={{ fontSize: 22, fontWeight: 800, color: ac, flexShrink: 0 }}>${Number(perSvcs[0]?.price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}</p>
                  </div>
                </div>

                {/* Campos */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.dim, marginBottom: 8 }}>Teléfono</label>
                    <div style={{ position: 'relative' }}>
                      <input type="tel" placeholder="555-0000" value={phone} onChange={e => { setPhone(e.target.value); setPrefilled(false) }} onBlur={handlePhoneBlur} autoComplete="tel" style={inputSt} />
                      {lookingUp && <div style={{ position: 'absolute', right: 16, top: '50%', transform: 'translateY(-50%)' }}><Loader2 style={{ width: 16, height: 16, color: C.dim, animation: 'bk-spin 1s linear infinite' }} /></div>}
                    </div>
                    {prefilled && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, padding: '10px 14px', borderRadius: 12, background: a(ac, .08), border: `1px solid ${a(ac, .2)}` }}>
                        <CheckCircle2 style={{ width: 13, height: 13, color: ac, flexShrink: 0 }} />
                        <p style={{ fontSize: 12, color: ac, fontWeight: 500 }}>Datos precargados desde tu registro anterior.</p>
                      </div>
                    )}
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.dim, marginBottom: 8 }}>Nombre completo <span style={{ color: '#EF4444' }}>*</span></label>
                    <input type="text" placeholder="Tu nombre completo" value={name} onChange={e => setName(e.target.value)} autoComplete="name" style={inputSt} />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.dim, marginBottom: 8 }}>Correo <span style={{ color: C.dim, fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>· opcional</span></label>
                    <input type="email" placeholder="tu@correo.com" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" style={inputSt} />
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7, marginTop: 8, padding: '10px 12px', borderRadius: 10, background: a(ac, .06) }}>
                      <Mail style={{ width: 12, height: 12, color: ac, flexShrink: 0, marginTop: 1 }} />
                      <p style={{ fontSize: 12, color: C.sub, lineHeight: 1.5 }}>Agrega tu correo para recibir recordatorio automático.</p>
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.dim, marginBottom: 8 }}>Notas <span style={{ color: C.dim, fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>· opcional</span></label>
                    <textarea placeholder="Preferencias, alergias..." value={notes} onChange={e => setNotes(e.target.value)} rows={3} style={{ ...inputSt, height: 'auto', padding: '14px 18px', resize: 'none', lineHeight: 1.6 }} />
                  </div>

                  {error && <ErrBox msg={error} />}
                  <p style={{ textAlign: 'center', fontSize: 12, color: C.dim, lineHeight: 1.6, paddingTop: 4 }}>Sin registro · Sin contraseña · Reserva directa</p>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* Resumen del tipo */}
                <div style={{ padding: '12px 16px', borderRadius: 14, background: a(ac, .07), border: `1px solid ${a(ac, .14)}` }}>
                  <p style={{ fontSize: 12, color: ac, fontWeight: 600 }}>
                    {bookingType === 'separate' ? `Citas separadas · ${date ? format(date, "d 'de' MMMM", { locale: es }) : ''}` :
                     bookingType === 'same_staff' ? `Mismo profesional · ${groupOption?.type === 'parallel' ? 'Simultáneo' : `Espera máx. ${groupOption?.maxWaitMinutes} min`}` :
                     `Sistema asigna · ${groupOption?.type === 'parallel' ? 'Todos al mismo tiempo' : `Espera máx. ${groupOption?.maxWaitMinutes} min`}`}
                  </p>
                </div>

                {persons.map((p, i) => {
                  const assignedTime = bookingType === 'separate' ? perTimes[i] : groupOption?.assignments[i]?.time
                  return (
                    <div key={i} style={{ background: C.card, borderRadius: 20, overflow: 'hidden', boxShadow: '0 1px 4px rgba(0,0,0,.06)' }}>
                      <div style={{ background: '#0A0A0A', padding: '12px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{ width: 26, height: 26, borderRadius: 8, background: a(ac, .2), border: `1px solid ${a(ac, .35)}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <span style={{ fontSize: 12, fontWeight: 800, color: ac }}>{i + 1}</span>
                          </div>
                          <span style={{ fontSize: 13, fontWeight: 600, color: '#FFFFFF' }}>Persona {i + 1}</span>
                        </div>
                        {assignedTime && <span style={{ fontSize: 13, color: a(ac, .9), fontWeight: 600 }}>{assignedTime} hrs</span>}
                      </div>
                      <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <div>
                          <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.dim, marginBottom: 8 }}>Teléfono</label>
                          <input type="tel" placeholder="555-0000" value={p.phone} onChange={e => setPersons(prev => prev.map((x,j) => j===i ? {...x, phone: e.target.value} : x))} style={{ ...inputSt, background: '#F8F7F4' }} />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.dim, marginBottom: 8 }}>Nombre <span style={{ color: '#EF4444' }}>*</span></label>
                          <input type="text" placeholder="Nombre completo" value={p.name} onChange={e => setPersons(prev => prev.map((x,j) => j===i ? {...x, name: e.target.value} : x))} style={{ ...inputSt, background: '#F8F7F4' }} />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: C.dim, marginBottom: 8 }}>Correo <span style={{ color: C.dim, fontWeight: 400 }}>· opcional</span></label>
                          <input type="email" placeholder="correo@ejemplo.com" value={p.email} onChange={e => setPersons(prev => prev.map((x,j) => j===i ? {...x, email: e.target.value} : x))} style={{ ...inputSt, background: '#F8F7F4' }} />
                        </div>
                      </div>
                    </div>
                  )
                })}
                {error && <ErrBox msg={error} />}
              </div>
            )}
          </div>
        )}

        {/* ═══ CONFIRMACIÓN ═══ */}
        {result && date && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '72px 28px 48px', minHeight: 'calc(100dvh - 80px)' }}>
            {/* Icon */}
            <div style={{ position: 'relative', marginBottom: 32 }}>
              <div style={{ width: 80, height: 80, borderRadius: '50%', background: result.status === 'confirmada' ? '#ECFDF5' : '#FEF3C7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <CheckCircle2 style={{ width: 38, height: 38, color: result.status === 'confirmada' ? '#10B981' : '#F59E0B' }} />
              </div>
              <div style={{ position: 'absolute', inset: -8, borderRadius: '50%', border: `1px solid ${result.status === 'confirmada' ? 'rgba(16,185,129,.15)' : 'rgba(245,158,11,.15)'}`, pointerEvents: 'none' }} />
            </div>

            <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.16em', textTransform: 'uppercase', color: C.dim, marginBottom: 12 }}>
              {result.status === 'confirmada' ? 'Confirmado' : 'Solicitud enviada'}
            </p>
            <h1 style={{ fontSize: 40, fontWeight: 800, color: C.text, letterSpacing: '-.04em', lineHeight: 1.02, textAlign: 'center', marginBottom: 16 }}>
              {result.status === 'confirmada' ? 'Te esperamos.' : 'Recibimos tu solicitud.'}
            </h1>
            <p style={{ fontSize: 14, color: C.sub, textAlign: 'center', lineHeight: 1.7, maxWidth: 300, marginBottom: 40 }}>
              {result.status === 'confirmada'
                ? groupSize > 1 ? `${groupSize} citas el ${format(date, "d 'de' MMMM", { locale: es })} en ${tenant.name}.` : `${format(date, "d 'de' MMMM", { locale: es })} a las ${perTimes[0]} en ${tenant.name}.`
                : `${tenant.name} revisará tu solicitud y te confirmará pronto.`}
            </p>

            <div style={{ width: '100%', background: '#0A0A0A', borderRadius: 20, overflow: 'hidden', marginBottom: 36 }}>
              <div style={{ height: 3, background: ac }} />
              <div style={{ padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <p style={{ fontSize: 16, fontWeight: 700, color: '#FFFFFF', marginBottom: 3 }}>{perSvcs[0]?.name ?? 'Reserva grupal'}</p>
                    <p style={{ fontSize: 12, color: 'rgba(255,255,255,.4)' }}>{groupSize > 1 ? `${groupSize} personas` : `${perSvcs[0]?.duration_minutes} min`}</p>
                  </div>
                  {perSvcs[0]?.price && <p style={{ fontSize: 22, fontWeight: 800, color: ac }}>${Number(perSvcs[0].price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}</p>}
                </div>
                <div style={{ height: 1, background: 'rgba(255,255,255,.06)' }} />
                <p style={{ fontSize: 13, color: 'rgba(255,255,255,.5)', textTransform: 'capitalize' }}>
                  {format(date, "EEEE d 'de' MMMM", { locale: es })}
                  {groupSize === 1 && perTimes[0] ? ` · ${perTimes[0]} hrs` : ''}
                  {groupOption ? ` · Desde ${groupOption.startTime}` : ''}
                </p>
              </div>
            </div>

            <button onClick={() => { setStep(1); setGS(1); setBT('individual'); setPerSvcs([null]); setPerTimes([null]); setPersons([{name:'',phone:'',email:''}]); setStaff(null); setDate(null); setGroupOpt(null); setName(''); setPhone(''); setEmail(''); setNotes(''); setResult(null); setPrefilled(false) }}
              style={{ fontSize: 14, fontWeight: 600, color: ac, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline', textDecorationColor: a(ac, .3), textUnderlineOffset: 4 }}>
              Hacer otra reserva
            </button>
          </div>
        )}
      </div>

      {/* ── STICKY CTA ── */}
      {!result && (
        <div style={{ flexShrink: 0, background: 'rgba(248,247,244,.97)', backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)', borderTop: '1px solid rgba(0,0,0,.06)', padding: `14px 22px max(24px,env(safe-area-inset-bottom))`, zIndex: 20 }}>
          <button onClick={handleNext} disabled={!canGo || isPending}
            style={{ width: '100%', height: 62, borderRadius: 20, border: 'none', cursor: canGo && !isPending ? 'pointer' : 'default', fontFamily: 'inherit', fontSize: 17, fontWeight: 700, letterSpacing: '-.02em', background: canGo ? '#0A0A0A' : '#EBEBEB', color: canGo ? ac : '#B0B0B0', boxShadow: canGo ? `0 14px 40px ${a(ac, .28)}, inset 0 1px 0 ${a(ac, .12)}` : 'none', transition: 'all .25s cubic-bezier(.4,0,.2,1)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            {isPending
              ? <><Loader2 style={{ width: 18, height: 18, animation: 'bk-spin 1s linear infinite' }} /> Reservando...</>
              : step === 5 ? 'Confirmar reserva' : 'Continuar'
            }
          </button>
        </div>
      )}

      <style>{`
        input.bk-f:focus, textarea.bk-f:focus { box-shadow: 0 0 0 2px ${ac} !important; outline: none; }
        @keyframes bk-spin { to { transform: rotate(360deg); } }
        * { -webkit-tap-highlight-color: transparent; box-sizing: border-box; }
        ::-webkit-scrollbar { display: none; }
      `}</style>
    </div>
  )
}

/* ── Sub-components ─────────────────────────────────────────── */
function ErrBox({ msg }: { msg: string }) {
  return (
    <div style={{ display: 'flex', gap: 10, padding: '14px 16px', borderRadius: 14, background: '#FEF2F2', border: '1px solid #FECACA', alignItems: 'flex-start' }}>
      <AlertCircle style={{ width: 15, height: 15, color: '#EF4444', flexShrink: 0, marginTop: 1 }} />
      <p style={{ fontSize: 13, color: '#DC2626', lineHeight: 1.4 }}>{msg}</p>
    </div>
  )
}

const inputSt: React.CSSProperties = {
  display: 'block', width: '100%', height: 56,
  padding: '0 18px', background: '#FFFFFF',
  border: '1.5px solid #EFEFEF', borderRadius: 16,
  fontSize: 16, color: '#0A0A0A', fontFamily: 'inherit',
  outline: 'none', transition: 'border-color .15s, box-shadow .15s',
  WebkitAppearance: 'none',
}
