'use client'

import { useState, useTransition, useRef, useEffect } from 'react'
import { addDays, format, isSameDay, parseISO, isToday, startOfDay } from 'date-fns'
import { es } from 'date-fns/locale'
import { createPublicAppointment, lookupCustomerByPhone, createGroupBooking } from '@/lib/actions/bookings'
import { ChevronLeft, Clock, CheckCircle2, AlertCircle, Shuffle, Loader2, Mail, ArrowLeft, Users } from 'lucide-react'
import { findGroupSlots, type GroupSlotOption } from '@/lib/group-slots'

/* ── Types ─────────────────────────────────────────────────── */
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

/* ── Helpers ────────────────────────────────────────────────── */
function toMin(t: string) { const [h, m] = t.split(':').map(Number); return h * 60 + m }
function padTime(t: number) { return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` }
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

/* ── Slot calculator ────────────────────────────────────────── */
function slots(dur: number, appts: ExistingAppt[], date: Date, svcs: Service[], sid: string | null, schedules: StaffSchedule[]): string[] {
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
    .filter(x => isSameDay(parseISO(x.scheduled_at), date) && (!sid || sid === 'auto' || x.staff_id === sid))
    .map(x => { const d = parseISO(x.scheduled_at), s = d.getHours() * 60 + d.getMinutes(); return { s, e: s + (svcs.find(v => v.id === x.service_id)?.duration_minutes ?? 30) } })

  const out: string[] = []
  for (let t = dayStart; t + dur <= dayEnd; t += 30) {
    if (busy.some(b => t < b.e && t + dur > b.s)) continue
    if (breakStart !== null && breakEnd !== null && t < breakEnd && t + dur > breakStart) continue
    out.push(padTime(t))
  }
  return out
}

const STEPS = ['Servicio', 'Profesional', 'Fecha y hora', 'Tus datos']

/* ── Shared input style ─────────────────────────────────────── */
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
  const [step, setStep]         = useState<1 | 2 | 3 | 4>(1)
  const [service, setSvc]       = useState<Service | null>(null)
  const [staffSel, setStaff]    = useState<StaffMember | 'auto' | null>(null)
  const [date, setDate]         = useState<Date | null>(null)
  const [time, setTime]         = useState<string | null>(null)
  const [name, setName]         = useState('')
  const [phone, setPhone]       = useState('')
  const [email, setEmail]       = useState('')
  const [notes, setNotes]       = useState('')
  const [result, setResult]     = useState<{ status: string } | null>(null)
  const [error, setError]       = useState<string | null>(null)
  const [isPending, start]      = useTransition()
  const [lookingUp, setLookingUp] = useState(false)
  const [prefilled, setPrefilled] = useState(false)
  const rightRef = useRef<HTMLDivElement>(null)

  /* ── Grupo ── */
  const [groupSize, setGroupSize]     = useState(1)
  const [groupOption, setGroupOption] = useState<GroupSlotOption | null>(null)
  const [persons, setPersons]         = useState([{ name: '', phone: '', email: '' }])

  useEffect(() => {
    setPersons(prev =>
      groupSize <= prev.length
        ? prev.slice(0, groupSize)
        : [...prev, ...Array.from({ length: groupSize - prev.length }, () => ({ name: '', phone: '', email: '' }))]
    )
    if (groupSize > 1) { setStaff('auto'); setTime(null); setGroupOption(null) }
  }, [groupSize])

  const ac   = tenant.brand_color || '#C6A15B'
  const fgc  = fg(ac)
  const days = Array.from({ length: 28 }, (_, i) => addDays(startOfDay(new Date()), i))
  const avail = service ? staff.filter(s => staffServices.some(ss => ss.staff_id === s.id && ss.service_id === service.id)) : []
  const sid   = staffSel === 'auto' ? 'auto' : (staffSel as StaffMember | null)?.id ?? null
  const times = service && date && groupSize === 1 ? slots(service.duration_minutes, existingAppointments, date, services, sid, staffSchedules) : []
  const groupOptions = service && date && groupSize > 1
    ? findGroupSlots(groupSize, service.duration_minutes, existingAppointments, date, services, avail.map(s => s.id), staffSchedules)
    : []

  useEffect(() => { rightRef.current?.scrollTo({ top: 0, behavior: 'smooth' }) }, [step])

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
    if (groupSize > 1) {
      if (!service || !date || !groupOption) return
      const fd = new FormData()
      fd.set('tenant_id',  tenant.id)
      fd.set('service_id', service.id)
      fd.set('group_id',   crypto.randomUUID())
      fd.set('persons', JSON.stringify(
        groupOption.assignments.map((a, i) => ({
          name:        persons[i]?.name  ?? '',
          phone:       persons[i]?.phone ?? '',
          email:       persons[i]?.email ?? '',
          staffId:     a.staffId,
          scheduledAt: (() => { const [h, m] = a.time.split(':').map(Number); return new Date(date!.getFullYear(), date!.getMonth(), date!.getDate(), h, m).toISOString() })(),
        }))
      ))
      start(async () => {
        const res = await createGroupBooking(fd)
        if (res.error) setError(res.error)
        else setResult({ status: res.status! })
      })
    } else {
      if (!service || !date || !time) return
      const fd = new FormData()
      fd.set('tenant_id', tenant.id); fd.set('service_id', service.id)
      fd.set('staff_id', sid ?? 'auto')
      const [h, m] = time!.split(':').map(Number)
      fd.set('scheduled_at', new Date(date!.getFullYear(), date!.getMonth(), date!.getDate(), h, m).toISOString())
      fd.set('name', name); fd.set('phone', phone); fd.set('email', email); fd.set('notes', notes)
      start(async () => {
        const res = await createPublicAppointment(fd)
        if (res.error) setError(res.error)
        else { setResult({ status: res.status! }); setStep(4) }
      })
    }
  }

  const canNext = step === 2
    ? (groupSize > 1 || !!staffSel)
    : step === 3
    ? (groupSize > 1 ? !!(date && groupOption) : !!(date && time))
    : step === 4
    ? (groupSize > 1
        ? persons.every(p => p.name.trim().length > 1 || p.phone.replace(/\D/g, '').length >= 7)
        : (name.trim().length > 1 || phone.replace(/\D/g, '').length >= 7))
    : false

  /* ── Panel izquierdo: resumen de selección ── */
  function SidePanel() {
    return (
      <div style={{
        width: 300, flexShrink: 0,
        background: '#0D0D0D',
        display: 'flex', flexDirection: 'column',
        position: 'relative', overflow: 'hidden',
      }}>
        {/* Glow */}
        <div style={{
          position: 'absolute', top: -80, right: -80,
          width: 280, height: 280, borderRadius: '50%',
          background: `radial-gradient(circle, ${a(ac, .18)} 0%, transparent 70%)`,
          pointerEvents: 'none',
        }} />
        <div style={{
          position: 'absolute', bottom: -60, left: -60,
          width: 200, height: 200, borderRadius: '50%',
          background: `radial-gradient(circle, ${a(ac, .08)} 0%, transparent 70%)`,
          pointerEvents: 'none',
        }} />

        <div style={{ padding: '36px 28px', flex: 1, display: 'flex', flexDirection: 'column', position: 'relative' }}>
          {/* Back link */}
          {tenant.slug && (
            <a href={`/${tenant.slug}`} style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              fontSize: 12, color: 'rgba(255,255,255,.4)', textDecoration: 'none',
              fontWeight: 500, marginBottom: 40, alignSelf: 'flex-start',
              transition: 'color .15s',
            }}>
              <ArrowLeft style={{ width: 13, height: 13 }} />
              Volver
            </a>
          )}

          {/* Business name */}
          <div style={{ marginBottom: 40 }}>
            <div style={{
              width: 10, height: 10, borderRadius: '50%', background: ac,
              boxShadow: `0 0 12px ${a(ac, .6)}`, marginBottom: 16,
            }} />
            <h1 style={{
              fontSize: 22, fontWeight: 700,
              fontFamily: '"Cormorant Garamond", Georgia, serif',
              color: '#FFFFFF', lineHeight: 1.2, marginBottom: 6,
            }}>
              {tenant.name}
            </h1>
            <p style={{ fontSize: 12, color: 'rgba(255,255,255,.35)', textTransform: 'uppercase', letterSpacing: '.1em' }}>
              {tenant.business_type}
            </p>
          </div>

          {/* Steps */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0, marginBottom: 40 }}>
            {STEPS.map((label, i) => {
              const n = i + 1
              const done = n < step || !!result
              const active = n === step && !result
              return (
                <div key={n} style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <div style={{
                      width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      background: done ? ac : active ? 'transparent' : 'transparent',
                      border: done ? 'none' : active ? `1.5px solid ${ac}` : '1.5px solid rgba(255,255,255,.15)',
                      transition: 'all .3s',
                    }}>
                      {done ? (
                        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                          <path d="M2 6l2.8 2.8L10 3" stroke={fg(ac)} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      ) : (
                        <span style={{ fontSize: 11, fontWeight: 700, color: active ? ac : 'rgba(255,255,255,.25)' }}>
                          {n}
                        </span>
                      )}
                    </div>
                    {n < 4 && (
                      <div style={{
                        width: 1, height: 28,
                        background: done ? a(ac, .4) : 'rgba(255,255,255,.08)',
                        transition: 'background .3s',
                      }} />
                    )}
                  </div>
                  <div style={{ paddingTop: 4, paddingBottom: n < 4 ? 28 : 0 }}>
                    <p style={{
                      fontSize: 13, fontWeight: active ? 600 : 400,
                      color: active ? '#FFFFFF' : done ? a(ac, .8) : 'rgba(255,255,255,.3)',
                      transition: 'all .3s',
                    }}>
                      {label}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Selection summary */}
          {!result && (service || (date && time)) && (
            <div style={{
              borderTop: '1px solid rgba(255,255,255,.08)',
              paddingTop: 24,
              display: 'flex', flexDirection: 'column', gap: 14,
            }}>
              {service && (
                <div>
                  <p style={{ fontSize: 10, letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,.3)', marginBottom: 5 }}>Servicio</p>
                  <p style={{ fontSize: 14, color: '#FFFFFF', fontWeight: 500 }}>{service.name}</p>
                  <p style={{ fontSize: 13, color: ac, fontWeight: 700, marginTop: 2 }}>
                    ${Number(service.price).toLocaleString('es-MX')}
                    <span style={{ fontSize: 11, color: 'rgba(255,255,255,.3)', fontWeight: 400 }}> · {service.duration_minutes} min</span>
                  </p>
                </div>
              )}
              {staffSel && staffSel !== 'auto' && (
                <div>
                  <p style={{ fontSize: 10, letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,.3)', marginBottom: 5 }}>Profesional</p>
                  <p style={{ fontSize: 14, color: '#FFFFFF', fontWeight: 500 }}>{(staffSel as StaffMember).full_name}</p>
                </div>
              )}
              {date && time && (
                <div>
                  <p style={{ fontSize: 10, letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,.3)', marginBottom: 5 }}>Fecha y hora</p>
                  <p style={{ fontSize: 14, color: '#FFFFFF', fontWeight: 500, textTransform: 'capitalize' }}>
                    {format(date, "d 'de' MMMM", { locale: es })}
                  </p>
                  <p style={{ fontSize: 13, color: a(ac, .8) }}>{time} hrs</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div style={{
      display: 'flex', height: '100dvh', overflow: 'hidden',
      fontFamily: '"Inter", -apple-system, system-ui, sans-serif',
      WebkitFontSmoothing: 'antialiased',
    }}>
      {/* ══ PANEL IZQUIERDO (solo desktop) ══ */}
      <div style={{ display: 'none' }} className="premium-side">
        <SidePanel />
      </div>

      {/* ══ PANEL DERECHO ══ */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: '#FAFAF8', minWidth: 0 }}>

        {/* Header mobile */}
        <div className="premium-mobile-header" style={{
          background: '#0D0D0D',
          padding: '16px 20px',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          flexShrink: 0,
          position: 'relative', overflow: 'hidden',
        }}>
          <div style={{
            position: 'absolute', top: -30, right: -30, width: 120, height: 120, borderRadius: '50%',
            background: `radial-gradient(circle, ${a(ac, .2)} 0%, transparent 70%)`,
            pointerEvents: 'none',
          }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {tenant.slug && (
              <a href={`/${tenant.slug}`} style={{
                width: 32, height: 32, borderRadius: 9,
                background: 'rgba(255,255,255,.08)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'rgba(255,255,255,.6)', textDecoration: 'none',
              }}>
                <ChevronLeft style={{ width: 16, height: 16 }} />
              </a>
            )}
            <div style={{ width: 7, height: 7, borderRadius: '50%', background: ac, boxShadow: `0 0 8px ${a(ac, .7)}` }} />
            <span style={{ fontSize: 14, fontWeight: 700, color: '#FFFFFF' }}>{tenant.name}</span>
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            {[1, 2, 3, 4].map(n => (
              <div key={n} style={{
                width: n === step ? 18 : 5, height: 5, borderRadius: 999,
                background: n === step ? ac : n < step ? a(ac, .5) : 'rgba(255,255,255,.15)',
                transition: 'all .3s',
              }} />
            ))}
          </div>
        </div>

        {/* Scrollable content */}
        <div ref={rightRef} style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', WebkitOverflowScrolling: 'touch' }}>

          {/* ─── STEP 1: Servicio ─── */}
          {step === 1 && !result && (
            <div style={{ maxWidth: 600, margin: '0 auto', padding: '48px 24px 120px' }}>
              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: a(ac, .8), marginBottom: 10 }}>
                Paso 1 de 4
              </p>
              <h2 style={{
                fontSize: 'clamp(26px, 4vw, 36px)', fontWeight: 700,
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                color: '#0D0D0D', marginBottom: 8, lineHeight: 1.15,
              }}>
                ¿Qué servicio deseas?
              </h2>
              <p style={{ fontSize: 14, color: '#9CA3AF', marginBottom: 28 }}>Selecciona el servicio para tu cita.</p>

              {/* Selector de grupo */}
              <div style={{ marginBottom: 32 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <Users style={{ width: 14, height: 14, color: '#9CA3AF' }} />
                  <p style={{ fontSize: 12, fontWeight: 600, color: '#6B7280' }}>¿Cuántas personas?</p>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  {[1, 2, 3, 4].map(n => (
                    <button key={n} onClick={() => setGroupSize(n)}
                      style={{
                        width: 52, height: 52, borderRadius: 12,
                        border: `1.5px solid ${groupSize === n ? ac : '#EDEBE6'}`,
                        cursor: 'pointer', fontFamily: 'inherit', fontSize: 17, fontWeight: 800,
                        background: groupSize === n ? '#0D0D0D' : '#FFFFFF',
                        color: groupSize === n ? '#FFFFFF' : '#0D0D0D',
                        boxShadow: groupSize === n ? `0 4px 16px rgba(0,0,0,.15), 0 0 0 1px ${a(ac,.4)}` : '0 1px 3px rgba(0,0,0,.06)',
                        transition: 'all .18s',
                        outlineOffset: 2,
                      }}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                {groupSize > 1 && (
                  <p style={{ fontSize: 12, color: '#9CA3AF', marginTop: 10, lineHeight: 1.5 }}>
                    Buscaremos horarios donde puedan ser atendidos al mismo tiempo o con la menor espera posible.
                  </p>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {services.map(svc => (
                  <button key={svc.id}
                    onClick={() => { setSvc(svc); setStaff(null); setDate(null); setTime(null); setStep(2) }}
                    style={{
                      textAlign: 'left', background: '#FFFFFF', border: '1px solid #EDEBE6',
                      borderRadius: 16, padding: '22px 24px', cursor: 'pointer',
                      fontFamily: 'inherit', transition: 'all .2s',
                      boxShadow: '0 1px 3px rgba(0,0,0,.04)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
                      <div style={{ flex: 1 }}>
                        <p style={{
                          fontSize: 18, fontWeight: 600,
                          fontFamily: '"Cormorant Garamond", Georgia, serif',
                          color: '#0D0D0D', marginBottom: 6, lineHeight: 1.2,
                        }}>
                          {svc.name}
                        </p>
                        {svc.description && (
                          <p style={{ fontSize: 13, color: '#9CA3AF', lineHeight: 1.5, marginBottom: 8 }}>{svc.description}</p>
                        )}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <Clock style={{ width: 12, height: 12, color: '#C4C4C4' }} />
                          <span style={{ fontSize: 12, color: '#9CA3AF' }}>{svc.duration_minutes} minutos</span>
                        </div>
                      </div>
                      <div style={{
                        fontSize: 22, fontWeight: 700, color: ac,
                        fontFamily: '"Cormorant Garamond", Georgia, serif',
                        flexShrink: 0, lineHeight: 1,
                      }}>
                        ${Number(svc.price).toLocaleString('es-MX')}
                      </div>
                    </div>
                  </button>
                ))}
                {services.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '60px 0', color: '#9CA3AF' }}>Sin servicios disponibles.</div>
                )}
              </div>
            </div>
          )}

          {/* ─── STEP 2: Grupo — asignación automática ─── */}
          {step === 2 && service && groupSize > 1 && !result && (
            <div style={{ maxWidth: 600, margin: '0 auto', padding: '48px 24px 120px' }}>
              <button onClick={() => setStep(1)} style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                fontSize: 12, color: '#9CA3AF', background: 'none', border: 'none',
                cursor: 'pointer', fontFamily: 'inherit', marginBottom: 24, padding: 0,
              }}>
                <ChevronLeft style={{ width: 14, height: 14 }} /> Volver
              </button>
              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: a(ac, .8), marginBottom: 10 }}>Paso 2 de 4</p>
              <h2 style={{
                fontSize: 'clamp(26px, 4vw, 36px)', fontWeight: 700,
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                color: '#0D0D0D', marginBottom: 32,
              }}>
                Asignación del equipo
              </h2>
              <div style={{
                background: '#FFFFFF', border: '1px solid #EDEBE6', borderRadius: 16,
                padding: '24px', display: 'flex', alignItems: 'flex-start', gap: 16,
              }}>
                <div style={{
                  width: 52, height: 52, borderRadius: '50%', flexShrink: 0,
                  background: a(ac, .1), display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Users style={{ width: 22, height: 22, color: ac }} />
                </div>
                <div>
                  <p style={{ fontSize: 16, fontWeight: 600, color: '#0D0D0D', marginBottom: 8, fontFamily: '"Cormorant Garamond", Georgia, serif' }}>
                    Asignación automática para {groupSize} personas
                  </p>
                  <p style={{ fontSize: 13, color: '#6B7280', lineHeight: 1.7 }}>
                    En el siguiente paso verás los horarios disponibles donde el grupo puede ser atendido al mismo tiempo o con la menor espera posible. El sistema asignará el mejor profesional para cada integrante.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ─── STEP 2: Profesional (individual) ─── */}
          {step === 2 && service && groupSize === 1 && !result && (
            <div style={{ maxWidth: 600, margin: '0 auto', padding: '48px 24px 120px' }}>
              <button onClick={() => setStep(1)} style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                fontSize: 12, color: '#9CA3AF', background: 'none', border: 'none',
                cursor: 'pointer', fontFamily: 'inherit', marginBottom: 24, padding: 0,
              }}>
                <ChevronLeft style={{ width: 14, height: 14 }} /> Volver
              </button>
              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: a(ac, .8), marginBottom: 10 }}>Paso 2 de 4</p>
              <h2 style={{
                fontSize: 'clamp(26px, 4vw, 36px)', fontWeight: 700,
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                color: '#0D0D0D', marginBottom: 8, lineHeight: 1.15,
              }}>
                Elige tu profesional
              </h2>
              <p style={{ fontSize: 14, color: '#9CA3AF', marginBottom: 36 }}>¿Con quién prefieres tu cita?</p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {/* Sin preferencia */}
                <button onClick={() => { setStaff('auto'); setDate(null); setTime(null); setStep(3) }}
                  style={{
                    textAlign: 'left', background: staffSel === 'auto' ? `${a(ac, .06)}` : '#FFFFFF',
                    border: `1px solid ${staffSel === 'auto' ? ac : '#EDEBE6'}`,
                    borderRadius: 14, padding: '18px 20px', cursor: 'pointer', fontFamily: 'inherit',
                    display: 'flex', alignItems: 'center', gap: 16, transition: 'all .18s',
                    boxShadow: staffSel === 'auto' ? `0 0 0 1px ${a(ac, .3)}` : '0 1px 3px rgba(0,0,0,.04)',
                  }}
                >
                  <div style={{
                    width: 48, height: 48, borderRadius: '50%',
                    background: '#F5F4F0',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                  }}>
                    <Shuffle style={{ width: 18, height: 18, color: '#9CA3AF' }} />
                  </div>
                  <div>
                    <p style={{ fontSize: 15, fontWeight: 600, color: '#0D0D0D', marginBottom: 3 }}>Sin preferencia</p>
                    <p style={{ fontSize: 13, color: '#9CA3AF' }}>El profesional más disponible</p>
                  </div>
                </button>

                {avail.map(member => {
                  const [bg, fc] = pal(member.id)
                  const sel = staffSel !== 'auto' && (staffSel as StaffMember | null)?.id === member.id
                  return (
                    <button key={member.id}
                      onClick={() => { setStaff(member); setDate(null); setTime(null); setStep(3) }}
                      style={{
                        textAlign: 'left', background: sel ? a(ac, .05) : '#FFFFFF',
                        border: `1px solid ${sel ? ac : '#EDEBE6'}`,
                        borderRadius: 14, padding: '18px 20px', cursor: 'pointer', fontFamily: 'inherit',
                        display: 'flex', alignItems: 'center', gap: 16, transition: 'all .18s',
                        boxShadow: sel ? `0 0 0 1px ${a(ac, .3)}` : '0 1px 3px rgba(0,0,0,.04)',
                      }}
                    >
                      <div style={{
                        width: 48, height: 48, borderRadius: '50%', flexShrink: 0,
                        background: bg, border: sel ? `2px solid ${ac}` : '2px solid transparent',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 16, fontWeight: 700, color: fc,
                        transition: 'border-color .18s',
                      }}>
                        {ini(member.full_name)}
                      </div>
                      <div style={{ flex: 1 }}>
                        <p style={{ fontSize: 15, fontWeight: 600, color: '#0D0D0D', marginBottom: 3 }}>{member.full_name}</p>
                        <p style={{ fontSize: 13, color: '#9CA3AF' }}>{member.speciality ?? 'Profesional'}</p>
                      </div>
                      {sel && (
                        <div style={{
                          width: 22, height: 22, borderRadius: '50%', background: ac,
                          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                        }}>
                          <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                            <path d="M1.5 5l2.5 2.5L8.5 2" stroke={fgc} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* ─── STEP 3: Fecha y hora ─── */}
          {step === 3 && service && !result && (
            <div style={{ maxWidth: 600, margin: '0 auto', padding: '48px 24px 120px' }}>
              <button onClick={() => setStep(2)} style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                fontSize: 12, color: '#9CA3AF', background: 'none', border: 'none',
                cursor: 'pointer', fontFamily: 'inherit', marginBottom: 24, padding: 0,
              }}>
                <ChevronLeft style={{ width: 14, height: 14 }} /> Volver
              </button>
              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: a(ac, .8), marginBottom: 10 }}>Paso 3 de 4</p>
              <h2 style={{
                fontSize: 'clamp(26px, 4vw, 36px)', fontWeight: 700,
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                color: '#0D0D0D', marginBottom: 8,
              }}>
                Selecciona fecha y hora
              </h2>
              <p style={{ fontSize: 14, color: '#9CA3AF', marginBottom: 36 }}>Elige el día y el horario que prefieras.</p>

              {/* Date strip */}
              <div style={{
                display: 'flex', gap: 8, overflowX: 'auto', scrollbarWidth: 'none',
                paddingBottom: 4, marginBottom: 32, WebkitOverflowScrolling: 'touch',
              }}>
                {days.map(day => {
                  const active = date ? isSameDay(day, date) : false
                  const today  = isToday(day)
                  return (
                    <button key={day.toISOString()} onClick={() => { setDate(day); setTime(null) }}
                      style={{
                        flexShrink: 0, width: 64, border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                        background: active ? '#0D0D0D' : '#FFFFFF',
                        borderRadius: 14, padding: '14px 8px 12px',
                        boxShadow: active ? `0 4px 20px rgba(0,0,0,.2)` : '0 1px 3px rgba(0,0,0,.06)',
                        display: 'flex', flexDirection: 'column', alignItems: 'center',
                        transition: 'all .2s',
                        outline: active ? `2px solid ${ac}` : today ? `1.5px solid ${a(ac, .4)}` : 'none',
                        outlineOffset: active ? 2 : 0,
                      }}
                    >
                      <span style={{
                        fontSize: 10, fontWeight: 700, letterSpacing: '.06em',
                        textTransform: 'uppercase', marginBottom: 6,
                        color: active ? a(ac, .9) : today ? ac : '#C4C4C4',
                      }}>
                        {today ? 'Hoy' : format(day, 'EEE', { locale: es })}
                      </span>
                      <span style={{
                        fontSize: 24, fontWeight: 800, lineHeight: 1,
                        color: active ? '#FFFFFF' : '#0D0D0D',
                        fontFamily: '"Cormorant Garamond", Georgia, serif',
                        marginBottom: 4,
                      }}>
                        {format(day, 'd')}
                      </span>
                      <span style={{
                        fontSize: 10, textTransform: 'capitalize',
                        color: active ? 'rgba(255,255,255,.5)' : '#C4C4C4',
                      }}>
                        {format(day, 'MMM', { locale: es })}
                      </span>
                    </button>
                  )
                })}
              </div>

              {/* Group slot options */}
              {date && groupSize > 1 && (
                groupOptions.length === 0 ? (
                  <div style={{ background: '#FFFFFF', borderRadius: 16, padding: '40px 24px', textAlign: 'center', border: '1px solid #EDEBE6' }}>
                    <p style={{ fontSize: 15, fontWeight: 600, color: '#6B7280', marginBottom: 6 }}>Sin opciones disponibles</p>
                    <p style={{ fontSize: 13, color: '#9CA3AF' }}>No hay disponibilidad para {groupSize} personas este día. Prueba con otro día.</p>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {groupOptions.map(opt => {
                      const sel = groupOption?.key === opt.key
                      return (
                        <button key={opt.key} onClick={() => setGroupOption(opt)}
                          style={{
                            textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit',
                            background: sel ? '#0D0D0D' : '#FFFFFF',
                            border: `1.5px solid ${sel ? ac : '#EDEBE6'}`,
                            borderRadius: 14, padding: '18px 20px', transition: 'all .18s',
                            boxShadow: sel ? `0 4px 20px rgba(0,0,0,.15), 0 0 0 1px ${a(ac,.3)}` : '0 1px 3px rgba(0,0,0,.04)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: 5,
                              fontSize: 11, fontWeight: 700, letterSpacing: '.06em', padding: '3px 10px', borderRadius: 999,
                              background: opt.type === 'parallel' ? (sel ? a(ac,.2) : '#ECFDF5') : (sel ? 'rgba(255,255,255,.1)' : '#FEF3C7'),
                              color: opt.type === 'parallel' ? (sel ? ac : '#059669') : (sel ? '#FCD34D' : '#D97706'),
                            }}>
                              {opt.type === 'parallel' ? '✦ Todos al mismo tiempo' : `⟳ Espera máx. ${opt.maxWaitMinutes} min`}
                            </span>
                            <span style={{
                              fontSize: 18, fontWeight: 700, color: sel ? '#FFFFFF' : '#0D0D0D',
                              fontFamily: '"Cormorant Garamond", Georgia, serif',
                            }}>
                              {opt.startTime}
                            </span>
                          </div>
                          <p style={{ fontSize: 12, color: sel ? 'rgba(255,255,255,.5)' : '#9CA3AF' }}>
                            {opt.assignments.map((a, i) => `Persona ${i + 1}: ${a.time}`).join(' · ')}
                          </p>
                        </button>
                      )
                    })}
                  </div>
                )
              )}

              {/* Individual time slots */}
              {date && groupSize === 1 && (
                times.length === 0 ? (
                  <div style={{
                    background: '#FFFFFF', borderRadius: 16, padding: '40px 24px',
                    textAlign: 'center', border: '1px solid #EDEBE6',
                  }}>
                    <p style={{ fontSize: 16, fontWeight: 600, color: '#6B7280', marginBottom: 6 }}>Sin horarios disponibles</p>
                    <p style={{ fontSize: 13, color: '#9CA3AF' }}>Prueba con otro día</p>
                  </div>
                ) : (
                  <div>
                    <p style={{ fontSize: 12, color: '#9CA3AF', marginBottom: 14, fontWeight: 500 }}>Horarios disponibles</p>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                      {times.map(t => {
                        const active = time === t
                        return (
                          <button key={t} onClick={() => setTime(t)}
                            style={{
                              height: 52, border: `1px solid ${active ? ac : '#EDEBE6'}`,
                              borderRadius: 12, cursor: 'pointer', fontFamily: 'inherit',
                              fontSize: 14, fontWeight: 700, fontVariantNumeric: 'tabular-nums',
                              background: active ? '#0D0D0D' : '#FFFFFF',
                              color: active ? '#FFFFFF' : '#0D0D0D',
                              boxShadow: active ? `0 4px 16px rgba(0,0,0,.15), 0 0 0 1px ${ac}` : '0 1px 3px rgba(0,0,0,.04)',
                              transition: 'all .18s',
                            }}
                          >
                            {t}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              )}
            </div>
          )}

          {/* ─── STEP 4: Datos (grupo) ─── */}
          {step === 4 && service && date && groupSize > 1 && groupOption && !result && (
            <div style={{ maxWidth: 600, margin: '0 auto', padding: '48px 24px 120px' }}>
              <button onClick={() => setStep(3)} style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                fontSize: 12, color: '#9CA3AF', background: 'none', border: 'none',
                cursor: 'pointer', fontFamily: 'inherit', marginBottom: 24, padding: 0,
              }}>
                <ChevronLeft style={{ width: 14, height: 14 }} /> Volver
              </button>
              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: a(ac, .8), marginBottom: 10 }}>Paso 4 de 4</p>
              <h2 style={{
                fontSize: 'clamp(26px, 4vw, 36px)', fontWeight: 700,
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                color: '#0D0D0D', marginBottom: 8,
              }}>
                Datos del grupo
              </h2>
              <p style={{ fontSize: 14, color: '#9CA3AF', marginBottom: 36 }}>
                {groupOption.type === 'parallel' ? 'Todos al mismo tiempo' : `Espera máx. ${groupOption.maxWaitMinutes} min`}
                {' · '}{format(date, "d 'de' MMMM", { locale: es })}
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {persons.map((p, i) => (
                  <div key={i} style={{ background: '#FFFFFF', border: '1px solid #EDEBE6', borderRadius: 16, overflow: 'hidden' }}>
                    <div style={{ background: '#0D0D0D', padding: '12px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 24, height: 24, borderRadius: '50%', background: a(ac, .2), border: `1px solid ${a(ac,.4)}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <span style={{ fontSize: 11, fontWeight: 800, color: ac }}>{i + 1}</span>
                        </div>
                        <span style={{ fontSize: 13, fontWeight: 600, color: '#FFFFFF', fontFamily: '"Cormorant Garamond", Georgia, serif' }}>
                          Persona {i + 1}
                        </span>
                      </div>
                      <span style={{ fontSize: 13, color: a(ac, .8) }}>{groupOption.assignments[i]?.time} hrs</span>
                    </div>
                    <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                      <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#6B7280', marginBottom: 8, letterSpacing: '.04em' }}>Teléfono</label>
                        <input type="tel" placeholder="555-0000" value={p.phone}
                          onChange={e => setPersons(prev => prev.map((x, j) => j === i ? { ...x, phone: e.target.value } : x))}
                          style={inp} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#6B7280', marginBottom: 8, letterSpacing: '.04em' }}>
                          Nombre completo <span style={{ color: ac }}>*</span>
                        </label>
                        <input type="text" placeholder="Nombre" value={p.name}
                          onChange={e => setPersons(prev => prev.map((x, j) => j === i ? { ...x, name: e.target.value } : x))}
                          style={inp} />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#6B7280', marginBottom: 8, letterSpacing: '.04em' }}>
                          Correo <span style={{ color: '#9CA3AF', fontWeight: 400 }}>(opcional)</span>
                        </label>
                        <input type="email" placeholder="correo@ejemplo.com" value={p.email}
                          onChange={e => setPersons(prev => prev.map((x, j) => j === i ? { ...x, email: e.target.value } : x))}
                          style={inp} />
                      </div>
                    </div>
                  </div>
                ))}

                {error && (
                  <div style={{ display: 'flex', gap: 10, padding: '12px 16px', borderRadius: 12, background: '#FEF2F2', border: '1px solid #FECACA', alignItems: 'flex-start' }}>
                    <AlertCircle style={{ width: 14, height: 14, color: '#EF4444', flexShrink: 0, marginTop: 1 }} />
                    <p style={{ fontSize: 13, color: '#DC2626', lineHeight: 1.4 }}>{error}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ─── STEP 4: Datos (individual) ─── */}
          {step === 4 && service && date && groupSize === 1 && time && !result && (
            <div style={{ maxWidth: 600, margin: '0 auto', padding: '48px 24px 120px' }}>
              <button onClick={() => setStep(3)} style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                fontSize: 12, color: '#9CA3AF', background: 'none', border: 'none',
                cursor: 'pointer', fontFamily: 'inherit', marginBottom: 24, padding: 0,
              }}>
                <ChevronLeft style={{ width: 14, height: 14 }} /> Volver
              </button>
              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: a(ac, .8), marginBottom: 10 }}>Paso 4 de 4</p>
              <h2 style={{
                fontSize: 'clamp(26px, 4vw, 36px)', fontWeight: 700,
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                color: '#0D0D0D', marginBottom: 8,
              }}>
                Tus datos
              </h2>
              <p style={{ fontSize: 14, color: '#9CA3AF', marginBottom: 36 }}>Casi listo. Solo necesitamos un poco más de información.</p>

              {/* Summary card */}
              <div style={{
                background: '#0D0D0D', borderRadius: 16, padding: '20px 22px',
                marginBottom: 32, position: 'relative', overflow: 'hidden',
              }}>
                <div style={{
                  position: 'absolute', top: -20, right: -20, width: 100, height: 100, borderRadius: '50%',
                  background: `radial-gradient(circle, ${a(ac, .2)} 0%, transparent 70%)`, pointerEvents: 'none',
                }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 12 }}>
                  <div>
                    <p style={{ fontSize: 16, fontWeight: 600, color: '#FFFFFF', marginBottom: 4, fontFamily: '"Cormorant Garamond", Georgia, serif' }}>
                      {service.name}
                    </p>
                    <p style={{ fontSize: 12, color: 'rgba(255,255,255,.4)' }}>
                      {service.duration_minutes} min
                      {staffSel !== 'auto' && staffSel ? ` · ${(staffSel as StaffMember).full_name}` : ''}
                    </p>
                  </div>
                  <p style={{ fontSize: 20, fontWeight: 700, color: ac, flexShrink: 0, fontFamily: '"Cormorant Garamond", Georgia, serif' }}>
                    ${Number(service.price).toLocaleString('es-MX')}
                  </p>
                </div>
                <div style={{ height: 1, background: 'rgba(255,255,255,.08)', marginBottom: 12 }} />
                <p style={{ fontSize: 13, color: 'rgba(255,255,255,.6)', textTransform: 'capitalize' }}>
                  {format(date, "EEEE d 'de' MMMM", { locale: es })} · {time} hrs
                </p>
              </div>

              {/* Fields */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#6B7280', marginBottom: 8, letterSpacing: '.04em' }}>
                    Teléfono
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input type="tel" placeholder="555-0000" value={phone}
                      onChange={e => { setPhone(e.target.value); setPrefilled(false) }}
                      onBlur={handlePhoneBlur} autoComplete="tel"
                      style={inp} />
                    {lookingUp && (
                      <div style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)' }}>
                        <Loader2 style={{ width: 15, height: 15, color: '#C4C4C4', animation: 'spin 1s linear infinite' }} />
                      </div>
                    )}
                  </div>
                  {prefilled && (
                    <div style={{
                      display: 'flex', alignItems: 'center', gap: 8, marginTop: 8,
                      padding: '10px 14px', borderRadius: 10,
                      background: a(ac, .08), border: `1px solid ${a(ac, .2)}`,
                    }}>
                      <CheckCircle2 style={{ width: 13, height: 13, color: ac, flexShrink: 0 }} />
                      <p style={{ fontSize: 12, color: ac, fontWeight: 500 }}>Datos precargados desde tu registro anterior.</p>
                    </div>
                  )}
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#6B7280', marginBottom: 8, letterSpacing: '.04em' }}>
                    Nombre completo <span style={{ color: ac }}>*</span>
                  </label>
                  <input type="text" placeholder="Tu nombre completo" value={name}
                    onChange={e => setName(e.target.value)} autoComplete="name" style={inp} />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#6B7280', marginBottom: 8, letterSpacing: '.04em' }}>
                    Correo electrónico <span style={{ color: '#9CA3AF', fontWeight: 400 }}>(opcional)</span>
                  </label>
                  <input type="email" placeholder="tu@correo.com" value={email}
                    onChange={e => setEmail(e.target.value)} autoComplete="email" style={inp} />
                  <div style={{
                    display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 8,
                    padding: '10px 12px', borderRadius: 10, background: a(ac, .06),
                  }}>
                    <Mail style={{ width: 12, height: 12, color: ac, flexShrink: 0, marginTop: 1 }} />
                    <p style={{ fontSize: 12, color: '#6B7280', lineHeight: 1.5 }}>
                      Agrega tu correo para recibir un recordatorio automático antes de tu cita.
                    </p>
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#6B7280', marginBottom: 8, letterSpacing: '.04em' }}>
                    Notas <span style={{ color: '#9CA3AF', fontWeight: 400 }}>(opcional)</span>
                  </label>
                  <textarea placeholder="Preferencias o información adicional..." value={notes}
                    onChange={e => setNotes(e.target.value)} rows={3}
                    style={{ ...inp, height: 'auto', padding: '14px 16px', resize: 'none', lineHeight: 1.6 }} />
                </div>

                {error && (
                  <div style={{
                    display: 'flex', gap: 10, padding: '12px 16px', borderRadius: 12,
                    background: '#FEF2F2', border: '1px solid #FECACA', alignItems: 'flex-start',
                  }}>
                    <AlertCircle style={{ width: 14, height: 14, color: '#EF4444', flexShrink: 0, marginTop: 1 }} />
                    <p style={{ fontSize: 13, color: '#DC2626', lineHeight: 1.4 }}>{error}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ─── CONFIRMACIÓN ─── */}
          {result && service && date && time && (
            <div style={{
              maxWidth: 520, margin: '0 auto', padding: '80px 24px 60px',
              display: 'flex', flexDirection: 'column', alignItems: 'center',
            }}>
              <div style={{
                width: 80, height: 80, borderRadius: '50%', marginBottom: 28,
                background: result.status === 'confirmada' ? '#ECFDF5' : '#FEF3C7',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: result.status === 'confirmada' ? '0 0 0 12px rgba(16,185,129,.08)' : '0 0 0 12px rgba(245,158,11,.08)',
              }}>
                <CheckCircle2 style={{ width: 38, height: 38, color: result.status === 'confirmada' ? '#10B981' : '#F59E0B' }} />
              </div>

              <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: '#9CA3AF', marginBottom: 10 }}>
                {result.status === 'confirmada' ? 'Confirmado' : 'Solicitud enviada'}
              </p>
              <h2 style={{
                fontSize: 'clamp(28px, 5vw, 42px)', fontWeight: 700,
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                color: '#0D0D0D', textAlign: 'center', marginBottom: 12, lineHeight: 1.1,
              }}>
                {result.status === 'confirmada' ? 'Te esperamos.' : 'Recibimos tu solicitud.'}
              </h2>
              <p style={{ fontSize: 15, color: '#6B7280', textAlign: 'center', lineHeight: 1.7, marginBottom: 40 }}>
                {result.status === 'confirmada'
                  ? `${format(date, "d 'de' MMMM", { locale: es })} a las ${time} en ${tenant.name}.`
                  : `${tenant.name} revisará tu solicitud y te confirmará a la brevedad.`}
              </p>

              <div style={{
                width: '100%', background: '#0D0D0D', borderRadius: 18, overflow: 'hidden',
                position: 'relative',
              }}>
                <div style={{ height: 3, background: ac }} />
                <div style={{ padding: '24px 26px', display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <p style={{ fontSize: 17, fontWeight: 600, color: '#FFFFFF', fontFamily: '"Cormorant Garamond", Georgia, serif', marginBottom: 4 }}>
                        {service.name}
                      </p>
                      <p style={{ fontSize: 13, color: 'rgba(255,255,255,.4)' }}>{service.duration_minutes} min</p>
                    </div>
                    <p style={{ fontSize: 20, fontWeight: 700, color: ac, fontFamily: '"Cormorant Garamond", Georgia, serif' }}>
                      ${Number(service.price).toLocaleString('es-MX')}
                    </p>
                  </div>
                  <div style={{ height: 1, background: 'rgba(255,255,255,.08)' }} />
                  <div>
                    <p style={{ fontSize: 14, fontWeight: 600, color: '#FFFFFF', textTransform: 'capitalize', marginBottom: 3 }}>
                      {format(date, "EEEE d 'de' MMMM", { locale: es })}
                    </p>
                    <p style={{ fontSize: 13, color: 'rgba(255,255,255,.4)' }}>{time} hrs</p>
                  </div>
                </div>
              </div>

              {tenant.slug && (
                <a href={`/${tenant.slug}`} style={{
                  marginTop: 28, fontSize: 13, color: '#9CA3AF', textDecoration: 'none', fontWeight: 500,
                }}>
                  ← Volver al inicio
                </a>
              )}
            </div>
          )}
        </div>

        {/* ══ FOOTER / CTA ══ */}
        {!result && (step === 2 || step === 3 || step === 4) && (
          <div style={{
            flexShrink: 0, padding: '16px 24px',
            background: '#FFFFFF', borderTop: '1px solid #EDEBE6',
            display: 'flex', justifyContent: 'flex-end',
          }}>
            {step === 4 ? (
              <button onClick={submit} disabled={!canNext || isPending}
                style={{
                  height: 52, padding: '0 36px', borderRadius: 14, border: 'none',
                  background: canNext && !isPending ? '#0D0D0D' : '#E5E7EB',
                  color: canNext && !isPending ? '#FFFFFF' : '#9CA3AF',
                  fontSize: 15, fontWeight: 700, cursor: canNext && !isPending ? 'pointer' : 'not-allowed',
                  fontFamily: 'inherit', transition: 'all .2s',
                  boxShadow: canNext && !isPending ? '0 4px 20px rgba(0,0,0,.15)' : 'none',
                  outline: canNext && !isPending ? `2px solid ${a(ac, .4)}` : 'none',
                  outlineOffset: 2,
                }}
              >
                {isPending ? 'Confirmando...' : 'Confirmar cita'}
              </button>
            ) : (
              <button onClick={() => setStep(s => (s + 1) as 1 | 2 | 3 | 4)} disabled={!canNext}
                style={{
                  height: 52, padding: '0 36px', borderRadius: 14, border: 'none',
                  background: canNext ? '#0D0D0D' : '#E5E7EB',
                  color: canNext ? '#FFFFFF' : '#9CA3AF',
                  fontSize: 15, fontWeight: 700, cursor: canNext ? 'pointer' : 'not-allowed',
                  fontFamily: 'inherit', transition: 'all .2s',
                  boxShadow: canNext ? '0 4px 20px rgba(0,0,0,.15)' : 'none',
                }}
              >
                Continuar
              </button>
            )}
          </div>
        )}
      </div>

      {/* CSS: mostrar panel lateral en desktop */}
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
