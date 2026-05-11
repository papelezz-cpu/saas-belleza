'use client'

import { useState, useTransition, useRef, useEffect } from 'react'
import { addDays, format, isSameDay, parseISO, isToday, startOfDay } from 'date-fns'
import { es } from 'date-fns/locale'
import { createPublicAppointment, lookupCustomerByPhone, createGroupBooking } from '@/lib/actions/bookings'
import { ChevronLeft, Loader2, CheckCircle2, AlertCircle, Shuffle, Mail, Users, Lock } from 'lucide-react'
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
  ['#EDE9FE', '#5B21B6'], ['#DBEAFE', '#1E40AF'], ['#D1FAE5', '#065F46'],
  ['#FEF3C7', '#92400E'], ['#FCE7F3', '#831843'], ['#F1F5F9', '#1E293B'],
]
function pal(id: string): [string, string] { let h = 0; for (const c of id) h = c.charCodeAt(0) + ((h << 5) - h); return PAL[Math.abs(h) % PAL.length] }
function ini(name: string) { return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() }

/* ── Helpers ────────────────────────────────────────────────── */
function toMin(t: string): number { const [h, m] = t.split(':').map(Number); return h * 60 + m }
function padTime(t: number) { return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` }

/* ── Slot calculator ────────────────────────────────────────── */
function computeSlots(
  dur: number, appts: ExistingAppt[], date: Date, svcs: Service[],
  sid: string | null, schedules: StaffSchedule[],
): string[] {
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

  /* Per-person arrays */
  const [perSvcs,   setPerSvcs]   = useState<(Service | null)[]>([null])
  const [perTimes,  setPerTimes]  = useState<(string | null)[]>([null])
  const [persons,   setPersons]   = useState([{ name: '', phone: '', email: '' }])

  /* Staff */
  const [staffSel, setStaff] = useState<StaffMember | 'auto' | null>(null)

  /* Date / group options */
  const [date,        setDate]      = useState<Date | null>(null)
  const [groupOption, setGroupOpt]  = useState<GroupSlotOption | null>(null)

  /* Individual-mode fields */
  const [name,  setName]  = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [notes, setNotes] = useState('')

  /* UI */
  const [result,    setResult]    = useState<{ status: string } | null>(null)
  const [error,     setError]     = useState<string | null>(null)
  const [isPending, start]        = useTransition()
  const [lookingUp, setLookingUp] = useState(false)
  const [prefilled, setPrefilled] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)

  /* ── Derived ── */
  const ac   = tenant.brand_color || '#111827'
  const fgc  = fg(ac)
  const days = Array.from({ length: 28 }, (_, i) => addDays(startOfDay(new Date()), i))
  const staffSid = staffSel === 'auto' ? 'auto' : (staffSel as StaffMember | null)?.id ?? null

  /* Staff filtered to those who can serve ALL selected services */
  const eligibleAll = (() => {
    const ids = [...new Set(perSvcs.filter(Boolean).map(s => s!.id))]
    if (!ids.length) return staff
    return staff.filter(m => ids.every(id => staffServices.some(ss => ss.staff_id === m.id && ss.service_id === id)))
  })()

  /* Staff filtered per service (for individual / separate) */
  const eligibleForSvc = (svcId: string) =>
    staff.filter(m => staffServices.some(ss => ss.staff_id === m.id && ss.service_id === svcId))

  /* Eligible staff for the current selection context */
  const eligibleStaff = bookingType === 'same_staff' ? eligibleAll
    : perSvcs[0] ? eligibleForSvc(perSvcs[0].id) : staff

  /* Group slot staff IDs */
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

  /* Slot calc per person for separate mode */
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

  /* Sync arrays when groupSize changes */
  useEffect(() => {
    const fill = <T,>(arr: T[], def: T): T[] =>
      arr.length >= groupSize ? arr.slice(0, groupSize) : [...arr, ...Array(groupSize - arr.length).fill(def)]
    setPerSvcs(prev => fill(prev, null))
    setPerTimes(prev => fill(prev, null))
    setPersons(prev => fill(prev, { name: '', phone: '', email: '' }))
    if (groupSize === 1) setBT('individual')
  }, [groupSize])

  /* Reset downstream when booking type changes */
  useEffect(() => {
    setStaff(bookingType === 'auto_assign' ? 'auto' : null)
    setDate(null)
    setPerTimes(Array(groupSize).fill(null))
    setGroupOpt(null)
  }, [bookingType])

  useEffect(() => { scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' }) }, [step])

  /* ── Validation ── */
  const canGo =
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

  function handleNext() {
    if (step < 5) setStep(s => (s + 1) as 1 | 2 | 3 | 4 | 5)
    else submit()
  }

  /* ── Phone lookup ── */
  async function handlePhoneBlur() {
    if (phone.replace(/\D/g, '').length < 7) return
    setLookingUp(true)
    try {
      const found = await lookupCustomerByPhone(tenant.id, phone)
      if (found) { setName(found.full_name); setEmail(found.email ?? ''); setPrefilled(true) }
    } finally { setLookingUp(false) }
  }

  /* ── Submit ── */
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

  /* ── Shared tokens ── */
  const S = {
    bg: '#FFFFFF', page: '#F5F4F2', text: '#0A0A0A',
    sub: '#6B7280', dim: '#C4C4C4',
    card: '0 1px 4px rgba(0,0,0,.04), 0 4px 16px rgba(0,0,0,.06)',
    r: 22, rS: 16,
  }

  const LABELS = ['Personas', 'Servicios', 'Profesional', 'Fecha y hora', 'Tus datos']
  const BT_LABEL: Record<BookingType, string> = {
    individual: '', separate: 'Citas separadas',
    same_staff: 'Juntos · mismo profesional', auto_assign: 'Juntos · sistema asigna',
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, background: S.page,
      display: 'flex', flexDirection: 'column',
      fontFamily: '"Inter", -apple-system, BlinkMacSystemFont, system-ui, sans-serif',
      WebkitFontSmoothing: 'antialiased', overscrollBehavior: 'none',
    }}>

      {/* ═══════════ HEADER ═══════════ */}
      <header style={{ flexShrink: 0, background: '#0D0D0D', zIndex: 20, position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', top: -50, right: -50, width: 180, height: 180, borderRadius: '50%', background: `radial-gradient(circle, ${a(ac, .25)} 0%, transparent 70%)`, pointerEvents: 'none' }} />
        <div style={{ padding: `max(16px, env(safe-area-inset-top)) 20px 20px`, position: 'relative' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            {step > 1 && !result ? (
              <button onClick={() => setStep(s => (s - 1) as 1 | 2 | 3 | 4 | 5)}
                style={{ width: 34, height: 34, borderRadius: 10, background: 'rgba(255,255,255,.08)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF' }}>
                <ChevronLeft style={{ width: 18, height: 18 }} />
              </button>
            ) : tenant.public_page_enabled && tenant.slug ? (
              <a href={`/${tenant.slug}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'rgba(255,255,255,.5)', textDecoration: 'none', fontWeight: 500 }}>
                <ChevronLeft style={{ width: 14, height: 14 }} /> Volver
              </a>
            ) : <div style={{ width: 34 }} />}

            {!result && (
              <div style={{ display: 'flex', gap: 4 }}>
                {[1, 2, 3, 4, 5].map(n => (
                  <div key={n} style={{ width: n === step ? 20 : 5, height: 5, borderRadius: 999, background: n === step ? ac : n < step ? a(ac, .5) : 'rgba(255,255,255,.15)', transition: 'all .3s cubic-bezier(.4,0,.2,1)' }} />
                ))}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: ac, flexShrink: 0, boxShadow: `0 0 8px ${a(ac, .6)}` }} />
            <p style={{ fontSize: 13, fontWeight: 700, color: '#FFFFFF', letterSpacing: '-.01em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {tenant.name}
            </p>
          </div>
          {!result && (
            <p style={{ fontSize: 11, color: a(ac, .8), fontWeight: 600, letterSpacing: '.1em', textTransform: 'uppercase', marginTop: 6 }}>
              Paso {step} · {LABELS[step - 1]}
            </p>
          )}
        </div>
      </header>

      {/* ═══════════ CONTENT ═══════════ */}
      <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', WebkitOverflowScrolling: 'touch', paddingBottom: result ? 'max(40px,env(safe-area-inset-bottom))' : 112 }}>

        {/* ─── STEP 1: Personas y tipo ─── */}
        {step === 1 && !result && (
          <div>
            <div style={{ padding: '44px 26px 24px' }}>
              <p style={{ fontSize: 11, fontWeight: 600, letterSpacing: '.14em', textTransform: 'uppercase', color: a(ac, .7), marginBottom: 12 }}>Nueva reserva</p>
              <h1 style={{ fontSize: 36, fontWeight: 800, color: S.text, letterSpacing: '-.04em', lineHeight: 1.05 }}>¿Para cuántas personas?</h1>
            </div>

            {/* Group size selector */}
            <div style={{ padding: '0 26px 28px' }}>
              <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
                {[1, 2, 3, 4].map(n => (
                  <button key={n} onClick={() => { setGS(n); if (n === 1) setBT('individual') }}
                    style={{ width: 64, height: 64, borderRadius: 16, border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 22, fontWeight: 800, background: groupSize === n ? ac : S.bg, color: groupSize === n ? fgc : S.text, boxShadow: groupSize === n ? `0 4px 16px ${a(ac, .3)}` : S.card, transition: 'all .18s' }}>
                    {n}
                  </button>
                ))}
              </div>

              {/* Booking type selector when >1 */}
              {groupSize > 1 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <p style={{ fontSize: 12, fontWeight: 700, color: S.sub, letterSpacing: '.06em', textTransform: 'uppercase', marginBottom: 4 }}>¿Cómo son las citas?</p>

                  {([
                    { type: 'separate' as BookingType, label: 'Citas separadas', desc: 'Cada persona elige su horario de forma independiente.' },
                    { type: 'same_staff' as BookingType, label: 'Juntos · mismo profesional', desc: 'Todo el grupo quiere ser atendido por el mismo profesional, en tiempos consecutivos.' },
                    { type: 'auto_assign' as BookingType, label: 'Juntos · cualquier profesional', desc: 'El sistema asigna profesionales para atender al grupo en paralelo o con la menor espera posible.' },
                  ] as const).map(opt => {
                    const sel = bookingType === opt.type
                    return (
                      <button key={opt.type} onClick={() => setBT(opt.type)}
                        style={{ textAlign: 'left', border: 'none', cursor: 'pointer', fontFamily: 'inherit', background: sel ? a(ac, .06) : S.bg, borderRadius: S.rS, padding: '16px 20px', boxShadow: sel ? `0 0 0 1.5px ${ac}, ${S.card}` : S.card, transition: 'all .18s', position: 'relative' }}>
                        <p style={{ fontSize: 14, fontWeight: 700, color: sel ? ac : S.text, marginBottom: 4 }}>{opt.label}</p>
                        <p style={{ fontSize: 12, color: S.sub, lineHeight: 1.5 }}>{opt.desc}</p>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ─── STEP 2: Servicios ─── */}
        {step === 2 && !result && (
          <div>
            <div style={{ padding: '44px 26px 28px' }}>
              <p style={{ fontSize: 13, color: S.dim, marginBottom: 12 }}>{groupSize} persona{groupSize > 1 ? 's' : ''}{bookingType !== 'individual' ? ` · ${BT_LABEL[bookingType]}` : ''}</p>
              <h1 style={{ fontSize: 36, fontWeight: 800, color: S.text, letterSpacing: '-.04em', lineHeight: 1.05 }}>
                {groupSize === 1 ? '¿Qué servicio necesitas?' : 'Servicio por persona'}
              </h1>
            </div>

            {groupSize === 1 ? (
              /* Single-person service list */
              <div style={{ padding: '0 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                {services.map(svc => {
                  const sel = perSvcs[0]?.id === svc.id
                  return (
                    <button key={svc.id} onClick={() => setPerSvcs([svc])}
                      style={{ width: '100%', textAlign: 'left', border: 'none', cursor: 'pointer', fontFamily: 'inherit', background: sel ? a(ac, .06) : S.bg, borderRadius: S.r, padding: '20px 24px', boxShadow: sel ? `0 0 0 1.5px ${ac}, ${S.card}` : S.card, transition: 'all .18s' }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ fontSize: 16, fontWeight: 700, color: sel ? ac : S.text, letterSpacing: '-.02em', marginBottom: 4 }}>{svc.name}</p>
                          <p style={{ fontSize: 12, color: S.dim }}>{svc.duration_minutes} min</p>
                        </div>
                        <p style={{ fontSize: 20, fontWeight: 800, color: S.text, flexShrink: 0 }}>${Number(svc.price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}</p>
                      </div>
                      {svc.description && <p style={{ fontSize: 13, color: S.sub, marginTop: 10, lineHeight: 1.5, borderTop: '1px solid #F3F4F6', paddingTop: 10 }}>{svc.description}</p>}
                    </button>
                  )
                })}
                {services.length === 0 && <p style={{ textAlign: 'center', color: S.dim, padding: '64px 0', fontSize: 14 }}>No hay servicios disponibles.</p>}
              </div>
            ) : (
              /* Per-person service pickers */
              <div style={{ padding: '0 18px', display: 'flex', flexDirection: 'column', gap: 16 }}>
                {persons.map((_, idx) => (
                  <div key={idx} style={{ background: S.bg, borderRadius: S.r, boxShadow: S.card, overflow: 'hidden' }}>
                    <div style={{ background: '#0D0D0D', padding: '12px 20px', display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ width: 24, height: 24, borderRadius: '50%', background: a(ac, .2), display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span style={{ fontSize: 11, fontWeight: 800, color: ac }}>{idx + 1}</span>
                      </div>
                      <span style={{ fontSize: 13, fontWeight: 600, color: '#FFFFFF' }}>Persona {idx + 1}</span>
                      {perSvcs[idx] && <span style={{ marginLeft: 'auto', fontSize: 12, color: a(ac, .8), fontWeight: 600 }}>{perSvcs[idx]!.name}</span>}
                    </div>
                    <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {services.map(svc => {
                        const sel = perSvcs[idx]?.id === svc.id
                        return (
                          <button key={svc.id} onClick={() => setPerSvcs(prev => prev.map((x, j) => j === idx ? svc : x))}
                            style={{ textAlign: 'left', border: 'none', cursor: 'pointer', fontFamily: 'inherit', background: sel ? a(ac, .08) : '#F9F9F9', borderRadius: 12, padding: '12px 16px', boxShadow: sel ? `0 0 0 1.5px ${ac}` : 'none', transition: 'all .15s', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                            <div>
                              <p style={{ fontSize: 14, fontWeight: 700, color: sel ? ac : S.text }}>{svc.name}</p>
                              <p style={{ fontSize: 12, color: S.dim }}>{svc.duration_minutes} min</p>
                            </div>
                            <p style={{ fontSize: 15, fontWeight: 800, color: S.text, flexShrink: 0 }}>${Number(svc.price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}</p>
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
          <div>
            <div style={{ padding: '44px 26px 28px' }}>
              <p style={{ fontSize: 13, color: S.dim, marginBottom: 12 }}>
                {perSvcs.filter(Boolean).map(s => s!.name).join(', ')}
              </p>
              <h1 style={{ fontSize: 36, fontWeight: 800, color: S.text, letterSpacing: '-.04em', lineHeight: 1.05 }}>¿Con quién?</h1>
            </div>

            {bookingType === 'auto_assign' ? (
              /* Auto-assign info card */
              <div style={{ padding: '0 18px' }}>
                <div style={{ background: S.bg, borderRadius: S.r, padding: '24px', boxShadow: S.card, display: 'flex', alignItems: 'flex-start', gap: 16 }}>
                  <div style={{ width: 48, height: 48, borderRadius: '50%', background: a(ac, .12), display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Users style={{ width: 20, height: 20, color: ac }} />
                  </div>
                  <div>
                    <p style={{ fontSize: 15, fontWeight: 700, color: S.text, marginBottom: 6 }}>Asignación automática</p>
                    <p style={{ fontSize: 13, color: S.sub, lineHeight: 1.6 }}>El sistema buscará los horarios donde el grupo pueda ser atendido al mismo tiempo o con la menor espera. Se asignará el mejor profesional disponible para cada persona.</p>
                  </div>
                </div>
              </div>
            ) : (
              /* Staff picker with lock indicator */
              <div style={{ padding: '0 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                {/* Lock notice */}
                {eligibleStaff.length < staff.length && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderRadius: 12, background: a(ac, .06) }}>
                    <Lock style={{ width: 13, height: 13, color: ac, flexShrink: 0 }} />
                    <p style={{ fontSize: 12, color: S.sub }}>Solo se muestran los profesionales que pueden realizar los servicios seleccionados.</p>
                  </div>
                )}

                {/* Auto option — not for same_staff */}
                {bookingType !== 'same_staff' && (
                  <button onClick={() => setStaff('auto')}
                    style={{ width: '100%', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', background: staffSel === 'auto' ? a(ac, .06) : S.bg, borderRadius: S.r, padding: '20px 24px', border: 'none', boxShadow: staffSel === 'auto' ? `0 0 0 1.5px ${ac}, ${S.card}` : S.card, transition: 'all .18s' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
                      <div style={{ width: 52, height: 52, borderRadius: '50%', background: '#F3F4F6', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Shuffle style={{ width: 20, height: 20, color: S.dim }} />
                      </div>
                      <div>
                        <p style={{ fontSize: 15, fontWeight: 700, color: S.text, marginBottom: 2 }}>Sin preferencia</p>
                        <p style={{ fontSize: 13, color: S.sub }}>El profesional más disponible</p>
                      </div>
                    </div>
                  </button>
                )}

                {eligibleStaff.length > 0 && <div style={{ height: 1, background: '#F0F0F0', margin: '4px 4px' }} />}

                {eligibleStaff.map(member => {
                  const [bg, fc] = pal(member.id)
                  const sel = staffSel !== 'auto' && (staffSel as StaffMember | null)?.id === member.id
                  return (
                    <button key={member.id} onClick={() => setStaff(member)}
                      style={{ width: '100%', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', background: sel ? a(ac, .06) : S.bg, borderRadius: S.r, padding: '20px 24px', border: 'none', boxShadow: sel ? `0 0 0 1.5px ${ac}, ${S.card}` : S.card, transition: 'all .18s' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
                        <div style={{ width: 52, height: 52, borderRadius: '50%', background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 700, color: fc, flexShrink: 0 }}>
                          {ini(member.full_name)}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ fontSize: 15, fontWeight: 700, color: S.text, marginBottom: 2 }}>{member.full_name}</p>
                          <p style={{ fontSize: 13, color: S.sub }}>{member.speciality ?? 'Profesional'}</p>
                        </div>
                        {sel && (
                          <div style={{ width: 22, height: 22, borderRadius: '50%', background: ac, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><path d="M1.5 5l2.5 2.5L8.5 2" stroke={fgc} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                          </div>
                        )}
                      </div>
                    </button>
                  )
                })}

                {eligibleStaff.length === 0 && (
                  <div style={{ padding: '36px', textAlign: 'center', background: S.bg, borderRadius: S.r, boxShadow: S.card }}>
                    <p style={{ fontSize: 14, color: S.sub }}>No hay profesionales disponibles para los servicios seleccionados.</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ─── STEP 4: Fecha y hora ─── */}
        {step === 4 && !result && (
          <div>
            <div style={{ padding: '44px 26px 28px' }}>
              <p style={{ fontSize: 13, color: S.dim, marginBottom: 12 }}>
                {staffSel && staffSel !== 'auto' ? (staffSel as StaffMember).full_name : bookingType === 'auto_assign' ? 'Asignación automática' : 'Sin preferencia'}
              </p>
              <h1 style={{ fontSize: 36, fontWeight: 800, color: S.text, letterSpacing: '-.04em', lineHeight: 1.05 }}>Elige fecha y hora</h1>
            </div>

            {/* Date strip */}
            <div style={{ marginBottom: 28 }}>
              <div style={{ display: 'flex', gap: 8, overflowX: 'auto', scrollbarWidth: 'none', padding: '4px 20px 8px', WebkitOverflowScrolling: 'touch' }}>
                {days.map(day => {
                  const active = date ? isSameDay(day, date) : false
                  const todayF = isToday(day)
                  return (
                    <button key={day.toISOString()} onClick={() => { setDate(day); setPerTimes(Array(groupSize).fill(null)); setGroupOpt(null) }}
                      style={{ flexShrink: 0, width: 60, cursor: 'pointer', border: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '12px 6px 10px', borderRadius: 16, fontFamily: 'inherit', background: active ? ac : S.bg, boxShadow: active ? `0 8px 24px ${a(ac, .3)}` : S.card, transition: 'all .2s' }}>
                      <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: active ? `${fgc}70` : todayF ? ac : S.dim, marginBottom: 4 }}>
                        {todayF ? 'Hoy' : format(day, 'EEE', { locale: es })}
                      </span>
                      <span style={{ fontSize: 24, fontWeight: 800, lineHeight: 1, color: active ? fgc : S.text, letterSpacing: '-.04em', marginBottom: 2 }}>
                        {format(day, 'd')}
                      </span>
                      <span style={{ fontSize: 9, textTransform: 'capitalize', fontWeight: 500, color: active ? `${fgc}60` : S.dim }}>
                        {format(day, 'MMM', { locale: es })}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Time options by booking type */}
            {date && (
              <div style={{ padding: '0 18px' }}>

                {/* individual: single time grid */}
                {bookingType === 'individual' && (() => {
                  const times = computeSlots(perSvcs[0]?.duration_minutes ?? 30, existingAppointments, date, services, staffSid, staffSchedules)
                  return times.length === 0 ? (
                    <div style={{ padding: '36px', textAlign: 'center', background: S.bg, borderRadius: S.r, boxShadow: S.card }}>
                      <p style={{ fontSize: 15, fontWeight: 600, color: S.sub, marginBottom: 4 }}>Sin horarios disponibles</p>
                      <p style={{ fontSize: 13, color: S.dim }}>Prueba con otro día</p>
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10 }}>
                      {times.map(t => {
                        const active = perTimes[0] === t
                        return (
                          <button key={t} onClick={() => setPerTimes([t])}
                            style={{ height: 56, borderRadius: S.rS, border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 15, fontWeight: 700, fontVariantNumeric: 'tabular-nums', background: active ? ac : S.bg, color: active ? fgc : S.text, boxShadow: active ? `0 8px 24px ${a(ac, .3)}` : S.card, transition: 'all .18s' }}>
                            {t}
                          </button>
                        )
                      })}
                    </div>
                  )
                })()}

                {/* separate: per-person time pickers */}
                {bookingType === 'separate' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <p style={{ fontSize: 12, color: S.sub, marginBottom: 4 }}>Cada persona elige su horario de forma independiente.</p>
                    {persons.map((_, idx) => {
                      const slotsP = slotsForPerson(idx)
                      const svc = perSvcs[idx]
                      return (
                        <div key={idx} style={{ background: S.bg, borderRadius: S.r, boxShadow: S.card, overflow: 'hidden' }}>
                          <div style={{ background: '#0D0D0D', padding: '10px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <div style={{ width: 22, height: 22, borderRadius: '50%', background: a(ac, .2), display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                <span style={{ fontSize: 10, fontWeight: 800, color: ac }}>{idx + 1}</span>
                              </div>
                              <span style={{ fontSize: 13, fontWeight: 600, color: '#FFFFFF' }}>{svc?.name ?? `Persona ${idx + 1}`}</span>
                            </div>
                            {perTimes[idx] && <span style={{ fontSize: 13, fontWeight: 700, color: ac }}>{perTimes[idx]} hrs</span>}
                          </div>
                          <div style={{ padding: '14px' }}>
                            {slotsP.length === 0 ? (
                              <p style={{ fontSize: 12, color: S.dim, textAlign: 'center', padding: '12px 0' }}>Sin horarios disponibles en este día.</p>
                            ) : (
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
                                {slotsP.map(t => {
                                  const active = perTimes[idx] === t
                                  return (
                                    <button key={t} onClick={() => setPerTimes(prev => prev.map((x, j) => j === idx ? t : x))}
                                      style={{ height: 48, borderRadius: 12, border: 'none', cursor: 'pointer', fontFamily: 'inherit', fontSize: 14, fontWeight: 700, fontVariantNumeric: 'tabular-nums', background: active ? ac : '#F5F4F2', color: active ? fgc : S.text, boxShadow: active ? `0 4px 12px ${a(ac, .25)}` : 'none', transition: 'all .15s' }}>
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

                {/* same_staff or auto_assign: group slot options */}
                {(bookingType === 'same_staff' || bookingType === 'auto_assign') && (
                  groupOptions.length === 0 ? (
                    <div style={{ padding: '36px', textAlign: 'center', background: S.bg, borderRadius: S.r, boxShadow: S.card }}>
                      <p style={{ fontSize: 15, fontWeight: 600, color: S.sub, marginBottom: 4 }}>Sin opciones disponibles</p>
                      <p style={{ fontSize: 13, color: S.dim }}>No hay suficiente disponibilidad para {groupSize} personas este día. Prueba con otro día.</p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {bookingType === 'same_staff' && (
                        <p style={{ fontSize: 12, color: S.sub, marginBottom: 4 }}>Turnos consecutivos con el mismo profesional.</p>
                      )}
                      {groupOptions.map(opt => {
                        const sel = groupOption?.key === opt.key
                        return (
                          <button key={opt.key} onClick={() => setGroupOpt(opt)}
                            style={{ textAlign: 'left', border: 'none', cursor: 'pointer', fontFamily: 'inherit', background: sel ? a(ac, .06) : S.bg, borderRadius: S.rS, padding: '16px 20px', boxShadow: sel ? `0 0 0 1.5px ${ac}, ${S.card}` : S.card, transition: 'all .18s' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 700, letterSpacing: '.06em', padding: '3px 10px', borderRadius: 999, background: opt.type === 'parallel' ? '#ECFDF5' : '#FEF3C7', color: opt.type === 'parallel' ? '#059669' : '#D97706' }}>
                                {opt.type === 'parallel' ? '✦ Todos al mismo tiempo' : `⟳ Espera máx. ${opt.maxWaitMinutes} min`}
                              </span>
                              <span style={{ fontSize: 17, fontWeight: 800, color: sel ? ac : S.text }}>{opt.startTime}</span>
                            </div>
                            <p style={{ fontSize: 12, color: S.sub }}>
                              {opt.assignments.map((asgn, i) => `Persona ${i + 1}: ${asgn.time}`).join(' · ')}
                            </p>
                          </button>
                        )
                      })}
                    </div>
                  )
                )}
              </div>
            )}

            {!date && (
              <div style={{ padding: '0 18px' }}>
                <div style={{ padding: '32px', textAlign: 'center', background: S.bg, borderRadius: S.r, boxShadow: S.card }}>
                  <p style={{ fontSize: 14, color: S.dim }}>Selecciona un día para ver los horarios disponibles.</p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ─── STEP 5: Datos ─── */}
        {step === 5 && !result && (
          <div>
            <div style={{ padding: '44px 26px 28px' }}>
              <p style={{ fontSize: 13, color: S.dim, marginBottom: 12, textTransform: 'capitalize' }}>
                {date ? format(date, "EEEE d 'de' MMMM", { locale: es }) : ''}
              </p>
              <h1 style={{ fontSize: 36, fontWeight: 800, color: S.text, letterSpacing: '-.04em', lineHeight: 1.05 }}>
                {groupSize === 1 ? 'Tus datos' : 'Datos del grupo'}
              </h1>
            </div>

            {groupSize === 1 ? (
              /* Individual data form */
              <div>
                {/* Booking summary */}
                <div style={{ margin: '0 18px 24px' }}>
                  <div style={{ background: S.bg, borderRadius: S.r, boxShadow: S.card, overflow: 'hidden' }}>
                    <div style={{ height: 3, background: ac }} />
                    <div style={{ padding: '18px 22px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                        <div>
                          <p style={{ fontSize: 15, fontWeight: 700, color: S.text, marginBottom: 3 }}>{perSvcs[0]?.name}</p>
                          <p style={{ fontSize: 12, color: S.sub }}>{perSvcs[0]?.duration_minutes} min · {perTimes[0]} hrs</p>
                        </div>
                        <p style={{ fontSize: 20, fontWeight: 800, color: S.text, flexShrink: 0 }}>${Number(perSvcs[0]?.price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div style={{ padding: '0 18px', display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <Field label="Teléfono">
                    <div style={{ position: 'relative' }}>
                      <input type="tel" placeholder="555-0000" value={phone} onChange={e => { setPhone(e.target.value); setPrefilled(false) }} onBlur={handlePhoneBlur} autoComplete="tel" className="bk-input" style={{ ...inputStyle, borderRadius: S.rS }} />
                      {lookingUp && <div style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)' }}><Loader2 style={{ width: 16, height: 16, color: S.dim, animation: 'bk-spin 1s linear infinite' }} /></div>}
                    </div>
                  </Field>

                  {prefilled && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 12, background: `${ac}12`, border: `1px solid ${ac}30` }}>
                      <CheckCircle2 style={{ width: 13, height: 13, color: ac, flexShrink: 0 }} />
                      <p style={{ fontSize: 12, color: ac, fontWeight: 500 }}>Encontramos tu registro. Datos precargados.</p>
                    </div>
                  )}

                  <Field label="Nombre completo" required>
                    <input type="text" placeholder="Tu nombre completo" value={name} onChange={e => setName(e.target.value)} autoComplete="name" className="bk-input" style={{ ...inputStyle, borderRadius: S.rS }} />
                  </Field>

                  <Field label="Correo electrónico" hint="opcional">
                    <input type="email" placeholder="tu@correo.com" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" className="bk-input" style={{ ...inputStyle, borderRadius: S.rS }} />
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 8, padding: '10px 12px', borderRadius: 10, background: `${ac}08` }}>
                      <Mail style={{ width: 12, height: 12, color: ac, flexShrink: 0, marginTop: 1 }} />
                      <p style={{ fontSize: 12, color: S.sub, lineHeight: 1.5 }}>Si agregas tu correo, recibirás un recordatorio automático antes de tu cita.</p>
                    </div>
                  </Field>

                  <Field label="Notas" hint="opcional">
                    <textarea placeholder="Preferencias, alergias u otra información..." value={notes} onChange={e => setNotes(e.target.value)} rows={3} className="bk-input" style={{ ...inputStyle, height: 'auto', padding: '14px 18px', resize: 'none', lineHeight: 1.6, borderRadius: S.rS }} />
                  </Field>

                  {error && <ErrorBox msg={error} />}
                  <p style={{ textAlign: 'center', fontSize: 12, color: S.dim, lineHeight: 1.6 }}>Sin registro · Sin contraseña · Reserva directa</p>
                </div>
              </div>
            ) : (
              /* Group data forms */
              <div style={{ padding: '0 18px', display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ padding: '12px 16px', borderRadius: 12, background: S.bg, boxShadow: S.card }}>
                  <p style={{ fontSize: 12, color: S.sub }}>
                    {bookingType === 'separate' ? `Citas separadas · ${format(date!, "d 'de' MMMM", { locale: es })}` :
                     bookingType === 'same_staff' ? `Mismo profesional · ${groupOption?.type === 'parallel' ? 'Simultáneo' : `Espera máx. ${groupOption?.maxWaitMinutes} min`}` :
                     `Sistema asigna · ${groupOption?.type === 'parallel' ? 'Todos al mismo tiempo' : `Espera máx. ${groupOption?.maxWaitMinutes} min`}`}
                  </p>
                </div>

                {persons.map((p, i) => {
                  const assignedTime = bookingType === 'separate' ? perTimes[i] : groupOption?.assignments[i]?.time
                  return (
                    <div key={i} style={{ background: S.bg, borderRadius: S.r, boxShadow: S.card, overflow: 'hidden' }}>
                      <div style={{ background: '#0D0D0D', padding: '12px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{ width: 24, height: 24, borderRadius: '50%', background: a(ac, .2), display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <span style={{ fontSize: 11, fontWeight: 800, color: ac }}>{i + 1}</span>
                          </div>
                          <span style={{ fontSize: 13, fontWeight: 600, color: '#FFFFFF' }}>Persona {i + 1}</span>
                        </div>
                        {assignedTime && <span style={{ fontSize: 13, color: a(ac, .9) }}>{assignedTime} hrs</span>}
                      </div>
                      <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <Field label="Teléfono">
                          <input type="tel" placeholder="555-0000" value={p.phone} onChange={e => setPersons(prev => prev.map((x, j) => j === i ? { ...x, phone: e.target.value } : x))} className="bk-input" style={{ ...inputStyle, borderRadius: S.rS, background: S.page }} />
                        </Field>
                        <Field label="Nombre completo" required>
                          <input type="text" placeholder="Nombre" value={p.name} onChange={e => setPersons(prev => prev.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} className="bk-input" style={{ ...inputStyle, borderRadius: S.rS, background: S.page }} />
                        </Field>
                        <Field label="Correo" hint="opcional">
                          <input type="email" placeholder="correo@ejemplo.com" value={p.email} onChange={e => setPersons(prev => prev.map((x, j) => j === i ? { ...x, email: e.target.value } : x))} className="bk-input" style={{ ...inputStyle, borderRadius: S.rS, background: S.page }} />
                        </Field>
                      </div>
                    </div>
                  )
                })}

                {error && <ErrorBox msg={error} />}
              </div>
            )}
          </div>
        )}

        {/* ─── CONFIRMACIÓN ─── */}
        {result && date && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '72px 28px 48px', minHeight: 'calc(100dvh - 80px)' }}>
            <div style={{ width: 72, height: 72, borderRadius: '50%', marginBottom: 32, background: result.status === 'confirmada' ? '#ECFDF5' : '#FEF3C7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CheckCircle2 style={{ width: 36, height: 36, color: result.status === 'confirmada' ? '#10B981' : '#F59E0B' }} />
            </div>
            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: S.dim, marginBottom: 12 }}>
              {result.status === 'confirmada' ? 'Confirmado' : 'Solicitud enviada'}
            </p>
            <h1 style={{ fontSize: 36, fontWeight: 800, color: S.text, letterSpacing: '-.04em', lineHeight: 1.05, textAlign: 'center', marginBottom: 16 }}>
              {result.status === 'confirmada' ? 'Te esperamos.' : 'Recibimos tu solicitud.'}
            </h1>
            <p style={{ fontSize: 14, color: S.sub, textAlign: 'center', lineHeight: 1.7, maxWidth: 300, marginBottom: 40 }}>
              {result.status === 'confirmada'
                ? groupSize > 1
                  ? `${groupSize} citas el ${format(date, "d 'de' MMMM", { locale: es })} en ${tenant.name}.`
                  : `${format(date, "d 'de' MMMM", { locale: es })} a las ${perTimes[0]} en ${tenant.name}.`
                : `${tenant.name} revisará tu solicitud y te confirmará a la brevedad.`}
            </p>

            <div style={{ width: '100%', background: S.bg, borderRadius: S.r, boxShadow: S.card, overflow: 'hidden', marginBottom: 36 }}>
              <div style={{ height: 3, background: ac }} />
              <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <p style={{ fontSize: 15, fontWeight: 700, color: S.text, marginBottom: 3 }}>{perSvcs[0]?.name ?? 'Reserva grupal'}</p>
                    <p style={{ fontSize: 12, color: S.sub }}>{groupSize > 1 ? `${groupSize} personas` : `${perSvcs[0]?.duration_minutes} min`}</p>
                  </div>
                  {perSvcs[0]?.price && <p style={{ fontSize: 18, fontWeight: 800, color: S.text }}>${Number(perSvcs[0].price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}</p>}
                </div>
                <div style={{ height: 1, background: '#F0F0F0' }} />
                <div>
                  <p style={{ fontSize: 14, fontWeight: 600, color: S.text, textTransform: 'capitalize', marginBottom: 2 }}>{format(date, "EEEE d 'de' MMMM", { locale: es })}</p>
                  <p style={{ fontSize: 12, color: S.sub }}>
                    {groupSize === 1 ? `${perTimes[0]} hrs` : groupOption ? `Desde las ${groupOption.startTime} hrs` : perTimes.filter(Boolean).join(', ') + ' hrs'}
                  </p>
                </div>
              </div>
            </div>

            <button onClick={() => { setStep(1); setGS(1); setBT('individual'); setPerSvcs([null]); setPerTimes([null]); setPersons([{ name: '', phone: '', email: '' }]); setStaff(null); setDate(null); setGroupOpt(null); setName(''); setPhone(''); setEmail(''); setNotes(''); setResult(null); setPrefilled(false) }}
              style={{ fontSize: 14, fontWeight: 600, color: ac, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '-.01em', textDecoration: 'underline', textDecorationColor: a(ac, .3), textUnderlineOffset: 4 }}>
              Hacer otra reserva
            </button>
          </div>
        )}
      </div>

      {/* ═══════════ STICKY CTA ═══════════ */}
      {!result && (
        <div style={{ flexShrink: 0, background: 'rgba(248,248,247,.96)', backdropFilter: 'blur(24px)', WebkitBackdropFilter: 'blur(24px)', borderTop: '1px solid rgba(0,0,0,.05)', padding: `14px 18px max(22px,env(safe-area-inset-bottom))`, zIndex: 20 }}>
          <button onClick={handleNext} disabled={!canGo || isPending}
            style={{ width: '100%', height: 60, borderRadius: 18, border: 'none', cursor: canGo && !isPending ? 'pointer' : 'default', fontFamily: 'inherit', fontSize: 17, fontWeight: 700, letterSpacing: '-.02em', background: canGo ? ac : '#EBEBEB', color: canGo ? fgc : '#B0B0B0', boxShadow: canGo ? `0 12px 36px ${a(ac, .35)}` : 'none', transition: 'all .22s', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            {isPending ? <><Loader2 style={{ width: 18, height: 18, animation: 'bk-spin 1s linear infinite' }} /> Reservando...</> : step === 5 ? 'Confirmar reserva' : 'Continuar'}
          </button>
        </div>
      )}

      <style>{`
        .bk-input:focus { box-shadow: 0 0 0 2px ${ac} !important; outline: none; }
        @keyframes bk-spin { to { transform: rotate(360deg); } }
        * { -webkit-tap-highlight-color: transparent; box-sizing: border-box; }
        ::-webkit-scrollbar { display: none; }
      `}</style>
    </div>
  )
}

/* ── Sub-components ─────────────────────────────────────────── */
function Field({ label, hint, required, children }: { label: string; hint?: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: 11, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: '#C4C4C4', marginBottom: 8 }}>
        {label}
        {required && <span style={{ color: '#EF4444', marginLeft: 3 }}>*</span>}
        {hint && <span style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0, color: '#D4D4D4' }}> · {hint}</span>}
      </label>
      {children}
    </div>
  )
}

function ErrorBox({ msg }: { msg: string }) {
  return (
    <div style={{ display: 'flex', gap: 10, padding: '14px 16px', borderRadius: 12, background: '#FEF2F2', alignItems: 'flex-start' }}>
      <AlertCircle style={{ width: 15, height: 15, color: '#EF4444', flexShrink: 0, marginTop: 1 }} />
      <p style={{ fontSize: 13, color: '#DC2626', lineHeight: 1.4 }}>{msg}</p>
    </div>
  )
}

const inputStyle: React.CSSProperties = {
  width: '100%', height: 54, padding: '0 18px', background: '#FFFFFF',
  border: 'none', fontSize: 16, color: '#0A0A0A', fontFamily: 'inherit',
  boxShadow: '0 1px 4px rgba(0,0,0,.04), 0 4px 16px rgba(0,0,0,.06)',
  outline: 'none', transition: 'box-shadow .15s', WebkitAppearance: 'none',
}
