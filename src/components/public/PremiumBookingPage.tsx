'use client'

import { useState, useTransition, useRef, useEffect } from 'react'
import { addDays, format, isSameDay, parseISO, isToday, startOfDay } from 'date-fns'
import { es } from 'date-fns/locale'
import { createPublicAppointment, lookupCustomerByPhone, createGroupBooking } from '@/lib/actions/bookings'
import { ChevronLeft, Loader2, CheckCircle2, AlertCircle, Shuffle, Mail, Users, Lock, ArrowLeft, Clock } from 'lucide-react'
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
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [198, 161, 91]
}
function a(hex: string, alpha: number) { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${alpha})` }
function fg(hex: string) {
  const [r, g, b] = rgb(hex).map(c => { const n = c / 255; return n <= .04 ? n / 12.92 : Math.pow((n + .055) / 1.055, 2.4) })
  return .2126 * r + .7152 * g + .0722 * b > .35 ? '#0a0a0a' : '#ffffff'
}

const PAL: [string, string][] = [
  ['#2a2a2a', '#C6A15B'], ['#1a1f2e', '#7C9CDB'], ['#1a2a1e', '#6BBF8A'],
  ['#2a1a1a', '#E8846A'], ['#221a2a', '#B87FD4'], ['#1a1a1a', '#AAAAAA'],
]
function pal(id: string): [string, string] { let h = 0; for (const c of id) h = c.charCodeAt(0) + ((h << 5) - h); return PAL[Math.abs(h) % PAL.length] }
function ini(name: string) { return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() }

function toMin(t: string): number { const [h, m] = t.split(':').map(Number); return h * 60 + m }
function padTime(t: number) { return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` }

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

const STEPS = ['Personas', 'Servicios', 'Profesional', 'Fecha y hora', 'Tus datos']
const BT_LABEL: Record<BookingType, string> = {
  individual: '', separate: 'Citas separadas',
  same_staff: 'Juntos · mismo profesional', auto_assign: 'Juntos · sistema asigna',
}

const inp: React.CSSProperties = {
  width: '100%', height: 48, padding: '0 16px',
  background: '#F8F7F5', border: '1px solid #E8E4DC',
  borderRadius: 10, fontSize: 14, color: '#111',
  fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box',
  transition: 'border-color .15s',
}

/* ================================================================
   MAIN
   ================================================================ */
export function PremiumBookingPage({ tenant, services, existingAppointments, staff, staffServices, staffSchedules = [] }: Props) {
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
  const rightRef = useRef<HTMLDivElement>(null)

  const ac   = tenant.brand_color || '#C6A15B'
  const fgc  = fg(ac)
  const days = Array.from({ length: 28 }, (_, i) => addDays(startOfDay(new Date()), i))
  const staffSid = staffSel === 'auto' ? 'auto' : (staffSel as StaffMember | null)?.id ?? null

  const eligibleAll = (() => {
    const ids = [...new Set(perSvcs.filter(Boolean).map(s => s!.id))]
    if (!ids.length) return staff
    return staff.filter(m => ids.every(id => staffServices.some(ss => ss.staff_id === m.id && ss.service_id === id)))
  })()

  const eligibleForSvc = (svcId: string) =>
    staff.filter(m => staffServices.some(ss => ss.staff_id === m.id && ss.service_id === svcId))

  const eligibleStaff = bookingType === 'same_staff' ? eligibleAll
    : perSvcs[0] ? eligibleForSvc(perSvcs[0].id) : staff

  const groupStaffIds = (() => {
    if (bookingType === 'same_staff' && staffSel && staffSel !== 'auto')
      return [(staffSel as StaffMember).id]
    if (bookingType === 'auto_assign') {
      const firstId = perSvcs[0]?.id
      return firstId ? eligibleForSvc(firstId).map(s => s.id) : []
    }
    return []
  })()

  const maxDur = Math.max(...perSvcs.filter(Boolean).map(s => s!.duration_minutes), 30)
  const groupOptions = (bookingType === 'same_staff' || bookingType === 'auto_assign') && date && groupStaffIds.length > 0
    ? findGroupSlots(groupSize, maxDur, existingAppointments, date, services, groupStaffIds, staffSchedules)
    : []

  function slotsForPerson(idx: number): string[] {
    const svc = perSvcs[idx]
    if (!svc || !date) return []
    const base = computeSlots(svc.duration_minutes, existingAppointments, date, services, staffSid, staffSchedules)
    if (bookingType === 'separate' && staffSid && staffSid !== 'auto') {
      const dur = svc.duration_minutes
      const pickedMins = perTimes
        .map((t, j) => j !== idx && t ? { s: toMin(t), e: toMin(t) + (perSvcs[j]?.duration_minutes ?? dur) } : null)
        .filter(Boolean) as { s: number; e: number }[]
      return base.filter(t => { const m = toMin(t); return !pickedMins.some(p => m < p.e && m + dur > p.s) })
    }
    return base
  }

  useEffect(() => {
    const fill = <T,>(arr: T[], def: T): T[] =>
      arr.length >= groupSize ? arr.slice(0, groupSize) : [...arr, ...Array(groupSize - arr.length).fill(def)]
    setPerSvcs(prev => fill(prev, null))
    setPerTimes(prev => fill(prev, null))
    setPersons(prev => fill(prev, { name: '', phone: '', email: '' }))
    if (groupSize === 1) setBT('individual')
  }, [groupSize])

  useEffect(() => {
    setStaff(bookingType === 'auto_assign' ? 'auto' : null)
    setDate(null)
    setPerTimes(Array(groupSize).fill(null))
    setGroupOpt(null)
  }, [bookingType])

  useEffect(() => { rightRef.current?.scrollTo({ top: 0, behavior: 'smooth' }) }, [step])

  const canNext =
    step === 1 ? true :
    step === 2 ? perSvcs.every(s => s !== null) :
    step === 3 ? (bookingType === 'auto_assign' || !!staffSel) :
    step === 4 ? (
      bookingType === 'individual' ? !!(date && perTimes[0]) :
      bookingType === 'separate'   ? !!(date && perTimes.every(t => t !== null)) :
      !!(date && groupOption)
    ) :
    step === 5 ? (
      groupSize === 1
        ? (name.trim().length > 1 || phone.replace(/\D/g, '').length >= 7)
        : persons.every(p => p.name.trim().length > 1 || p.phone.replace(/\D/g, '').length >= 7)
    ) : false

  async function handlePhoneBlur() {
    if (phone.replace(/\D/g, '').length < 7) return
    setLookingUp(true)
    try {
      const found = await lookupCustomerByPhone(tenant.id, phone)
      if (found) { setName(found.full_name); setEmail(found.email ?? ''); setPrefilled(true) }
    } finally { setLookingUp(false) }
  }

  async function submit() {
    setError(null)
    if (bookingType === 'individual') {
      const svc = perSvcs[0]
      if (!svc || !date || !perTimes[0]) return
      const fd = new FormData()
      fd.set('tenant_id', tenant.id); fd.set('service_id', svc.id)
      fd.set('staff_id', staffSid ?? 'auto')
      const [h, m] = perTimes[0].split(':').map(Number)
      fd.set('scheduled_at', new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), h, m)).toISOString())
      fd.set('name', name); fd.set('phone', phone); fd.set('email', email); fd.set('notes', notes)
      start(async () => {
        const res = await createPublicAppointment(fd)
        if (res.error) setError(res.error)
        else setResult({ status: res.status! })
      })
      return
    }
    if (!date) return
    const fd = new FormData()
    fd.set('tenant_id', tenant.id)
    fd.set('group_id', crypto.randomUUID())
    const payloads = persons.map((p, i) => {
      const svc = perSvcs[i]
      let scheduledAt: string, staffId: string
      if (bookingType === 'separate') {
        const t = perTimes[i]!
        const [h, m] = t.split(':').map(Number)
        scheduledAt = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), h, m)).toISOString()
        staffId = staffSid ?? 'auto'
      } else {
        const asgn = groupOption!.assignments[i]
        const [h, m] = asgn.time.split(':').map(Number)
        scheduledAt = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), h, m)).toISOString()
        staffId = asgn.staffId
      }
      return { name: p.name, phone: p.phone, email: p.email, serviceId: svc?.id ?? '', staffId, scheduledAt }
    })
    fd.set('persons', JSON.stringify(payloads))
    start(async () => {
      const res = await createGroupBooking(fd)
      if (res.error) setError(res.error)
      else setResult({ status: res.status! })
    })
  }

  function BackBtn() {
    return (
      <button onClick={() => setStep(s => (s - 1) as 1 | 2 | 3 | 4 | 5)}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#9CA3AF', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', marginBottom: 24, padding: 0 }}>
        <ChevronLeft style={{ width: 14, height: 14 }} /> Volver
      </button>
    )
  }

  return (
    <div style={{ display: 'flex', height: '100dvh', overflow: 'hidden', fontFamily: '"Inter", -apple-system, system-ui, sans-serif', WebkitFontSmoothing: 'antialiased' }}>

      {/* ══ PANEL IZQUIERDO (desktop only) ══ */}
      <div style={{ display: 'none' }} className="premium-side">
        <div style={{ width: 300, flexShrink: 0, background: '#0D0D0D', display: 'flex', flexDirection: 'column', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: -80, right: -80, width: 280, height: 280, borderRadius: '50%', background: `radial-gradient(circle, ${a(ac, .18)} 0%, transparent 70%)`, pointerEvents: 'none' }} />
          <div style={{ position: 'absolute', bottom: -60, left: -60, width: 200, height: 200, borderRadius: '50%', background: `radial-gradient(circle, ${a(ac, .08)} 0%, transparent 70%)`, pointerEvents: 'none' }} />

          <div style={{ padding: '36px 28px', flex: 1, display: 'flex', flexDirection: 'column', position: 'relative' }}>
            {tenant.slug && (
              <a href={`/${tenant.slug}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'rgba(255,255,255,.4)', textDecoration: 'none', fontWeight: 500, marginBottom: 40, alignSelf: 'flex-start' }}>
                <ArrowLeft style={{ width: 13, height: 13 }} /> Volver
              </a>
            )}

            <div style={{ marginBottom: 40 }}>
              <div style={{ width: 10, height: 10, borderRadius: '50%', background: ac, boxShadow: `0 0 12px ${a(ac, .6)}`, marginBottom: 16 }} />
              <h1 style={{ fontSize: 22, fontWeight: 700, fontFamily: '"Cormorant Garamond", Georgia, serif', color: '#FFFFFF', lineHeight: 1.2, marginBottom: 6 }}>{tenant.name}</h1>
              <p style={{ fontSize: 12, color: 'rgba(255,255,255,.35)', textTransform: 'uppercase', letterSpacing: '.1em' }}>{tenant.business_type}</p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 0, marginBottom: 40 }}>
              {STEPS.map((label, i) => {
                const n = i + 1
                const done = n < step || !!result
                const active = n === step && !result
                return (
                  <div key={n} style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <div style={{ width: 28, height: 28, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: done ? ac : 'transparent', border: done ? 'none' : active ? `1.5px solid ${ac}` : '1.5px solid rgba(255,255,255,.15)', transition: 'all .3s' }}>
                        {done ? (
                          <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M2 6l2.8 2.8L10 3" stroke={fg(ac)} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                        ) : (
                          <span style={{ fontSize: 11, fontWeight: 700, color: active ? ac : 'rgba(255,255,255,.25)' }}>{n}</span>
                        )}
                      </div>
                      {n < 5 && <div style={{ width: 1, height: 28, background: done ? a(ac, .4) : 'rgba(255,255,255,.08)', transition: 'background .3s' }} />}
                    </div>
                    <div style={{ paddingTop: 4, paddingBottom: n < 5 ? 28 : 0 }}>
                      <p style={{ fontSize: 13, fontWeight: active ? 600 : 400, color: active ? '#FFFFFF' : done ? a(ac, .8) : 'rgba(255,255,255,.3)', transition: 'all .3s' }}>{label}</p>
                    </div>
                  </div>
                )
              })}
            </div>

            {!result && (perSvcs[0] || date) && (
              <div style={{ borderTop: '1px solid rgba(255,255,255,.08)', paddingTop: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
                {perSvcs[0] && (
                  <div>
                    <p style={{ fontSize: 10, letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,.3)', marginBottom: 5 }}>Servicio</p>
                    <p style={{ fontSize: 14, color: '#FFFFFF', fontWeight: 500 }}>{perSvcs[0].name}</p>
                    <p style={{ fontSize: 13, color: ac, fontWeight: 700, marginTop: 2 }}>
                      ${Number(perSvcs[0].price).toLocaleString('es-MX')}
                      <span style={{ fontSize: 11, color: 'rgba(255,255,255,.3)', fontWeight: 400 }}> · {perSvcs[0].duration_minutes} min</span>
                    </p>
                  </div>
                )}
                {groupSize > 1 && bookingType !== 'individual' && (
                  <div>
                    <p style={{ fontSize: 10, letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,.3)', marginBottom: 5 }}>Tipo</p>
                    <p style={{ fontSize: 13, color: '#FFFFFF', fontWeight: 500 }}>{groupSize} personas · {BT_LABEL[bookingType]}</p>
                  </div>
                )}
                {staffSel && staffSel !== 'auto' && (
                  <div>
                    <p style={{ fontSize: 10, letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,.3)', marginBottom: 5 }}>Profesional</p>
                    <p style={{ fontSize: 14, color: '#FFFFFF', fontWeight: 500 }}>{(staffSel as StaffMember).full_name}</p>
                  </div>
                )}
                {date && (
                  <div>
                    <p style={{ fontSize: 10, letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,.3)', marginBottom: 5 }}>Fecha</p>
                    <p style={{ fontSize: 14, color: '#FFFFFF', fontWeight: 500, textTransform: 'capitalize' }}>{format(date, "d 'de' MMMM", { locale: es })}</p>
                    {perTimes[0] && <p style={{ fontSize: 13, color: a(ac, .8) }}>{perTimes[0]} hrs</p>}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ══ PANEL DERECHO ══ */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: '#FAFAF8', minWidth: 0 }}>

        {/* Mobile header */}
        <div className="premium-mobile-header" style={{ background: '#0D0D0D', padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: -30, right: -30, width: 120, height: 120, borderRadius: '50%', background: `radial-gradient(circle, ${a(ac, .2)} 0%, transparent 70%)`, pointerEvents: 'none' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {tenant.slug && (
              <a href={`/${tenant.slug}`} style={{ width: 32, height: 32, borderRadius: 9, background: 'rgba(255,255,255,.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,.6)', textDecoration: 'none' }}>
                <ChevronLeft style={{ width: 16, height: 16 }} />
              </a>
            )}
            <div style={{ width: 7, height: 7, borderRadius: '50%', background: ac, boxShadow: `0 0 8px ${a(ac, .7)}` }} />
            <span style={{ fontSize: 14, fontWeight: 700, color: '#FFFFFF' }}>{tenant.name}</span>
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            {[1, 2, 3, 4, 5].map(n => (
              <div key={n} style={{ width: n === step ? 16 : 4, height: 4, borderRadius: 999, background: n === step ? ac : n < step ? a(ac, .5) : 'rgba(255,255,255,.15)', transition: 'all .3s' }} />
            ))}
          </div>
        </div>

        {/* Scrollable content */}
        <div ref={rightRef} style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', WebkitOverflowScrolling: 'touch' }}>

          {/* ─── STEP 1: Personas y tipo ─── */}
          {step === 1 && !result && (
            <div style={{ maxWidth: 600, margin: '0 auto', padding: '48px 24px 120px' }}>
              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: a(ac, .8), marginBottom: 10 }}>Paso 1 de 5</p>
              <h2 style={{ fontSize: 'clamp(26px, 4vw, 36px)', fontWeight: 700, fontFamily: '"Cormorant Garamond", Georgia, serif', color: '#0D0D0D', marginBottom: 8, lineHeight: 1.15 }}>¿Para cuántas personas?</h2>
              <p style={{ fontSize: 14, color: '#9CA3AF', marginBottom: 28 }}>Selecciona la cantidad y el tipo de reserva.</p>

              {/* Count */}
              <div style={{ marginBottom: 32 }}>
                <p style={{ fontSize: 12, fontWeight: 600, color: '#6B7280', marginBottom: 12 }}>Número de personas</p>
                <div style={{ display: 'flex', gap: 10 }}>
                  {[1, 2, 3, 4].map(n => (
                    <button key={n} onClick={() => { setGS(n); if (n === 1) setBT('individual') }}
                      style={{ width: 60, height: 60, borderRadius: 14, border: `1.5px solid ${groupSize === n ? ac : '#EDEBE6'}`, cursor: 'pointer', fontFamily: 'inherit', fontSize: 20, fontWeight: 800, background: groupSize === n ? '#0D0D0D' : '#FFFFFF', color: groupSize === n ? '#FFFFFF' : '#0D0D0D', boxShadow: groupSize === n ? `0 4px 16px rgba(0,0,0,.15)` : '0 1px 3px rgba(0,0,0,.06)', transition: 'all .18s' }}>
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              {/* Booking type */}
              {groupSize > 1 && (
                <div>
                  <p style={{ fontSize: 12, fontWeight: 600, color: '#6B7280', marginBottom: 12 }}>¿Cómo son las citas?</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {([
                      { type: 'separate' as BookingType, label: 'Citas separadas', desc: 'Cada persona elige su horario de forma independiente.' },
                      { type: 'same_staff' as BookingType, label: 'Juntos · mismo profesional', desc: 'Todo el grupo quiere ser atendido por el mismo profesional, en turnos consecutivos.' },
                      { type: 'auto_assign' as BookingType, label: 'Juntos · cualquier profesional', desc: 'El sistema asigna profesionales para atender al grupo en paralelo o con mínima espera.' },
                    ] as const).map(opt => {
                      const sel = bookingType === opt.type
                      return (
                        <button key={opt.type} onClick={() => setBT(opt.type)}
                          style={{ textAlign: 'left', background: sel ? a(ac, .05) : '#FFFFFF', border: `1px solid ${sel ? ac : '#EDEBE6'}`, borderRadius: 14, padding: '16px 20px', cursor: 'pointer', fontFamily: 'inherit', transition: 'all .18s', boxShadow: sel ? `0 0 0 1px ${a(ac, .3)}` : '0 1px 3px rgba(0,0,0,.04)' }}>
                          <p style={{ fontSize: 16, fontWeight: 600, color: sel ? ac : '#0D0D0D', marginBottom: 4, fontFamily: '"Cormorant Garamond", Georgia, serif' }}>{opt.label}</p>
                          <p style={{ fontSize: 12, color: '#9CA3AF', lineHeight: 1.5 }}>{opt.desc}</p>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ─── STEP 2: Servicios ─── */}
          {step === 2 && !result && (
            <div style={{ maxWidth: 600, margin: '0 auto', padding: '48px 24px 120px' }}>
              <BackBtn />
              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: a(ac, .8), marginBottom: 10 }}>Paso 2 de 5</p>
              <h2 style={{ fontSize: 'clamp(26px, 4vw, 36px)', fontWeight: 700, fontFamily: '"Cormorant Garamond", Georgia, serif', color: '#0D0D0D', marginBottom: 8, lineHeight: 1.15 }}>
                {groupSize === 1 ? '¿Qué servicio deseas?' : 'Servicio por persona'}
              </h2>
              <p style={{ fontSize: 14, color: '#9CA3AF', marginBottom: 28 }}>
                {groupSize === 1 ? 'Selecciona el servicio para tu cita.' : 'Elige el servicio para cada persona.'}
              </p>

              {groupSize === 1 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {services.map(svc => {
                    const sel = perSvcs[0]?.id === svc.id
                    return (
                      <button key={svc.id} onClick={() => setPerSvcs([svc])}
                        style={{ textAlign: 'left', background: sel ? a(ac, .05) : '#FFFFFF', border: `1px solid ${sel ? ac : '#EDEBE6'}`, borderRadius: 16, padding: '20px 22px', cursor: 'pointer', fontFamily: 'inherit', transition: 'all .2s', boxShadow: sel ? `0 0 0 1px ${a(ac, .3)}` : '0 1px 3px rgba(0,0,0,.04)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
                          <div style={{ flex: 1 }}>
                            <p style={{ fontSize: 18, fontWeight: 600, fontFamily: '"Cormorant Garamond", Georgia, serif', color: '#0D0D0D', marginBottom: 4, lineHeight: 1.2 }}>{svc.name}</p>
                            {svc.description && <p style={{ fontSize: 13, color: '#9CA3AF', lineHeight: 1.5, marginBottom: 8 }}>{svc.description}</p>}
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                              <Clock style={{ width: 12, height: 12, color: '#C4C4C4' }} />
                              <span style={{ fontSize: 12, color: '#9CA3AF' }}>{svc.duration_minutes} minutos</span>
                            </div>
                          </div>
                          <p style={{ fontSize: 20, fontWeight: 700, color: ac, fontFamily: '"Cormorant Garamond", Georgia, serif', flexShrink: 0 }}>${Number(svc.price).toLocaleString('es-MX')}</p>
                        </div>
                      </button>
                    )
                  })}
                  {services.length === 0 && <div style={{ textAlign: 'center', padding: '60px 0', color: '#9CA3AF' }}>Sin servicios disponibles.</div>}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {persons.map((_, idx) => (
                    <div key={idx} style={{ background: '#FFFFFF', border: '1px solid #EDEBE6', borderRadius: 16, overflow: 'hidden' }}>
                      <div style={{ background: '#0D0D0D', padding: '12px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{ width: 24, height: 24, borderRadius: '50%', background: a(ac, .2), border: `1px solid ${a(ac, .4)}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <span style={{ fontSize: 11, fontWeight: 800, color: ac }}>{idx + 1}</span>
                          </div>
                          <span style={{ fontSize: 13, fontWeight: 600, color: '#FFFFFF', fontFamily: '"Cormorant Garamond", Georgia, serif' }}>Persona {idx + 1}</span>
                        </div>
                        {perSvcs[idx] && <span style={{ fontSize: 12, color: a(ac, .9) }}>{perSvcs[idx]!.name}</span>}
                      </div>
                      <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {services.map(svc => {
                          const sel = perSvcs[idx]?.id === svc.id
                          return (
                            <button key={svc.id} onClick={() => setPerSvcs(prev => prev.map((x, j) => j === idx ? svc : x))}
                              style={{ textAlign: 'left', background: sel ? a(ac, .06) : '#F8F7F5', border: `1px solid ${sel ? ac : 'transparent'}`, borderRadius: 10, padding: '12px 16px', cursor: 'pointer', fontFamily: 'inherit', transition: 'all .15s', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                              <div>
                                <p style={{ fontSize: 14, fontWeight: 600, color: sel ? ac : '#0D0D0D', fontFamily: '"Cormorant Garamond", Georgia, serif' }}>{svc.name}</p>
                                <p style={{ fontSize: 12, color: '#9CA3AF' }}>{svc.duration_minutes} min</p>
                              </div>
                              <p style={{ fontSize: 14, fontWeight: 700, color: ac, flexShrink: 0 }}>${Number(svc.price).toLocaleString('es-MX')}</p>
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

          {/* ─── STEP 3: Profesional ─── */}
          {step === 3 && !result && (
            <div style={{ maxWidth: 600, margin: '0 auto', padding: '48px 24px 120px' }}>
              <BackBtn />
              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: a(ac, .8), marginBottom: 10 }}>Paso 3 de 5</p>
              <h2 style={{ fontSize: 'clamp(26px, 4vw, 36px)', fontWeight: 700, fontFamily: '"Cormorant Garamond", Georgia, serif', color: '#0D0D0D', marginBottom: 8, lineHeight: 1.15 }}>Elige tu profesional</h2>
              <p style={{ fontSize: 14, color: '#9CA3AF', marginBottom: 32 }}>
                {bookingType === 'auto_assign' ? 'El sistema asignará el mejor disponible.' : bookingType === 'same_staff' ? 'Todos serán atendidos por este profesional.' : '¿Con quién prefieres tu cita?'}
              </p>

              {bookingType === 'auto_assign' ? (
                <div style={{ background: '#FFFFFF', border: '1px solid #EDEBE6', borderRadius: 16, padding: '24px', display: 'flex', alignItems: 'flex-start', gap: 16 }}>
                  <div style={{ width: 52, height: 52, borderRadius: '50%', background: a(ac, .1), display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Users style={{ width: 22, height: 22, color: ac }} />
                  </div>
                  <div>
                    <p style={{ fontSize: 16, fontWeight: 600, color: '#0D0D0D', marginBottom: 8, fontFamily: '"Cormorant Garamond", Georgia, serif' }}>Asignación automática para {groupSize} personas</p>
                    <p style={{ fontSize: 13, color: '#6B7280', lineHeight: 1.7 }}>El sistema buscará horarios donde el grupo pueda ser atendido al mismo tiempo o con la menor espera. Se asignará el mejor profesional para cada integrante.</p>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {eligibleStaff.length < staff.length && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderRadius: 10, background: a(ac, .06), border: `1px solid ${a(ac, .15)}` }}>
                      <Lock style={{ width: 13, height: 13, color: ac, flexShrink: 0 }} />
                      <p style={{ fontSize: 12, color: '#6B7280' }}>Solo se muestran los profesionales que pueden realizar los servicios seleccionados.</p>
                    </div>
                  )}

                  {bookingType !== 'same_staff' && (
                    <button onClick={() => setStaff('auto')}
                      style={{ textAlign: 'left', background: staffSel === 'auto' ? a(ac, .05) : '#FFFFFF', border: `1px solid ${staffSel === 'auto' ? ac : '#EDEBE6'}`, borderRadius: 14, padding: '18px 20px', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 16, transition: 'all .18s', boxShadow: staffSel === 'auto' ? `0 0 0 1px ${a(ac, .3)}` : '0 1px 3px rgba(0,0,0,.04)' }}>
                      <div style={{ width: 48, height: 48, borderRadius: '50%', background: '#F5F4F0', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Shuffle style={{ width: 18, height: 18, color: '#9CA3AF' }} />
                      </div>
                      <div>
                        <p style={{ fontSize: 15, fontWeight: 600, color: '#0D0D0D', marginBottom: 2 }}>Sin preferencia</p>
                        <p style={{ fontSize: 13, color: '#9CA3AF' }}>El profesional más disponible</p>
                      </div>
                    </button>
                  )}

                  {eligibleStaff.map(member => {
                    const [bg, fc] = pal(member.id)
                    const sel = staffSel !== 'auto' && (staffSel as StaffMember | null)?.id === member.id
                    return (
                      <button key={member.id} onClick={() => setStaff(member)}
                        style={{ textAlign: 'left', background: sel ? a(ac, .05) : '#FFFFFF', border: `1px solid ${sel ? ac : '#EDEBE6'}`, borderRadius: 14, padding: '18px 20px', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 16, transition: 'all .18s', boxShadow: sel ? `0 0 0 1px ${a(ac, .3)}` : '0 1px 3px rgba(0,0,0,.04)' }}>
                        <div style={{ width: 48, height: 48, borderRadius: '50%', flexShrink: 0, background: bg, border: sel ? `2px solid ${ac}` : '2px solid transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 700, color: fc }}>
                          {ini(member.full_name)}
                        </div>
                        <div style={{ flex: 1 }}>
                          <p style={{ fontSize: 15, fontWeight: 600, color: '#0D0D0D', marginBottom: 2 }}>{member.full_name}</p>
                          <p style={{ fontSize: 13, color: '#9CA3AF' }}>{member.speciality ?? 'Profesional'}</p>
                        </div>
                        {sel && (
                          <div style={{ width: 22, height: 22, borderRadius: '50%', background: ac, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M1.5 5l2.5 2.5L8.5 2" stroke={fgc} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                          </div>
                        )}
                      </button>
                    )
                  })}

                  {eligibleStaff.length === 0 && (
                    <div style={{ background: '#FFFFFF', border: '1px solid #EDEBE6', borderRadius: 16, padding: '40px 24px', textAlign: 'center' }}>
                      <p style={{ fontSize: 14, color: '#9CA3AF' }}>No hay profesionales disponibles para los servicios seleccionados.</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ─── STEP 4: Fecha y hora ─── */}
          {step === 4 && !result && (
            <div style={{ maxWidth: 600, margin: '0 auto', padding: '48px 24px 120px' }}>
              <BackBtn />
              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: a(ac, .8), marginBottom: 10 }}>Paso 4 de 5</p>
              <h2 style={{ fontSize: 'clamp(26px, 4vw, 36px)', fontWeight: 700, fontFamily: '"Cormorant Garamond", Georgia, serif', color: '#0D0D0D', marginBottom: 8 }}>Selecciona fecha y hora</h2>
              <p style={{ fontSize: 14, color: '#9CA3AF', marginBottom: 32 }}>Elige el día y el horario que prefieras.</p>

              {/* Date strip */}
              <div style={{ display: 'flex', gap: 8, overflowX: 'auto', scrollbarWidth: 'none', paddingBottom: 4, marginBottom: 32, WebkitOverflowScrolling: 'touch' }}>
                {days.map(day => {
                  const active = date ? isSameDay(day, date) : false
                  const today  = isToday(day)
                  return (
                    <button key={day.toISOString()} onClick={() => { setDate(day); setPerTimes(Array(groupSize).fill(null)); setGroupOpt(null) }}
                      style={{ flexShrink: 0, width: 64, border: 'none', cursor: 'pointer', fontFamily: 'inherit', background: active ? '#0D0D0D' : '#FFFFFF', borderRadius: 14, padding: '14px 8px 12px', boxShadow: active ? `0 4px 20px rgba(0,0,0,.2)` : '0 1px 3px rgba(0,0,0,.06)', display: 'flex', flexDirection: 'column', alignItems: 'center', transition: 'all .2s', outline: active ? `2px solid ${ac}` : today ? `1.5px solid ${a(ac, .4)}` : 'none', outlineOffset: active ? 2 : 0 }}>
                      <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', marginBottom: 6, color: active ? a(ac, .9) : today ? ac : '#C4C4C4' }}>
                        {today ? 'Hoy' : format(day, 'EEE', { locale: es })}
                      </span>
                      <span style={{ fontSize: 24, fontWeight: 800, lineHeight: 1, color: active ? '#FFFFFF' : '#0D0D0D', fontFamily: '"Cormorant Garamond", Georgia, serif', marginBottom: 4 }}>
                        {format(day, 'd')}
                      </span>
                      <span style={{ fontSize: 10, textTransform: 'capitalize', color: active ? 'rgba(255,255,255,.5)' : '#C4C4C4' }}>
                        {format(day, 'MMM', { locale: es })}
                      </span>
                    </button>
                  )
                })}
              </div>

              {/* Time content by booking type */}
              {date && (
                <>
                  {/* Individual */}
                  {bookingType === 'individual' && (() => {
                    const times = computeSlots(perSvcs[0]?.duration_minutes ?? 30, existingAppointments, date, services, staffSid, staffSchedules)
                    return times.length === 0 ? (
                      <div style={{ background: '#FFFFFF', borderRadius: 16, padding: '40px 24px', textAlign: 'center', border: '1px solid #EDEBE6' }}>
                        <p style={{ fontSize: 15, fontWeight: 600, color: '#6B7280', marginBottom: 6 }}>Sin horarios disponibles</p>
                        <p style={{ fontSize: 13, color: '#9CA3AF' }}>Prueba con otro día</p>
                      </div>
                    ) : (
                      <div>
                        <p style={{ fontSize: 12, color: '#9CA3AF', marginBottom: 14, fontWeight: 500 }}>Horarios disponibles</p>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                          {times.map(t => {
                            const active = perTimes[0] === t
                            return (
                              <button key={t} onClick={() => setPerTimes([t])}
                                style={{ height: 52, border: `1px solid ${active ? ac : '#EDEBE6'}`, borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 700, fontVariantNumeric: 'tabular-nums', background: active ? '#0D0D0D' : '#FFFFFF', color: active ? '#FFFFFF' : '#0D0D0D', boxShadow: active ? `0 4px 16px rgba(0,0,0,.15), 0 0 0 1px ${ac}` : '0 1px 3px rgba(0,0,0,.04)', transition: 'all .18s' }}>
                                {t}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })()}

                  {/* Separate — per-person time pickers */}
                  {bookingType === 'separate' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                      <p style={{ fontSize: 13, color: '#6B7280', marginBottom: 4 }}>Cada persona elige su horario de forma independiente.</p>
                      {persons.map((_, idx) => {
                        const slotsP = slotsForPerson(idx)
                        const svc = perSvcs[idx]
                        return (
                          <div key={idx} style={{ background: '#FFFFFF', border: '1px solid #EDEBE6', borderRadius: 16, overflow: 'hidden' }}>
                            <div style={{ background: '#0D0D0D', padding: '12px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div style={{ width: 24, height: 24, borderRadius: '50%', background: a(ac, .2), border: `1px solid ${a(ac, .4)}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                  <span style={{ fontSize: 11, fontWeight: 800, color: ac }}>{idx + 1}</span>
                                </div>
                                <span style={{ fontSize: 13, fontWeight: 600, color: '#FFFFFF', fontFamily: '"Cormorant Garamond", Georgia, serif' }}>{svc?.name ?? `Persona ${idx + 1}`}</span>
                              </div>
                              {perTimes[idx] && <span style={{ fontSize: 13, color: a(ac, .9) }}>{perTimes[idx]} hrs</span>}
                            </div>
                            <div style={{ padding: '16px' }}>
                              {slotsP.length === 0 ? (
                                <p style={{ fontSize: 13, color: '#9CA3AF', textAlign: 'center', padding: '12px 0' }}>Sin horarios disponibles en este día.</p>
                              ) : (
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                                  {slotsP.map(t => {
                                    const active = perTimes[idx] === t
                                    return (
                                      <button key={t} onClick={() => setPerTimes(prev => prev.map((x, j) => j === idx ? t : x))}
                                        style={{ height: 48, border: `1px solid ${active ? ac : '#EDEBE6'}`, borderRadius: 10, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 700, background: active ? '#0D0D0D' : '#FFFFFF', color: active ? '#FFFFFF' : '#0D0D0D', transition: 'all .15s' }}>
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

                  {/* Same staff or auto_assign — group slot options */}
                  {(bookingType === 'same_staff' || bookingType === 'auto_assign') && (
                    groupOptions.length === 0 ? (
                      <div style={{ background: '#FFFFFF', borderRadius: 16, padding: '40px 24px', textAlign: 'center', border: '1px solid #EDEBE6' }}>
                        <p style={{ fontSize: 15, fontWeight: 600, color: '#6B7280', marginBottom: 6 }}>Sin opciones disponibles</p>
                        <p style={{ fontSize: 13, color: '#9CA3AF' }}>No hay disponibilidad para {groupSize} personas este día. Prueba con otro día.</p>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {bookingType === 'same_staff' && (
                          <p style={{ fontSize: 13, color: '#6B7280', marginBottom: 4 }}>Turnos consecutivos con el mismo profesional.</p>
                        )}
                        {groupOptions.map(opt => {
                          const sel = groupOption?.key === opt.key
                          return (
                            <button key={opt.key} onClick={() => setGroupOpt(opt)}
                              style={{ textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', background: sel ? '#0D0D0D' : '#FFFFFF', border: `1.5px solid ${sel ? ac : '#EDEBE6'}`, borderRadius: 14, padding: '18px 20px', transition: 'all .18s', boxShadow: sel ? `0 4px 20px rgba(0,0,0,.15), 0 0 0 1px ${a(ac, .3)}` : '0 1px 3px rgba(0,0,0,.04)' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, letterSpacing: '.06em', padding: '3px 10px', borderRadius: 999, background: opt.type === 'parallel' ? (sel ? a(ac, .2) : '#ECFDF5') : (sel ? 'rgba(255,255,255,.1)' : '#FEF3C7'), color: opt.type === 'parallel' ? (sel ? ac : '#059669') : (sel ? '#FCD34D' : '#D97706') }}>
                                  {opt.type === 'parallel' ? '✦ Todos al mismo tiempo' : `⟳ Espera máx. ${opt.maxWaitMinutes} min`}
                                </span>
                                <span style={{ fontSize: 18, fontWeight: 700, color: sel ? '#FFFFFF' : '#0D0D0D', fontFamily: '"Cormorant Garamond", Georgia, serif' }}>{opt.startTime}</span>
                              </div>
                              <p style={{ fontSize: 12, color: sel ? 'rgba(255,255,255,.5)' : '#9CA3AF' }}>
                                {opt.assignments.map((asgn, i) => `Persona ${i + 1}: ${asgn.time}`).join(' · ')}
                              </p>
                            </button>
                          )
                        })}
                      </div>
                    )
                  )}
                </>
              )}

              {!date && (
                <div style={{ background: '#FFFFFF', borderRadius: 16, padding: '40px 24px', textAlign: 'center', border: '1px solid #EDEBE6' }}>
                  <p style={{ fontSize: 14, color: '#9CA3AF' }}>Selecciona un día para ver los horarios disponibles.</p>
                </div>
              )}
            </div>
          )}

          {/* ─── STEP 5: Datos ─── */}
          {step === 5 && !result && (
            <div style={{ maxWidth: 600, margin: '0 auto', padding: '48px 24px 120px' }}>
              <BackBtn />
              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: a(ac, .8), marginBottom: 10 }}>Paso 5 de 5</p>
              <h2 style={{ fontSize: 'clamp(26px, 4vw, 36px)', fontWeight: 700, fontFamily: '"Cormorant Garamond", Georgia, serif', color: '#0D0D0D', marginBottom: 8 }}>
                {groupSize === 1 ? 'Tus datos' : 'Datos del grupo'}
              </h2>
              <p style={{ fontSize: 14, color: '#9CA3AF', marginBottom: 32 }}>Casi listo. Solo necesitamos un poco más de información.</p>

              {groupSize === 1 ? (
                <div>
                  {/* Summary card */}
                  <div style={{ background: '#0D0D0D', borderRadius: 16, padding: '20px 22px', marginBottom: 28, position: 'relative', overflow: 'hidden' }}>
                    <div style={{ position: 'absolute', top: -20, right: -20, width: 100, height: 100, borderRadius: '50%', background: `radial-gradient(circle, ${a(ac, .2)} 0%, transparent 70%)`, pointerEvents: 'none' }} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 12 }}>
                      <div>
                        <p style={{ fontSize: 16, fontWeight: 600, color: '#FFFFFF', marginBottom: 4, fontFamily: '"Cormorant Garamond", Georgia, serif' }}>{perSvcs[0]?.name}</p>
                        <p style={{ fontSize: 12, color: 'rgba(255,255,255,.4)' }}>{perSvcs[0]?.duration_minutes} min{staffSel && staffSel !== 'auto' ? ` · ${(staffSel as StaffMember).full_name}` : ''}</p>
                      </div>
                      <p style={{ fontSize: 20, fontWeight: 700, color: ac, flexShrink: 0, fontFamily: '"Cormorant Garamond", Georgia, serif' }}>${Number(perSvcs[0]?.price).toLocaleString('es-MX')}</p>
                    </div>
                    <div style={{ height: 1, background: 'rgba(255,255,255,.08)', marginBottom: 12 }} />
                    <p style={{ fontSize: 13, color: 'rgba(255,255,255,.6)', textTransform: 'capitalize' }}>
                      {date ? format(date, "EEEE d 'de' MMMM", { locale: es }) : ''} · {perTimes[0]} hrs
                    </p>
                  </div>

                  {/* Individual fields */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#6B7280', marginBottom: 8, letterSpacing: '.04em' }}>Teléfono</label>
                      <div style={{ position: 'relative' }}>
                        <input type="tel" placeholder="555-0000" value={phone} onChange={e => { setPhone(e.target.value); setPrefilled(false) }} onBlur={handlePhoneBlur} autoComplete="tel" style={inp} />
                        {lookingUp && <div style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)' }}><Loader2 style={{ width: 15, height: 15, color: '#C4C4C4', animation: 'spin 1s linear infinite' }} /></div>}
                      </div>
                      {prefilled && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, padding: '10px 14px', borderRadius: 10, background: a(ac, .08), border: `1px solid ${a(ac, .2)}` }}>
                          <CheckCircle2 style={{ width: 13, height: 13, color: ac, flexShrink: 0 }} />
                          <p style={{ fontSize: 12, color: ac, fontWeight: 500 }}>Datos precargados desde tu registro anterior.</p>
                        </div>
                      )}
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#6B7280', marginBottom: 8, letterSpacing: '.04em' }}>Nombre completo <span style={{ color: ac }}>*</span></label>
                      <input type="text" placeholder="Tu nombre completo" value={name} onChange={e => setName(e.target.value)} autoComplete="name" style={inp} />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#6B7280', marginBottom: 8, letterSpacing: '.04em' }}>Correo electrónico <span style={{ color: '#9CA3AF', fontWeight: 400 }}>(opcional)</span></label>
                      <input type="email" placeholder="tu@correo.com" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" style={inp} />
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 8, padding: '10px 12px', borderRadius: 10, background: a(ac, .06) }}>
                        <Mail style={{ width: 12, height: 12, color: ac, flexShrink: 0, marginTop: 1 }} />
                        <p style={{ fontSize: 12, color: '#6B7280', lineHeight: 1.5 }}>Agrega tu correo para recibir un recordatorio automático antes de tu cita.</p>
                      </div>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#6B7280', marginBottom: 8, letterSpacing: '.04em' }}>Notas <span style={{ color: '#9CA3AF', fontWeight: 400 }}>(opcional)</span></label>
                      <textarea placeholder="Preferencias o información adicional..." value={notes} onChange={e => setNotes(e.target.value)} rows={3} style={{ ...inp, height: 'auto', padding: '14px 16px', resize: 'none', lineHeight: 1.6 }} />
                    </div>

                    {error && (
                      <div style={{ display: 'flex', gap: 10, padding: '12px 16px', borderRadius: 12, background: '#FEF2F2', border: '1px solid #FECACA', alignItems: 'flex-start' }}>
                        <AlertCircle style={{ width: 14, height: 14, color: '#EF4444', flexShrink: 0, marginTop: 1 }} />
                        <p style={{ fontSize: 13, color: '#DC2626', lineHeight: 1.4 }}>{error}</p>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* Group forms */
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div style={{ background: '#FFFFFF', border: '1px solid #EDEBE6', borderRadius: 12, padding: '12px 16px' }}>
                    <p style={{ fontSize: 13, color: '#6B7280' }}>
                      {bookingType === 'separate' ? `Citas separadas · ${date ? format(date, "d 'de' MMMM", { locale: es }) : ''}` :
                       bookingType === 'same_staff' ? `Mismo profesional · ${groupOption?.type === 'parallel' ? 'Simultáneo' : `Espera máx. ${groupOption?.maxWaitMinutes} min`}` :
                       `Sistema asigna · ${groupOption?.type === 'parallel' ? 'Todos al mismo tiempo' : `Espera máx. ${groupOption?.maxWaitMinutes} min`}`}
                    </p>
                  </div>

                  {persons.map((p, i) => {
                    const assignedTime = bookingType === 'separate' ? perTimes[i] : groupOption?.assignments[i]?.time
                    return (
                      <div key={i} style={{ background: '#FFFFFF', border: '1px solid #EDEBE6', borderRadius: 16, overflow: 'hidden' }}>
                        <div style={{ background: '#0D0D0D', padding: '12px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{ width: 24, height: 24, borderRadius: '50%', background: a(ac, .2), border: `1px solid ${a(ac, .4)}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <span style={{ fontSize: 11, fontWeight: 800, color: ac }}>{i + 1}</span>
                            </div>
                            <span style={{ fontSize: 13, fontWeight: 600, color: '#FFFFFF', fontFamily: '"Cormorant Garamond", Georgia, serif' }}>Persona {i + 1}</span>
                          </div>
                          {assignedTime && <span style={{ fontSize: 13, color: a(ac, .8) }}>{assignedTime} hrs</span>}
                        </div>
                        <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                          <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#6B7280', marginBottom: 8, letterSpacing: '.04em' }}>Teléfono</label>
                            <input type="tel" placeholder="555-0000" value={p.phone} onChange={e => setPersons(prev => prev.map((x, j) => j === i ? { ...x, phone: e.target.value } : x))} style={inp} />
                          </div>
                          <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#6B7280', marginBottom: 8, letterSpacing: '.04em' }}>Nombre completo <span style={{ color: ac }}>*</span></label>
                            <input type="text" placeholder="Nombre" value={p.name} onChange={e => setPersons(prev => prev.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} style={inp} />
                          </div>
                          <div>
                            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#6B7280', marginBottom: 8, letterSpacing: '.04em' }}>Correo <span style={{ color: '#9CA3AF', fontWeight: 400 }}>(opcional)</span></label>
                            <input type="email" placeholder="correo@ejemplo.com" value={p.email} onChange={e => setPersons(prev => prev.map((x, j) => j === i ? { ...x, email: e.target.value } : x))} style={inp} />
                          </div>
                        </div>
                      </div>
                    )
                  })}

                  {error && (
                    <div style={{ display: 'flex', gap: 10, padding: '12px 16px', borderRadius: 12, background: '#FEF2F2', border: '1px solid #FECACA', alignItems: 'flex-start' }}>
                      <AlertCircle style={{ width: 14, height: 14, color: '#EF4444', flexShrink: 0, marginTop: 1 }} />
                      <p style={{ fontSize: 13, color: '#DC2626', lineHeight: 1.4 }}>{error}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ─── CONFIRMACIÓN ─── */}
          {result && date && (
            <div style={{ maxWidth: 520, margin: '0 auto', padding: '80px 24px 60px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{ width: 80, height: 80, borderRadius: '50%', marginBottom: 28, background: result.status === 'confirmada' ? '#ECFDF5' : '#FEF3C7', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: result.status === 'confirmada' ? '0 0 0 12px rgba(16,185,129,.08)' : '0 0 0 12px rgba(245,158,11,.08)' }}>
                <CheckCircle2 style={{ width: 38, height: 38, color: result.status === 'confirmada' ? '#10B981' : '#F59E0B' }} />
              </div>

              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: '#9CA3AF', marginBottom: 10 }}>
                {result.status === 'confirmada' ? 'Confirmado' : 'Solicitud enviada'}
              </p>
              <h2 style={{ fontSize: 'clamp(28px, 5vw, 42px)', fontWeight: 700, fontFamily: '"Cormorant Garamond", Georgia, serif', color: '#0D0D0D', textAlign: 'center', marginBottom: 12, lineHeight: 1.1 }}>
                {result.status === 'confirmada' ? 'Te esperamos.' : 'Recibimos tu solicitud.'}
              </h2>
              <p style={{ fontSize: 15, color: '#6B7280', textAlign: 'center', lineHeight: 1.7, marginBottom: 40 }}>
                {result.status === 'confirmada'
                  ? groupSize > 1
                    ? `${groupSize} citas el ${format(date, "d 'de' MMMM", { locale: es })} en ${tenant.name}.`
                    : `${format(date, "d 'de' MMMM", { locale: es })} a las ${perTimes[0]} en ${tenant.name}.`
                  : `${tenant.name} revisará tu solicitud y te confirmará a la brevedad.`}
              </p>

              <div style={{ width: '100%', background: '#0D0D0D', borderRadius: 18, overflow: 'hidden', position: 'relative', marginBottom: 28 }}>
                <div style={{ height: 3, background: ac }} />
                <div style={{ padding: '24px 26px', display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <p style={{ fontSize: 17, fontWeight: 600, color: '#FFFFFF', fontFamily: '"Cormorant Garamond", Georgia, serif', marginBottom: 4 }}>{perSvcs[0]?.name ?? 'Reserva grupal'}</p>
                      <p style={{ fontSize: 13, color: 'rgba(255,255,255,.4)' }}>{groupSize > 1 ? `${groupSize} personas` : `${perSvcs[0]?.duration_minutes} min`}</p>
                    </div>
                    {perSvcs[0]?.price && <p style={{ fontSize: 20, fontWeight: 700, color: ac, fontFamily: '"Cormorant Garamond", Georgia, serif' }}>${Number(perSvcs[0].price).toLocaleString('es-MX')}</p>}
                  </div>
                  <div style={{ height: 1, background: 'rgba(255,255,255,.08)' }} />
                  <div>
                    <p style={{ fontSize: 14, fontWeight: 600, color: '#FFFFFF', textTransform: 'capitalize', marginBottom: 3 }}>{format(date, "EEEE d 'de' MMMM", { locale: es })}</p>
                    <p style={{ fontSize: 13, color: 'rgba(255,255,255,.4)' }}>
                      {groupSize === 1 ? `${perTimes[0]} hrs` : groupOption ? `Desde las ${groupOption.startTime} hrs` : perTimes.filter(Boolean).join(', ') + ' hrs'}
                    </p>
                  </div>
                </div>
              </div>

              {tenant.slug && (
                <a href={`/${tenant.slug}`} style={{ fontSize: 13, color: '#9CA3AF', textDecoration: 'none', fontWeight: 500 }}>← Volver al inicio</a>
              )}
            </div>
          )}
        </div>

        {/* ══ FOOTER / CTA ══ */}
        {!result && (step > 1 || true) && (
          <div style={{ flexShrink: 0, padding: '16px 24px', background: '#FFFFFF', borderTop: '1px solid #EDEBE6', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            {step > 1 ? (
              <button onClick={() => setStep(s => (s - 1) as 1 | 2 | 3 | 4 | 5)}
                style={{ height: 48, padding: '0 20px', borderRadius: 12, border: '1px solid #EDEBE6', background: '#FFFFFF', color: '#6B7280', fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', transition: 'all .18s' }}>
                Atrás
              </button>
            ) : <div />}

            <button onClick={step === 5 ? submit : () => setStep(s => (s + 1) as 1 | 2 | 3 | 4 | 5)} disabled={!canNext || isPending}
              style={{ height: 52, padding: '0 36px', borderRadius: 14, border: 'none', background: canNext && !isPending ? '#0D0D0D' : '#E5E7EB', color: canNext && !isPending ? '#FFFFFF' : '#9CA3AF', fontSize: 15, fontWeight: 700, cursor: canNext && !isPending ? 'pointer' : 'not-allowed', fontFamily: 'inherit', transition: 'all .2s', boxShadow: canNext && !isPending ? '0 4px 20px rgba(0,0,0,.15)' : 'none', outline: canNext && !isPending ? `2px solid ${a(ac, .4)}` : 'none', outlineOffset: 2 }}>
              {isPending ? 'Confirmando...' : step === 5 ? 'Confirmar cita' : 'Continuar'}
            </button>
          </div>
        )}
      </div>

      <style>{`
        @media (min-width: 768px) {
          .premium-side { display: flex !important; }
          .premium-mobile-header { display: none !important; }
        }
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  )
}
