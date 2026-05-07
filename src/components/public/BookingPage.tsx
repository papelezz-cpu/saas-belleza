'use client'

import { useState, useTransition, useRef, useEffect } from 'react'
import { addDays, format, isSameDay, parseISO, isToday, startOfDay } from 'date-fns'
import { es } from 'date-fns/locale'
import { createPublicAppointment, lookupCustomerByPhone, createGroupBooking } from '@/lib/actions/bookings'
import { ChevronLeft, Loader2, CheckCircle2, AlertCircle, Shuffle, Mail, Users } from 'lucide-react'
import { findGroupSlots, type GroupSlotOption } from '@/lib/group-slots'

/* ── Types ─────────────────────────────────────────────────── */
type Tenant       = { id: string; name: string; brand_color: string; booking_mode: string; business_type: string; slug?: string | null; public_page_enabled?: boolean }
type Service      = { id: string; name: string; description: string | null; duration_minutes: number; price: number }
type ExistingAppt = { scheduled_at: string; service_id: string | null; staff_id: string | null }
type StaffMember  = { id: string; full_name: string; speciality: string | null }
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
function padTime(t: number) { return `${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}` }

/* ── Slot calc — respeta el horario del empleado ────────────── */
function slots(
  dur:       number,
  appts:     ExistingAppt[],
  date:      Date,
  svcs:      Service[],
  sid:       string | null,
  schedules: StaffSchedule[],
): string[] {
  const dow = date.getDay() // 0=Dom, 1=Lun ... 6=Sab

  let dayStart = 540   // 09:00 default
  let dayEnd   = 1140  // 19:00 default
  let breakStart: number | null = null
  let breakEnd:   number | null = null

  if (sid && sid !== 'auto') {
    const sched = schedules.find(s => s.staff_id === sid && s.day_of_week === dow)
    if (sched && !sched.is_working) return []
    if (sched) {
      dayStart = toMin(sched.start_time)
      dayEnd   = toMin(sched.end_time)
      if (sched.break_start && sched.break_end) {
        breakStart = toMin(sched.break_start)
        breakEnd   = toMin(sched.break_end)
      }
    }
  } else {
    const todayOk = schedules.filter(s => s.day_of_week === dow && s.is_working)
    if (todayOk.length > 0) {
      dayStart = Math.min(...todayOk.map(s => toMin(s.start_time)))
      dayEnd   = Math.max(...todayOk.map(s => toMin(s.end_time)))
    }
  }

  const busy = appts
    .filter(x => isSameDay(parseISO(x.scheduled_at), date) && (!sid || sid === 'auto' || x.staff_id === sid))
    .map(x => { const d = parseISO(x.scheduled_at), s = d.getHours()*60+d.getMinutes(); return { s, e: s+(svcs.find(v=>v.id===x.service_id)?.duration_minutes??30) } })

  const out: string[] = []
  for (let t = dayStart; t + dur <= dayEnd; t += 30) {
    if (busy.some(b => t < b.e && t + dur > b.s)) continue
    if (breakStart !== null && breakEnd !== null && t < breakEnd && t + dur > breakStart) continue
    out.push(padTime(t))
  }
  return out
}

/* ================================================================
   MAIN
   ================================================================ */
export function BookingPage({ tenant, services, existingAppointments, staff, staffServices, staffSchedules = [] }: Props) {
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
  const scrollRef               = useRef<HTMLDivElement>(null)

  /* ── Grupo ── */
  const [groupSize, setGroupSize]         = useState(1)
  const [groupOption, setGroupOption]     = useState<GroupSlotOption | null>(null)
  const [persons, setPersons]             = useState([{ name: '', phone: '', email: '' }])

  useEffect(() => {
    setPersons(prev =>
      groupSize <= prev.length
        ? prev.slice(0, groupSize)
        : [...prev, ...Array.from({ length: groupSize - prev.length }, () => ({ name: '', phone: '', email: '' }))]
    )
    if (groupSize > 1) { setStaff('auto'); setTime(null); setGroupOption(null) }
  }, [groupSize])

  /* Lookup por teléfono */
  async function handlePhoneBlur() {
    if (phone.replace(/\D/g, '').length < 7) return
    setLookingUp(true)
    try {
      const found = await lookupCustomerByPhone(tenant.id, phone)
      if (found) {
        setName(found.full_name)
        setEmail(found.email ?? '')
        setPrefilled(true)
      }
    } finally {
      setLookingUp(false)
    }
  }

  const ac     = tenant.brand_color || '#111827'
  const fgc    = fg(ac)
  const days   = Array.from({ length: 28 }, (_, i) => addDays(startOfDay(new Date()), i))
  const avail  = service ? staff.filter(s => staffServices.some(ss => ss.staff_id === s.id && ss.service_id === service.id)) : []
  const sid    = staffSel === 'auto' ? 'auto' : (staffSel as StaffMember | null)?.id ?? null
  const times  = service && date && groupSize === 1 ? slots(service.duration_minutes, existingAppointments, date, services, sid, staffSchedules) : []
  const groupOptions = service && date && groupSize > 1
    ? findGroupSlots(groupSize, service.duration_minutes, existingAppointments, date, services, avail.map(s => s.id), staffSchedules)
    : []

  useEffect(() => { scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' }) }, [step])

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

  const canGo = step === 2
    ? (groupSize > 1 || !!staffSel)
    : step === 3
    ? (groupSize > 1 ? !!(date && groupOption) : !!(date && time))
    : step === 4
    ? (groupSize > 1
        ? persons.every(p => p.name.trim().length > 1 || p.phone.replace(/\D/g, '').length >= 7)
        : (name.trim().length > 1 || phone.replace(/\D/g, '').length >= 7))
    : false

  /* ── Shared tokens ── */
  const S = {
    bg:   '#FFFFFF',
    page: '#F5F4F2',
    text: '#0A0A0A',
    sub:  '#6B7280',
    dim:  '#C4C4C4',
    card: '0 1px 4px rgba(0,0,0,.04), 0 4px 16px rgba(0,0,0,.06)',
    cardHover: '0 2px 8px rgba(0,0,0,.06), 0 8px 28px rgba(0,0,0,.10)',
    r:  22,
    rS: 16,
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, background: S.page,
      display: 'flex', flexDirection: 'column',
      fontFamily: '"Inter", -apple-system, BlinkMacSystemFont, system-ui, sans-serif',
      WebkitFontSmoothing: 'antialiased', overscrollBehavior: 'none',
    }}>

      {/* ═══════════ HEADER PREMIUM ═══════════ */}
      <header style={{
        flexShrink: 0,
        background: '#0D0D0D',
        zIndex: 20,
        position: 'relative',
        overflow: 'hidden',
      }}>
        {/* Glow de color de marca */}
        <div style={{
          position: 'absolute', top: -50, right: -50,
          width: 180, height: 180, borderRadius: '50%',
          background: `radial-gradient(circle, ${a(ac, .25)} 0%, transparent 70%)`,
          pointerEvents: 'none',
        }} />

        <div style={{
          padding: `max(16px, env(safe-area-inset-top)) 20px 20px`,
          position: 'relative',
        }}>
          {/* Fila superior: back + steps */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            {step > 1 && !result ? (
              <button onClick={() => setStep(s => (s - 1) as 1 | 2 | 3 | 4)}
                style={{
                  width: 34, height: 34, borderRadius: 10,
                  background: 'rgba(255,255,255,.08)', border: 'none',
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: '#FFFFFF',
                }}>
                <ChevronLeft style={{ width: 18, height: 18 }} />
              </button>
            ) : tenant.public_page_enabled && tenant.slug ? (
              <a href={`/${tenant.slug}`}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 5,
                  fontSize: 12, color: 'rgba(255,255,255,.5)',
                  textDecoration: 'none', fontWeight: 500,
                }}>
                <ChevronLeft style={{ width: 14, height: 14 }} />
                Volver
              </a>
            ) : (
              <div style={{ width: 34 }} />
            )}

            {!result && (
              <div style={{ display: 'flex', gap: 5 }}>
                {[1, 2, 3, 4].map(n => (
                  <div key={n} style={{
                    width: n === step ? 22 : 6, height: 6,
                    borderRadius: 999,
                    background: n === step ? ac : n < step ? a(ac, .5) : 'rgba(255,255,255,.15)',
                    transition: 'all .3s cubic-bezier(.4,0,.2,1)',
                  }} />
                ))}
              </div>
            )}
          </div>

          {/* Nombre del negocio */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 8, height: 8, borderRadius: '50%',
              background: ac, flexShrink: 0,
              boxShadow: `0 0 8px ${a(ac, .6)}`,
            }} />
            <p style={{
              fontSize: 13, fontWeight: 700, color: '#FFFFFF',
              letterSpacing: '-.01em',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              {tenant.name}
            </p>
          </div>

          {/* Etiqueta del paso actual */}
          {!result && (
            <p style={{ fontSize: 11, color: a(ac, .8), fontWeight: 600, letterSpacing: '.1em', textTransform: 'uppercase', marginTop: 6 }}>
              {step === 1 ? 'Selecciona un servicio' : step === 2 ? 'Elige tu profesional' : step === 3 ? 'Fecha y hora' : 'Tus datos'}
            </p>
          )}
        </div>
      </header>

      {/* ═══════════ CONTENT ═══════════ */}
      <div ref={scrollRef} style={{
        flex: 1, overflowY: 'auto', overflowX: 'hidden',
        WebkitOverflowScrolling: 'touch',
        paddingBottom: result ? 'max(40px,env(safe-area-inset-bottom))' : 112,
      }}>

        {/* ─── STEP 1: Servicio ─── */}
        {step === 1 && (
          <div>
            <div style={{ padding: '44px 26px 24px' }}>
              <p style={{ fontSize: 11, fontWeight: 600, letterSpacing: '.14em', textTransform: 'uppercase', color: a(ac, .7), marginBottom: 12 }}>
                Reserva una cita
              </p>
              <h1 style={{ fontSize: 40, fontWeight: 800, color: S.text, letterSpacing: '-.04em', lineHeight: 1.05 }}>
                ¿Qué servicio necesitas?
              </h1>
            </div>

            {/* Selector de grupo */}
            <div style={{ padding: '0 26px 28px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <Users style={{ width: 14, height: 14, color: S.sub }} />
                <p style={{ fontSize: 12, fontWeight: 600, color: S.sub }}>¿Cuántas personas?</p>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {[1, 2, 3, 4].map(n => (
                  <button key={n} onClick={() => setGroupSize(n)}
                    style={{
                      width: 52, height: 52, borderRadius: 14, border: 'none', cursor: 'pointer',
                      fontFamily: 'inherit', fontSize: 18, fontWeight: 800,
                      background: groupSize === n ? ac : S.bg,
                      color: groupSize === n ? fgc : S.text,
                      boxShadow: groupSize === n ? `0 4px 16px ${a(ac, .3)}` : S.card,
                      transition: 'all .18s',
                    }}
                  >
                    {n}
                  </button>
                ))}
              </div>
              {groupSize > 1 && (
                <p style={{ fontSize: 12, color: S.sub, marginTop: 10 }}>
                  El sistema buscará horarios donde puedan atenderse juntos o con la menor espera posible.
                </p>
              )}
            </div>

            <div style={{ padding: '0 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              {services.map(svc => (
                <button key={svc.id} className="bk-card"
                  onClick={() => { setSvc(svc); setStaff(null); setDate(null); setTime(null); setStep(2) }}
                  style={{
                    width: '100%', textAlign: 'left', border: 'none', cursor: 'pointer',
                    background: S.bg, borderRadius: S.r,
                    padding: '22px 24px', boxShadow: S.card, fontFamily: 'inherit',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 17, fontWeight: 700, color: S.text, letterSpacing: '-.025em', marginBottom: 5, lineHeight: 1.2 }}>
                        {svc.name}
                      </p>
                      <p style={{ fontSize: 13, color: S.dim, letterSpacing: '.01em' }}>
                        {svc.duration_minutes} min
                      </p>
                    </div>
                    <p style={{ fontSize: 22, fontWeight: 800, color: S.text, letterSpacing: '-.03em', flexShrink: 0, lineHeight: 1 }}>
                      ${Number(svc.price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}
                    </p>
                  </div>
                  {svc.description && (
                    <p style={{ fontSize: 13, color: S.sub, marginTop: 10, lineHeight: 1.5, borderTop: '1px solid #F3F4F6', paddingTop: 10 }}>
                      {svc.description}
                    </p>
                  )}
                </button>
              ))}

              {services.length === 0 && (
                <p style={{ textAlign: 'center', color: S.dim, padding: '64px 0', fontSize: 14 }}>
                  No hay servicios disponibles.
                </p>
              )}
            </div>
          </div>
        )}

        {/* ─── STEP 2: Profesional (grupo) ─── */}
        {step === 2 && service && groupSize > 1 && (
          <div>
            <div style={{ padding: '44px 26px 32px' }}>
              <p style={{ fontSize: 13, color: S.dim, letterSpacing: '.01em', marginBottom: 12 }}>
                {service.name} · {groupSize} personas
              </p>
              <h1 style={{ fontSize: 40, fontWeight: 800, color: S.text, letterSpacing: '-.04em', lineHeight: 1.05 }}>
                Asignación del equipo
              </h1>
            </div>
            <div style={{ padding: '0 18px' }}>
              <div style={{
                background: S.bg, borderRadius: S.r, padding: '24px',
                boxShadow: S.card, display: 'flex', alignItems: 'flex-start', gap: 16,
              }}>
                <div style={{
                  width: 48, height: 48, borderRadius: '50%', flexShrink: 0,
                  background: a(ac, .12), display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Users style={{ width: 20, height: 20, color: ac }} />
                </div>
                <div>
                  <p style={{ fontSize: 15, fontWeight: 700, color: S.text, marginBottom: 6 }}>
                    Asignación automática para {groupSize} personas
                  </p>
                  <p style={{ fontSize: 13, color: S.sub, lineHeight: 1.6 }}>
                    En el siguiente paso verás los horarios disponibles donde el grupo puede ser atendido al mismo tiempo o con la menor espera posible. El sistema asignará el mejor profesional para cada persona.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ─── STEP 2: Profesional (individual) ─── */}
        {step === 2 && service && groupSize === 1 && (
          <div>
            <div style={{ padding: '44px 26px 32px' }}>
              <p style={{ fontSize: 13, color: S.dim, letterSpacing: '.01em', marginBottom: 12 }}>
                {service.name} · ${Number(service.price).toLocaleString('es-MX', { minimumFractionDigits: 0 })} · {service.duration_minutes} min
              </p>
              <h1 style={{ fontSize: 40, fontWeight: 800, color: S.text, letterSpacing: '-.04em', lineHeight: 1.05 }}>
                ¿Con quién?
              </h1>
            </div>

            <div style={{ padding: '0 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              {/* Sin preferencia */}
              <button className="bk-card" onClick={() => { setStaff('auto'); setDate(null); setTime(null); setStep(3) }}
                style={{
                  width: '100%', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit',
                  background: staffSel === 'auto' ? a(ac, .05) : S.bg,
                  borderRadius: S.r, padding: '22px 24px', border: 'none',
                  boxShadow: staffSel === 'auto' ? `0 0 0 1.5px ${ac}, ${S.card}` : S.card,
                  transition: 'box-shadow .18s, background .18s',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
                  <div style={{
                    width: 56, height: 56, borderRadius: '50%', flexShrink: 0,
                    background: '#F3F4F6',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <Shuffle style={{ width: 22, height: 22, color: S.dim }} />
                  </div>
                  <div>
                    <p style={{ fontSize: 16, fontWeight: 700, color: S.text, letterSpacing: '-.02em', marginBottom: 3 }}>Sin preferencia</p>
                    <p style={{ fontSize: 13, color: S.sub }}>El profesional más disponible</p>
                  </div>
                </div>
              </button>

              {/* Staff members */}
              {avail.length > 0 && (
                <>
                  <div style={{ height: 1, background: '#F0F0F0', margin: '6px 4px' }} />
                  {avail.map(member => {
                    const [bg, fc] = pal(member.id)
                    const sel = staffSel !== 'auto' && (staffSel as StaffMember | null)?.id === member.id
                    return (
                      <button key={member.id} className="bk-card"
                        onClick={() => { setStaff(member); setDate(null); setTime(null); setStep(3) }}
                        style={{
                          width: '100%', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit',
                          background: sel ? a(ac, .05) : S.bg,
                          borderRadius: S.r, padding: '22px 24px', border: 'none',
                          boxShadow: sel ? `0 0 0 1.5px ${ac}, ${S.card}` : S.card,
                          transition: 'box-shadow .18s, background .18s',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
                          <div style={{
                            width: 56, height: 56, borderRadius: '50%', flexShrink: 0,
                            background: bg,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 19, fontWeight: 700, color: fc, letterSpacing: '-.02em',
                          }}>
                            {ini(member.full_name)}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ fontSize: 16, fontWeight: 700, color: S.text, letterSpacing: '-.02em', marginBottom: 3 }}>
                              {member.full_name}
                            </p>
                            <p style={{ fontSize: 13, color: S.sub }}>{member.speciality ?? 'Profesional'}</p>
                          </div>
                          {sel && (
                            <div style={{ width: 24, height: 24, borderRadius: '50%', background: ac, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                                <path d="M2 6l2.8 2.8L10 3" stroke={fgc} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            </div>
                          )}
                        </div>
                      </button>
                    )
                  })}
                </>
              )}
            </div>
          </div>
        )}

        {/* ─── STEP 3: Fecha y hora ─── */}
        {step === 3 && service && (
          <div>
            <div style={{ padding: '44px 26px 32px' }}>
              <p style={{ fontSize: 13, color: S.dim, letterSpacing: '.01em', marginBottom: 12 }}>
                {service.name}{groupSize > 1 ? ` · ${groupSize} personas` : (staffSel !== 'auto' && staffSel ? ` · ${(staffSel as StaffMember).full_name}` : '')}
              </p>
              <h1 style={{ fontSize: 40, fontWeight: 800, color: S.text, letterSpacing: '-.04em', lineHeight: 1.05 }}>
                Elige fecha y hora
              </h1>
            </div>

            {/* Date strip */}
            <div style={{ marginBottom: 32 }}>
              <div style={{
                display: 'flex', gap: 8, overflowX: 'auto', scrollbarWidth: 'none',
                padding: '4px 20px 8px', WebkitOverflowScrolling: 'touch',
              }}>
                {days.map(day => {
                  const active  = date ? isSameDay(day, date) : false
                  const todayF  = isToday(day)
                  return (
                    <button key={day.toISOString()} onClick={() => { setDate(day); setTime(null) }}
                      style={{
                        flexShrink: 0, width: 62, cursor: 'pointer', border: 'none',
                        display: 'flex', flexDirection: 'column', alignItems: 'center',
                        padding: '14px 8px 12px',
                        borderRadius: 18, fontFamily: 'inherit',
                        background: active ? ac : S.bg,
                        boxShadow: active ? `0 8px 24px ${a(ac, .3)}` : S.card,
                        transition: 'all .2s cubic-bezier(.4,0,.2,1)',
                      }}
                    >
                      <span style={{
                        fontSize: 10, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase',
                        color: active ? `${fgc}70` : todayF ? ac : S.dim, marginBottom: 6,
                      }}>
                        {todayF ? 'Hoy' : format(day, 'EEE', { locale: es })}
                      </span>
                      <span style={{
                        fontSize: 26, fontWeight: 800, lineHeight: 1,
                        color: active ? fgc : S.text,
                        letterSpacing: '-.04em', marginBottom: 4,
                      }}>
                        {format(day, 'd')}
                      </span>
                      <span style={{
                        fontSize: 10, textTransform: 'capitalize', fontWeight: 500,
                        color: active ? `${fgc}60` : S.dim,
                      }}>
                        {format(day, 'MMM', { locale: es })}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Group slot options */}
            {date && groupSize > 1 && (
              <div style={{ padding: '0 18px' }}>
                {groupOptions.length === 0 ? (
                  <div style={{ padding: '36px', textAlign: 'center', background: S.bg, borderRadius: S.r, boxShadow: S.card }}>
                    <p style={{ fontSize: 16, fontWeight: 600, color: S.sub, marginBottom: 6 }}>Sin opciones disponibles</p>
                    <p style={{ fontSize: 13, color: S.dim }}>No hay suficiente disponibilidad para {groupSize} personas este día. Prueba con otro día.</p>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {groupOptions.map(opt => {
                      const sel = groupOption?.key === opt.key
                      return (
                        <button key={opt.key} onClick={() => setGroupOption(opt)}
                          style={{
                            textAlign: 'left', border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                            background: sel ? a(ac, .06) : S.bg, borderRadius: S.rS,
                            padding: '16px 20px',
                            boxShadow: sel ? `0 0 0 1.5px ${ac}, ${S.card}` : S.card,
                            transition: 'all .18s',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: 5,
                              fontSize: 11, fontWeight: 700, letterSpacing: '.06em',
                              padding: '3px 10px', borderRadius: 999,
                              background: opt.type === 'parallel' ? '#ECFDF5' : '#FEF3C7',
                              color: opt.type === 'parallel' ? '#059669' : '#D97706',
                            }}>
                              {opt.type === 'parallel' ? '✦ Todos al mismo tiempo' : `⟳ Espera máx. ${opt.maxWaitMinutes} min`}
                            </span>
                            <span style={{ fontSize: 17, fontWeight: 800, color: sel ? ac : S.text, letterSpacing: '-.02em' }}>
                              {opt.startTime}
                            </span>
                          </div>
                          <p style={{ fontSize: 12, color: S.sub }}>
                            {opt.assignments.map((a, i) => `Persona ${i + 1}: ${a.time}`).join(' · ')}
                          </p>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Individual time slots */}
            {date && groupSize === 1 && (
              <div style={{ padding: '0 18px' }}>
                {times.length === 0 ? (
                  <div style={{
                    padding: '36px', textAlign: 'center',
                    background: S.bg, borderRadius: S.r, boxShadow: S.card,
                  }}>
                    <p style={{ fontSize: 16, fontWeight: 600, color: S.sub, marginBottom: 6 }}>Sin horarios disponibles</p>
                    <p style={{ fontSize: 13, color: S.dim }}>Prueba con otro día</p>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10 }}>
                    {times.map(t => {
                      const active = time === t
                      return (
                        <button key={t} onClick={() => setTime(t)}
                          style={{
                            height: 60, borderRadius: S.rS, border: 'none', cursor: 'pointer',
                            fontFamily: 'inherit', fontSize: 16, fontWeight: 700,
                            letterSpacing: '-.02em', fontVariantNumeric: 'tabular-nums',
                            background: active ? ac : S.bg,
                            color: active ? fgc : S.text,
                            boxShadow: active ? `0 8px 24px ${a(ac, .3)}` : S.card,
                            transition: 'all .18s cubic-bezier(.4,0,.2,1)',
                          }}
                        >
                          {t}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ─── STEP 4: Datos (grupo) ─── */}
        {step === 4 && service && date && groupSize > 1 && groupOption && !result && (
          <div>
            <div style={{ padding: '44px 26px 32px' }}>
              <p style={{ fontSize: 13, color: S.dim, letterSpacing: '.01em', marginBottom: 12 }}>
                {groupOption.type === 'parallel' ? 'Todos al mismo tiempo' : `Espera máx. ${groupOption.maxWaitMinutes} min`}
                {' · '}{format(date, "d 'de' MMMM", { locale: es })}
              </p>
              <h1 style={{ fontSize: 40, fontWeight: 800, color: S.text, letterSpacing: '-.04em', lineHeight: 1.05 }}>
                Datos del grupo
              </h1>
            </div>

            <div style={{ padding: '0 18px', display: 'flex', flexDirection: 'column', gap: 20 }}>
              {persons.map((p, i) => (
                <div key={i} style={{ background: S.bg, borderRadius: S.r, padding: '20px 22px', boxShadow: S.card }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                    <div style={{ width: 28, height: 28, borderRadius: '50%', background: a(ac, .12), display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <span style={{ fontSize: 13, fontWeight: 800, color: ac }}>{i + 1}</span>
                    </div>
                    <div>
                      <p style={{ fontSize: 13, fontWeight: 700, color: S.text }}>Persona {i + 1}</p>
                      <p style={{ fontSize: 11, color: S.dim }}>{groupOption.assignments[i]?.time} hrs</p>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <Field label="Teléfono">
                      <input type="tel" placeholder="555-0000"
                        value={p.phone}
                        onChange={e => setPersons(prev => prev.map((x, j) => j === i ? { ...x, phone: e.target.value } : x))}
                        className="bk-input" style={{ ...inputStyle(S.bg, S.card), borderRadius: S.rS, background: S.page }} />
                    </Field>
                    <Field label="Nombre completo" required>
                      <input type="text" placeholder="Nombre"
                        value={p.name}
                        onChange={e => setPersons(prev => prev.map((x, j) => j === i ? { ...x, name: e.target.value } : x))}
                        className="bk-input" style={{ ...inputStyle(S.bg, S.card), borderRadius: S.rS, background: S.page }} />
                    </Field>
                    <Field label="Correo" hint="opcional">
                      <input type="email" placeholder="correo@ejemplo.com"
                        value={p.email}
                        onChange={e => setPersons(prev => prev.map((x, j) => j === i ? { ...x, email: e.target.value } : x))}
                        className="bk-input" style={{ ...inputStyle(S.bg, S.card), borderRadius: S.rS, background: S.page }} />
                    </Field>
                  </div>
                </div>
              ))}

              {error && (
                <div style={{ display: 'flex', gap: 10, padding: '14px 16px', borderRadius: 12, background: '#FEF2F2', alignItems: 'flex-start' }}>
                  <AlertCircle style={{ width: 15, height: 15, color: '#EF4444', flexShrink: 0, marginTop: 1 }} />
                  <p style={{ fontSize: 13, color: '#DC2626', lineHeight: 1.4 }}>{error}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ─── STEP 4: Datos (individual) ─── */}
        {step === 4 && service && date && groupSize === 1 && time && !result && (
          <div>
            <div style={{ padding: '44px 26px 32px' }}>
              <p style={{ fontSize: 13, color: S.dim, letterSpacing: '.01em', marginBottom: 12, textTransform: 'capitalize' }}>
                {format(date, "EEEE d 'de' MMMM", { locale: es })} · {time}
              </p>
              <h1 style={{ fontSize: 40, fontWeight: 800, color: S.text, letterSpacing: '-.04em', lineHeight: 1.05 }}>
                Tus datos
              </h1>
            </div>

            {/* Booking summary card */}
            <div style={{ margin: '0 18px 28px' }}>
              <div style={{ background: S.bg, borderRadius: S.r, boxShadow: S.card, overflow: 'hidden' }}>
                <div style={{ height: 3, background: ac }} />
                <div style={{ padding: '20px 24px' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                    <div>
                      <p style={{ fontSize: 16, fontWeight: 700, color: S.text, letterSpacing: '-.02em', marginBottom: 4 }}>{service.name}</p>
                      <p style={{ fontSize: 13, color: S.sub }}>{service.duration_minutes} min{staffSel !== 'auto' && staffSel ? ` · ${(staffSel as StaffMember).full_name}` : ''}</p>
                    </div>
                    <p style={{ fontSize: 22, fontWeight: 800, color: S.text, letterSpacing: '-.03em', flexShrink: 0 }}>
                      ${Number(service.price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Fields */}
            <div style={{ padding: '0 18px', display: 'flex', flexDirection: 'column', gap: 16 }}>

              {/* 1. Telefono — primero para hacer el lookup */}
              <Field label="Telefono">
                <div style={{ position: 'relative' }}>
                  <input
                    type="tel"
                    placeholder="555-0000"
                    value={phone}
                    onChange={e => { setPhone(e.target.value); setPrefilled(false) }}
                    onBlur={handlePhoneBlur}
                    autoComplete="tel"
                    className="bk-input"
                    style={{ ...inputStyle(S.bg, S.card), borderRadius: S.rS }}
                  />
                  {lookingUp && (
                    <div style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)' }}>
                      <Loader2 style={{ width: 16, height: 16, color: S.dim, animation: 'bk-spin 1s linear infinite' }} />
                    </div>
                  )}
                </div>
              </Field>

              {/* Aviso de datos precargados */}
              {prefilled && (
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '11px 14px', borderRadius: 12,
                  background: `${ac}12`, border: `1px solid ${ac}30`,
                }}>
                  <CheckCircle2 style={{ width: 14, height: 14, color: ac, flexShrink: 0 }} />
                  <p style={{ fontSize: 13, color: ac, fontWeight: 500 }}>
                    Encontramos tu registro. Datos precargados.
                  </p>
                </div>
              )}

              {/* 2. Nombre */}
              <Field label="Nombre completo" required>
                <input type="text" placeholder="Tu nombre completo" value={name} onChange={e => setName(e.target.value)}
                  autoComplete="name" className="bk-input"
                  style={{ ...inputStyle(S.bg, S.card), borderRadius: S.rS }} />
              </Field>

              {/* 3. Email con nota de recordatorio */}
              <Field label="Correo electronico" hint="opcional">
                <input type="email" placeholder="tu@correo.com" value={email} onChange={e => setEmail(e.target.value)}
                  autoComplete="email" className="bk-input"
                  style={{ ...inputStyle(S.bg, S.card), borderRadius: S.rS }} />
                <div style={{
                  display: 'flex', alignItems: 'flex-start', gap: 8,
                  marginTop: 8, padding: '10px 12px', borderRadius: 10,
                  background: `${ac}08`,
                }}>
                  <Mail style={{ width: 13, height: 13, color: ac, flexShrink: 0, marginTop: 1 }} />
                  <p style={{ fontSize: 12, color: S.sub, lineHeight: 1.5 }}>
                    Si agregas tu correo, recibirás un recordatorio automático antes de tu cita.
                  </p>
                </div>
              </Field>

              {/* 4. Notas */}
              <Field label="Notas" hint="opcional">
                <textarea placeholder="Preferencias, alergias u otra informacion..." value={notes}
                  onChange={e => setNotes(e.target.value)} rows={3} className="bk-input"
                  style={{ ...inputStyle(S.bg, S.card), borderRadius: S.rS, height: 'auto', padding: '16px 20px', resize: 'none', lineHeight: 1.6 }} />
              </Field>

              {error && (
                <div style={{ display: 'flex', gap: 10, padding: '14px 16px', borderRadius: 12, background: '#FEF2F2', alignItems: 'flex-start' }}>
                  <AlertCircle style={{ width: 15, height: 15, color: '#EF4444', flexShrink: 0, marginTop: 1 }} />
                  <p style={{ fontSize: 13, color: '#DC2626', lineHeight: 1.4 }}>{error}</p>
                </div>
              )}

              <p style={{ textAlign: 'center', fontSize: 12, color: S.dim, lineHeight: 1.6, marginTop: 4 }}>
                Sin registro · Sin contraseña · Reserva directa
              </p>
            </div>
          </div>
        )}

        {/* ─── CONFIRMACIÓN ─── */}
        {result && service && date && (groupSize > 1 ? !!groupOption : !!time) && (
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            justifyContent: 'center', padding: '72px 28px 48px',
            minHeight: 'calc(100dvh - 80px)',
          }}>
            {/* Icon */}
            <div style={{
              width: 72, height: 72, borderRadius: '50%', marginBottom: 32,
              background: result.status === 'confirmada' ? '#ECFDF5' : '#FEF3C7',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <CheckCircle2 style={{ width: 36, height: 36, color: result.status === 'confirmada' ? '#10B981' : '#F59E0B' }} />
            </div>

            <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: S.dim, marginBottom: 12 }}>
              {result.status === 'confirmada' ? 'Confirmado' : 'Solicitud enviada'}
            </p>
            <h1 style={{ fontSize: 38, fontWeight: 800, color: S.text, letterSpacing: '-.04em', lineHeight: 1.05, textAlign: 'center', marginBottom: 16 }}>
              {result.status === 'confirmada' ? 'Te esperamos.' : 'Recibimos tu solicitud.'}
            </h1>
            <p style={{ fontSize: 14, color: S.sub, textAlign: 'center', lineHeight: 1.7, maxWidth: 300, marginBottom: 48 }}>
              {result.status === 'confirmada'
                ? groupSize > 1
                  ? `${groupSize} citas el ${format(date, "d 'de' MMMM", { locale: es })} en ${tenant.name}.`
                  : `${format(date, "d 'de' MMMM", { locale: es })} a las ${time} en ${tenant.name}.`
                : `${tenant.name} revisará tu solicitud y te confirmará a la brevedad.`}
            </p>

            {/* Summary */}
            <div style={{ width: '100%', background: S.bg, borderRadius: S.r, boxShadow: S.card, overflow: 'hidden', marginBottom: 40 }}>
              <div style={{ height: 3, background: ac }} />
              <div style={{ padding: '24px 26px', display: 'flex', flexDirection: 'column', gap: 18 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <p style={{ fontSize: 16, fontWeight: 700, color: S.text, letterSpacing: '-.02em', marginBottom: 3 }}>{service.name}</p>
                    <p style={{ fontSize: 13, color: S.sub }}>{service.duration_minutes} min</p>
                  </div>
                  <p style={{ fontSize: 20, fontWeight: 800, color: S.text, letterSpacing: '-.03em' }}>
                    ${Number(service.price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}
                  </p>
                </div>
                <div style={{ height: 1, background: '#F0F0F0' }} />
                <div>
                  <p style={{ fontSize: 15, fontWeight: 600, color: S.text, letterSpacing: '-.01em', textTransform: 'capitalize', marginBottom: 3 }}>
                    {format(date, "EEEE d 'de' MMMM", { locale: es })}
                  </p>
                  <p style={{ fontSize: 13, color: S.sub }}>{time} hrs</p>
                </div>
                {staffSel !== 'auto' && staffSel && (
                  <>
                    <div style={{ height: 1, background: '#F0F0F0' }} />
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{ width: 32, height: 32, borderRadius: '50%', ...(() => { const [bg, fc] = pal((staffSel as StaffMember).id); return { background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, color: fc, flexShrink: 0 } })() }}>
                        {ini((staffSel as StaffMember).full_name)}
                      </div>
                      <p style={{ fontSize: 14, color: S.sub }}>{(staffSel as StaffMember).full_name}</p>
                    </div>
                  </>
                )}
              </div>
            </div>

            <button
              onClick={() => { setStep(1); setSvc(null); setStaff(null); setDate(null); setTime(null); setName(''); setPhone(''); setEmail(''); setNotes(''); setResult(null); setPrefilled(false) }}
              style={{
                fontSize: 14, fontWeight: 600, color: ac, background: 'none',
                border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                letterSpacing: '-.01em', textDecoration: 'underline',
                textDecorationColor: a(ac, .3), textUnderlineOffset: 4,
              }}
            >
              Hacer otra reserva
            </button>
          </div>
        )}
      </div>

      {/* ═══════════ STICKY CTA ═══════════ */}
      {!result && step > 1 && (
        <div style={{
          flexShrink: 0,
          background: 'rgba(248,248,247,.96)',
          backdropFilter: 'blur(24px)',
          WebkitBackdropFilter: 'blur(24px)',
          borderTop: '1px solid rgba(0,0,0,.05)',
          padding: `14px 18px max(22px,env(safe-area-inset-bottom))`,
          zIndex: 20,
        }}>
          <button onClick={() => { if (step === 2 && canGo) setStep(3); else if (step === 3 && canGo) setStep(4); else if (step === 4 && canGo) submit() }}
            disabled={!canGo || isPending}
            style={{
              width: '100%', height: 60, borderRadius: 18, border: 'none', cursor: 'pointer',
              fontFamily: 'inherit', fontSize: 17, fontWeight: 700, letterSpacing: '-.02em',
              background: canGo ? ac : '#EBEBEB',
              color: canGo ? fgc : '#B0B0B0',
              boxShadow: canGo ? `0 12px 36px ${a(ac, .35)}` : 'none',
              transition: 'all .22s cubic-bezier(.4,0,.2,1)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            }}
          >
            {isPending
              ? <><Loader2 style={{ width: 18, height: 18, animation: 'bk-spin 1s linear infinite' }} /> Reservando...</>
              : step === 4 ? 'Confirmar reserva' : 'Continuar'
            }
          </button>
        </div>
      )}

      <style>{`
        .bk-back {
          width:38px; height:38px; border-radius:50%; background:#F3F4F6;
          border:none; cursor:pointer; display:flex; align-items:center;
          justify-content:center; flex-shrink:0; transition:background .12s;
          color:#374151;
        }
        .bk-back:active { background:#E5E7EB; transform:scale(.94); }
        .bk-card:active { transform:scale(.985); transition:transform .1s; }
        .bk-input:focus {
          box-shadow: 0 0 0 2px ${ac} !important;
          outline: none;
        }
        @keyframes bk-spin { to { transform:rotate(360deg); } }
        * { -webkit-tap-highlight-color:transparent; box-sizing:border-box; }
        ::-webkit-scrollbar { display:none; }
      `}</style>
    </div>
  )
}

/* ── Sub-components ─────────────────────────────────────────── */
function Field({ label, hint, required, children }: { label: string; hint?: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label style={{
        display: 'block', fontSize: 11, fontWeight: 700,
        letterSpacing: '.1em', textTransform: 'uppercase',
        color: '#C4C4C4', marginBottom: 8,
      }}>
        {label}
        {hint && <span style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0, color: '#D4D4D4' }}> · {hint}</span>}
      </label>
      {children}
    </div>
  )
}

function inputStyle(bg: string, shadow: string): React.CSSProperties {
  return {
    width: '100%', height: 56,
    padding: '0 20px',
    background: bg, border: 'none',
    fontSize: 16, color: '#0A0A0A',
    fontFamily: 'inherit',
    boxShadow: shadow,
    outline: 'none',
    transition: 'box-shadow .15s',
    WebkitAppearance: 'none',
  }
}
