'use client'

import { useState, useTransition, useRef, useEffect } from 'react'
import { addDays, format, isSameDay, parseISO, isToday, startOfDay } from 'date-fns'
import { es } from 'date-fns/locale'
import { createPublicAppointment } from '@/lib/actions/bookings'
import { ChevronLeft, CheckCircle2, AlertCircle, Loader2, Scissors, Shuffle } from 'lucide-react'

/* ── Types ────────────────────────────────────────────────────── */
type Tenant       = { id: string; name: string; brand_color: string; booking_mode: string; business_type: string }
type Service      = { id: string; name: string; description: string | null; duration_minutes: number; price: number }
type ExistingAppt = { scheduled_at: string; service_id: string | null; staff_id: string | null }
type StaffMember  = { id: string; full_name: string; speciality: string | null }
type StaffService = { staff_id: string; service_id: string }

interface Props {
  tenant: Tenant; services: Service[]
  existingAppointments: ExistingAppt[]
  staff: StaffMember[]; staffServices: StaffService[]
}

/* ── Color helpers ────────────────────────────────────────────── */
function hexToRgb(hex: string): [number, number, number] {
  const m = hex.replace('#', '').match(/^([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i)
  if (!m) return [124, 58, 237]
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)]
}
function rgba(hex: string, a: number) {
  const [r, g, b] = hexToRgb(hex)
  return `rgba(${r},${g},${b},${a})`
}
function fgFor(hex: string) {
  const [r, g, b] = hexToRgb(hex).map(c => { const n = c / 255; return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4) })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.35 ? '#111827' : '#ffffff'
}

/* ── Staff avatar palette ─────────────────────────────────────── */
const PALETTE: [string, string][] = [
  ['#EDE9FE', '#6D28D9'], ['#DBEAFE', '#1D4ED8'], ['#D1FAE5', '#065F46'],
  ['#FEF3C7', '#92400E'], ['#FCE7F3', '#9D174D'], ['#F1F5F9', '#334155'],
]
function avatarColors(id: string): [string, string] {
  let h = 0; for (const c of id) h = c.charCodeAt(0) + ((h << 5) - h)
  return PALETTE[Math.abs(h) % PALETTE.length]
}
function initials(name: string) {
  return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase()
}

/* ── Slot generator ───────────────────────────────────────────── */
function getSlots(duration: number, appts: ExistingAppt[], date: Date, svcs: Service[], staffId: string | null): string[] {
  const busy = appts
    .filter(a => isSameDay(parseISO(a.scheduled_at), date) && (!staffId || staffId === 'auto' || a.staff_id === staffId))
    .map(a => {
      const d = parseISO(a.scheduled_at), s = d.getHours() * 60 + d.getMinutes()
      return { s, e: s + (svcs.find(x => x.id === a.service_id)?.duration_minutes ?? 30) }
    })
  const out: string[] = []
  for (let t = 540; t + duration <= 1140; t += 30)
    if (!busy.some(b => t < b.e && t + duration > b.s))
      out.push(`${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`)
  return out
}

/* ================================================================
   COMPONENT
   ================================================================ */
export function BookingPage({ tenant, services, existingAppointments, staff, staffServices }: Props) {
  const [step, setStep]         = useState<1 | 2 | 3 | 4>(1)
  const [service, setService]   = useState<Service | null>(null)
  const [staffSel, setStaffSel] = useState<StaffMember | 'auto' | null>(null)
  const [date, setDate]         = useState<Date | null>(null)
  const [time, setTime]         = useState<string | null>(null)
  const [name, setName]         = useState('')
  const [phone, setPhone]       = useState('')
  const [notes, setNotes]       = useState('')
  const [result, setResult]     = useState<{ status: string } | null>(null)
  const [error, setError]       = useState<string | null>(null)
  const [isPending, start]      = useTransition()
  const contentRef              = useRef<HTMLDivElement>(null)
  const dateRef                 = useRef<HTMLDivElement>(null)

  const accent   = tenant.brand_color ?? '#7c3aed'
  const fg       = fgFor(accent)
  const days     = Array.from({ length: 28 }, (_, i) => addDays(startOfDay(new Date()), i))
  const avail    = service ? staff.filter(s => staffServices.some(ss => ss.staff_id === s.id && ss.service_id === service.id)) : []
  const staffId  = staffSel === 'auto' ? 'auto' : staffSel?.id ?? null
  const slots    = service && date ? getSlots(service.duration_minutes, existingAppointments, date, services, staffId) : []

  useEffect(() => { contentRef.current?.scrollTo({ top: 0 }) }, [step])

  function go(s: 1 | 2 | 3 | 4) { setStep(s) }

  async function submit() {
    if (!service || !date || !time || !name.trim()) return
    setError(null)
    const fd = new FormData()
    fd.set('tenant_id', tenant.id); fd.set('service_id', service.id)
    fd.set('staff_id', staffId ?? 'auto'); fd.set('date', format(date, 'yyyy-MM-dd'))
    fd.set('time', time); fd.set('name', name); fd.set('phone', phone); fd.set('notes', notes)
    start(async () => {
      const res = await createPublicAppointment(fd)
      if (res.error) setError(res.error)
      else { setResult({ status: res.status! }); setStep(4) }
    })
  }

  const ctaEnabled = step === 2 ? !!staffSel : step === 3 ? !!(date && time) : step === 4 ? name.trim().length > 1 : false
  const ctaLabel   = isPending ? 'Reservando...' : step === 2 ? 'Continuar' : step === 3 ? 'Continuar' : 'Confirmar reserva'

  function handleCta() {
    if (step === 2 && ctaEnabled) go(3)
    else if (step === 3 && ctaEnabled) go(4)
    else if (step === 4 && ctaEnabled) submit()
  }

  /* shared style tokens */
  const T = {
    bg:        '#FAFAFA',
    surface:   '#FFFFFF',
    text:      '#111827',
    sub:       '#6B7280',
    muted:     '#9CA3AF',
    faint:     '#D1D5DB',
    shadow:    '0 2px 16px rgba(0,0,0,.06)',
    shadowMd:  '0 4px 28px rgba(0,0,0,.09)',
    radius:    20,
    radiusSm:  14,
  }

  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: T.bg,
      display: 'flex', flexDirection: 'column',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Inter", system-ui, sans-serif',
      WebkitFontSmoothing: 'antialiased',
      overscrollBehavior: 'none',
    }}>

      {/* ── Header ──────────────────────────────────────────── */}
      <header style={{
        flexShrink: 0, background: T.surface,
        borderBottom: '1px solid rgba(0,0,0,.05)', zIndex: 10,
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 14,
          padding: '16px 22px',
          paddingTop: 'max(16px, env(safe-area-inset-top))',
        }}>
          {/* Back / Logo */}
          {step > 1 && !result ? (
            <button onClick={() => go((step - 1) as 1 | 2 | 3 | 4)} className="bk-back">
              <ChevronLeft style={{ width: 18, height: 18, color: '#374151' }} />
            </button>
          ) : (
            <div style={{
              width: 36, height: 36, borderRadius: 10, flexShrink: 0,
              background: rgba(accent, .10),
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Scissors style={{ width: 15, height: 15, color: accent }} />
            </div>
          )}

          {/* Business name */}
          <p style={{
            flex: 1, fontSize: 16, fontWeight: 700, color: T.text,
            letterSpacing: '-.015em', overflow: 'hidden',
            textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>
            {tenant.name}
          </p>

          {/* Step pill */}
          {!result && (
            <span style={{
              fontSize: 11, fontWeight: 600, color: accent,
              background: rgba(accent, .08),
              padding: '4px 10px', borderRadius: 999,
              letterSpacing: '.02em', flexShrink: 0,
            }}>
              {step} / 4
            </span>
          )}
        </div>

        {/* Progress bar */}
        {!result && (
          <div style={{ height: 2, background: rgba(accent, .10) }}>
            <div style={{
              height: '100%', background: accent,
              width: `${((step - 1) / 3) * 100}%`,
              transition: 'width .5s cubic-bezier(.4,0,.2,1)',
              borderRadius: '0 999px 999px 0',
            }} />
          </div>
        )}
      </header>

      {/* ── Scrollable content ──────────────────────────────── */}
      <div ref={contentRef} style={{
        flex: 1, overflowY: 'auto', overflowX: 'hidden',
        WebkitOverflowScrolling: 'touch',
        paddingBottom: result ? 'max(32px,env(safe-area-inset-bottom))' : 104,
      }}>

        {/* ── STEP 1: Servicio ── */}
        {step === 1 && (
          <div style={{ paddingTop: 36 }}>
            <div style={{ padding: '0 24px', marginBottom: 28 }}>
              <h1 style={{
                fontFamily: 'Georgia, "Times New Roman", serif',
                fontSize: 28, fontWeight: 700, color: T.text,
                letterSpacing: '-.03em', lineHeight: 1.1, marginBottom: 8,
              }}>
                Elige un servicio
              </h1>
              <p style={{ fontSize: 14, color: T.sub, lineHeight: 1.5 }}>
                Selecciona el servicio que deseas reservar
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '0 18px' }}>
              {services.map(svc => (
                <button key={svc.id} className="bk-card"
                  onClick={() => { setService(svc); setStaffSel(null); setDate(null); setTime(null); go(2) }}
                  style={{
                    width: '100%', textAlign: 'left', border: 'none', cursor: 'pointer',
                    background: T.surface, borderRadius: T.radius,
                    padding: '22px 22px', boxShadow: T.shadow, fontFamily: 'inherit',
                  }}
                >
                  <div style={{ marginBottom: 14 }}>
                    <p style={{ fontSize: 17, fontWeight: 700, color: T.text, letterSpacing: '-.02em', marginBottom: 4 }}>
                      {svc.name}
                    </p>
                    {svc.description && (
                      <p style={{ fontSize: 13, color: T.muted, lineHeight: 1.4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {svc.description}
                      </p>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: 13, color: T.muted }}>
                      {svc.duration_minutes} min
                    </span>
                    <span style={{ fontSize: 20, fontWeight: 800, color: T.text, letterSpacing: '-.025em' }}>
                      ${Number(svc.price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}
                    </span>
                  </div>
                </button>
              ))}
              {services.length === 0 && (
                <p style={{ textAlign: 'center', color: T.muted, padding: '48px 0', fontSize: 14 }}>
                  No hay servicios disponibles.
                </p>
              )}
            </div>
          </div>
        )}

        {/* ── STEP 2: Profesional ── */}
        {step === 2 && service && (
          <div style={{ paddingTop: 36 }}>
            <div style={{ padding: '0 24px', marginBottom: 28 }}>
              <h1 style={{
                fontFamily: 'Georgia, "Times New Roman", serif',
                fontSize: 28, fontWeight: 700, color: T.text,
                letterSpacing: '-.03em', lineHeight: 1.1, marginBottom: 8,
              }}>
                Elige un profesional
              </h1>
              <p style={{ fontSize: 14, color: T.sub }}>{service.name}</p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '0 18px' }}>
              {/* Sin preferencia */}
              <button className="bk-card" onClick={() => { setStaffSel('auto'); setDate(null); setTime(null); go(3) }}
                style={{
                  width: '100%', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit',
                  background: staffSel === 'auto' ? rgba(accent, .06) : T.surface,
                  borderRadius: T.radius, padding: '20px 22px', border: 'none',
                  boxShadow: staffSel === 'auto' ? `0 0 0 1.5px ${accent}, ${T.shadow}` : T.shadow,
                  transition: 'box-shadow .15s, background .15s',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <div style={{
                    width: 56, height: 56, borderRadius: '50%', flexShrink: 0,
                    background: '#F3F4F6',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <Shuffle style={{ width: 20, height: 20, color: T.muted }} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <p style={{ fontSize: 16, fontWeight: 700, color: T.text, letterSpacing: '-.01em', marginBottom: 3 }}>
                      Sin preferencia
                    </p>
                    <p style={{ fontSize: 13, color: T.muted, lineHeight: 1.4 }}>
                      El profesional mas disponible
                    </p>
                  </div>
                  {staffSel === 'auto' && (
                    <div style={{ width: 22, height: 22, borderRadius: '50%', background: accent, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <CheckCircle2 style={{ width: 13, height: 13, color: fg }} />
                    </div>
                  )}
                </div>
              </button>

              {/* Staff list */}
              {avail.length > 0 && (
                <>
                  <p style={{ fontSize: 11, fontWeight: 600, letterSpacing: '.1em', textTransform: 'uppercase', color: T.faint, padding: '6px 4px 0' }}>
                    O elige especificamente
                  </p>
                  {avail.map(member => {
                    const [bg, fc] = avatarColors(member.id)
                    const sel = staffSel !== 'auto' && (staffSel as StaffMember)?.id === member.id
                    return (
                      <button key={member.id} className="bk-card"
                        onClick={() => { setStaffSel(member); setDate(null); setTime(null); go(3) }}
                        style={{
                          width: '100%', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit',
                          background: sel ? rgba(accent, .06) : T.surface,
                          borderRadius: T.radius, padding: '20px 22px', border: 'none',
                          boxShadow: sel ? `0 0 0 1.5px ${accent}, ${T.shadow}` : T.shadow,
                          transition: 'box-shadow .15s, background .15s',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                          <div style={{
                            width: 56, height: 56, borderRadius: '50%', flexShrink: 0,
                            background: bg,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 18, fontWeight: 700, color: fc,
                            letterSpacing: '-.01em',
                          }}>
                            {initials(member.full_name)}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ fontSize: 16, fontWeight: 700, color: T.text, letterSpacing: '-.01em', marginBottom: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {member.full_name}
                            </p>
                            <p style={{ fontSize: 13, color: T.muted }}>
                              {member.speciality ?? 'Profesional'}
                            </p>
                          </div>
                          {sel && (
                            <div style={{ width: 22, height: 22, borderRadius: '50%', background: accent, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                              <CheckCircle2 style={{ width: 13, height: 13, color: fg }} />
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

        {/* ── STEP 3: Fecha y hora ── */}
        {step === 3 && service && (
          <div style={{ paddingTop: 36 }}>
            <div style={{ padding: '0 24px', marginBottom: 28 }}>
              <h1 style={{
                fontFamily: 'Georgia, "Times New Roman", serif',
                fontSize: 28, fontWeight: 700, color: T.text,
                letterSpacing: '-.03em', lineHeight: 1.1, marginBottom: 8,
              }}>
                Elige fecha y hora
              </h1>
              <p style={{ fontSize: 14, color: T.sub }}>
                {service.name}{staffSel !== 'auto' && staffSel ? ` · ${(staffSel as StaffMember).full_name}` : ''}
              </p>
            </div>

            {/* Date strip */}
            <div style={{ marginBottom: 32 }}>
              <div
                ref={dateRef}
                style={{
                  display: 'flex', gap: 10,
                  overflowX: 'auto', scrollbarWidth: 'none',
                  padding: '4px 24px 12px',
                  WebkitOverflowScrolling: 'touch',
                }}
              >
                {days.map(day => {
                  const active = date && isSameDay(day, date)
                  const today  = isToday(day)
                  return (
                    <button key={day.toISOString()} onClick={() => { setDate(day); setTime(null) }}
                      style={{
                        flexShrink: 0, width: 64,
                        display: 'flex', flexDirection: 'column', alignItems: 'center',
                        padding: '16px 8px 14px',
                        borderRadius: 18, border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                        background: active ? accent : T.surface,
                        boxShadow: active ? `0 8px 24px ${rgba(accent, .28)}` : T.shadow,
                        transition: 'all .18s cubic-bezier(.4,0,.2,1)',
                      }}
                    >
                      <span style={{
                        fontSize: 10, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase',
                        color: active ? `${fg}80` : today ? accent : T.faint,
                        marginBottom: 6,
                      }}>
                        {today ? 'Hoy' : format(day, 'EEE', { locale: es })}
                      </span>
                      <span style={{
                        fontSize: 24, fontWeight: 800, lineHeight: 1,
                        color: active ? fg : T.text,
                        letterSpacing: '-.03em', marginBottom: 4,
                      }}>
                        {format(day, 'd')}
                      </span>
                      <span style={{
                        fontSize: 10, fontWeight: 500, textTransform: 'capitalize',
                        color: active ? `${fg}70` : T.faint,
                      }}>
                        {format(day, 'MMM', { locale: es })}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Time slots */}
            {date && (
              <div style={{ padding: '0 24px' }}>
                {slots.length === 0 ? (
                  <div style={{
                    padding: '36px 24px', textAlign: 'center',
                    background: T.surface, borderRadius: T.radius,
                    boxShadow: T.shadow,
                  }}>
                    <p style={{ fontSize: 15, fontWeight: 500, color: T.muted }}>Sin horarios disponibles</p>
                    <p style={{ fontSize: 13, color: T.faint, marginTop: 4 }}>Elige otro dia</p>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10 }}>
                    {slots.map(slot => {
                      const active = time === slot
                      return (
                        <button key={slot} onClick={() => setTime(slot)}
                          style={{
                            height: 56, borderRadius: T.radiusSm, border: 'none', cursor: 'pointer',
                            fontFamily: 'inherit', fontSize: 15, fontWeight: 700,
                            letterSpacing: '-.01em', fontVariantNumeric: 'tabular-nums',
                            background: active ? accent : T.surface,
                            color: active ? fg : T.text,
                            boxShadow: active ? `0 8px 24px ${rgba(accent, .28)}` : T.shadow,
                            transition: 'all .15s cubic-bezier(.4,0,.2,1)',
                          }}
                        >
                          {slot}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── STEP 4: Datos ── */}
        {step === 4 && service && date && time && !result && (
          <div style={{ paddingTop: 36 }}>
            <div style={{ padding: '0 24px', marginBottom: 28 }}>
              <h1 style={{
                fontFamily: 'Georgia, "Times New Roman", serif',
                fontSize: 28, fontWeight: 700, color: T.text,
                letterSpacing: '-.03em', lineHeight: 1.1, marginBottom: 8,
              }}>
                Tus datos
              </h1>
              <p style={{ fontSize: 14, color: T.sub }}>Solo necesitamos tu nombre para reservar</p>
            </div>

            {/* Resumen */}
            <div style={{ margin: '0 18px 24px' }}>
              <div style={{
                background: T.surface, borderRadius: T.radius,
                boxShadow: T.shadow, overflow: 'hidden',
              }}>
                <div style={{ height: 3, background: accent }} />
                <div style={{ padding: '20px 22px' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
                    <div>
                      <p style={{ fontSize: 16, fontWeight: 700, color: T.text, letterSpacing: '-.01em', marginBottom: 3 }}>
                        {service.name}
                      </p>
                      <p style={{ fontSize: 13, color: T.muted, textTransform: 'capitalize' }}>
                        {format(date, "EEEE d 'de' MMM", { locale: es })} · {time}
                      </p>
                    </div>
                    <p style={{ fontSize: 20, fontWeight: 800, color: T.text, letterSpacing: '-.025em' }}>
                      ${Number(service.price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}
                    </p>
                  </div>
                  {staffSel !== 'auto' && staffSel && (() => {
                    const [bg, fc] = avatarColors((staffSel as StaffMember).id)
                    return (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 12, borderTop: `1px solid ${T.faint}30` }}>
                        <div style={{ width: 26, height: 26, borderRadius: '50%', background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: 700, color: fc, flexShrink: 0 }}>
                          {initials((staffSel as StaffMember).full_name)}
                        </div>
                        <p style={{ fontSize: 13, color: T.sub }}>{(staffSel as StaffMember).full_name}</p>
                      </div>
                    )
                  })()}
                </div>
              </div>
            </div>

            {/* Formulario */}
            <div style={{ padding: '0 18px', display: 'flex', flexDirection: 'column', gap: 14 }}>
              {[
                { label: 'Nombre completo', key: 'name', value: name, onChange: setName, type: 'text', placeholder: 'Tu nombre', required: true, auto: 'name' },
                { label: 'Telefono', key: 'phone', value: phone, onChange: setPhone, type: 'tel', placeholder: '555-0000', required: false, auto: 'tel' },
              ].map(({ label, key, value, onChange, type, placeholder, required, auto }) => (
                <div key={key}>
                  <label style={{
                    display: 'block', fontSize: 11, fontWeight: 700,
                    letterSpacing: '.1em', textTransform: 'uppercase',
                    color: T.faint, marginBottom: 8,
                  }}>
                    {label}{!required && <span style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}> · opcional</span>}
                  </label>
                  <input
                    type={type} placeholder={placeholder} value={value}
                    onChange={e => onChange(e.target.value)}
                    autoComplete={auto}
                    className="bk-input"
                    style={{
                      width: '100%', height: 54,
                      padding: '0 18px',
                      background: T.surface, border: 'none',
                      borderRadius: T.radiusSm,
                      fontSize: 16, color: T.text, fontFamily: 'inherit',
                      boxShadow: T.shadow, outline: 'none',
                    }}
                  />
                </div>
              ))}

              {/* Notas */}
              <div>
                <label style={{
                  display: 'block', fontSize: 11, fontWeight: 700,
                  letterSpacing: '.1em', textTransform: 'uppercase',
                  color: T.faint, marginBottom: 8,
                }}>
                  Notas <span style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>· opcional</span>
                </label>
                <textarea
                  placeholder="Preferencias, alergias u otra informacion..." value={notes}
                  onChange={e => setNotes(e.target.value)} rows={3}
                  className="bk-input"
                  style={{
                    width: '100%', padding: '16px 18px',
                    background: T.surface, border: 'none',
                    borderRadius: T.radiusSm,
                    fontSize: 15, color: T.text, fontFamily: 'inherit',
                    boxShadow: T.shadow, outline: 'none',
                    resize: 'none', lineHeight: 1.55,
                  }}
                />
              </div>

              {error && (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '14px 16px', borderRadius: 12, background: '#FEF2F2' }}>
                  <AlertCircle style={{ width: 15, height: 15, color: '#EF4444', flexShrink: 0, marginTop: 1 }} />
                  <p style={{ fontSize: 13, color: '#DC2626', lineHeight: 1.4 }}>{error}</p>
                </div>
              )}

              <p style={{ fontSize: 12, color: T.faint, textAlign: 'center', marginTop: 2, lineHeight: 1.5 }}>
                No necesitas crear una cuenta para reservar
              </p>
            </div>
          </div>
        )}

        {/* ── CONFIRMACION ── */}
        {result && service && date && time && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '56px 24px 40px', minHeight: '80vh', justifyContent: 'center' }}>
            {/* Icon */}
            <div style={{
              width: 80, height: 80, borderRadius: '50%', marginBottom: 28,
              background: result.status === 'confirmada' ? '#ECFDF5' : '#FEF3C7',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <CheckCircle2 style={{ width: 40, height: 40, color: result.status === 'confirmada' ? '#10B981' : '#F59E0B' }} />
            </div>

            <h1 style={{
              fontFamily: 'Georgia, "Times New Roman", serif',
              fontSize: 28, fontWeight: 700, color: T.text,
              letterSpacing: '-.025em', marginBottom: 12, textAlign: 'center',
            }}>
              {result.status === 'confirmada' ? 'Cita confirmada' : 'Solicitud enviada'}
            </h1>
            <p style={{ fontSize: 14, color: T.sub, lineHeight: 1.65, textAlign: 'center', maxWidth: 280, marginBottom: 36 }}>
              {result.status === 'confirmada'
                ? `Te esperamos en ${tenant.name} el ${format(date, "d 'de' MMMM", { locale: es })} a las ${time}.`
                : `Tu solicitud fue recibida. ${tenant.name} la revisara y te confirmara pronto.`}
            </p>

            {/* Summary */}
            <div style={{ width: '100%', background: T.surface, borderRadius: T.radius, boxShadow: T.shadowMd, overflow: 'hidden', marginBottom: 36 }}>
              <div style={{ height: 3, background: accent }} />
              <div style={{ padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <p style={{ fontSize: 16, fontWeight: 700, color: T.text, letterSpacing: '-.01em', marginBottom: 2 }}>{service.name}</p>
                  <p style={{ fontSize: 13, color: T.muted }}>{service.duration_minutes} min · ${Number(service.price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}</p>
                </div>
                <div style={{ height: 1, background: `${T.faint}40` }} />
                <div>
                  <p style={{ fontSize: 15, fontWeight: 600, color: T.text, textTransform: 'capitalize', marginBottom: 2 }}>
                    {format(date, "EEEE d 'de' MMMM", { locale: es })}
                  </p>
                  <p style={{ fontSize: 13, color: T.muted }}>{time} hrs</p>
                </div>
                {staffSel !== 'auto' && staffSel && (
                  <>
                    <div style={{ height: 1, background: `${T.faint}40` }} />
                    <p style={{ fontSize: 14, color: T.sub }}>{(staffSel as StaffMember).full_name}</p>
                  </>
                )}
              </div>
            </div>

            <button
              onClick={() => { setStep(1); setService(null); setStaffSel(null); setDate(null); setTime(null); setName(''); setPhone(''); setNotes(''); setResult(null) }}
              style={{
                fontSize: 14, fontWeight: 600, color: accent, background: 'none', border: 'none',
                cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '-.01em',
                textDecoration: 'underline', textDecorationColor: rgba(accent, .35),
                textUnderlineOffset: 4,
              }}
            >
              Hacer otra reserva
            </button>
          </div>
        )}
      </div>

      {/* ── Sticky CTA ──────────────────────────────────────── */}
      {!result && step > 1 && (
        <div style={{
          flexShrink: 0,
          background: 'rgba(250,250,250,.94)',
          backdropFilter: 'blur(20px)',
          borderTop: '1px solid rgba(0,0,0,.05)',
          padding: `16px 18px max(20px,env(safe-area-inset-bottom))`,
          zIndex: 10,
        }}>
          <button
            onClick={handleCta}
            disabled={!ctaEnabled || isPending}
            style={{
              width: '100%', height: 58, borderRadius: 17, border: 'none', cursor: 'pointer',
              fontFamily: 'inherit', fontSize: 16, fontWeight: 700, letterSpacing: '-.01em',
              background: ctaEnabled ? accent : '#E9EAEC',
              color: ctaEnabled ? fg : '#A8ADB7',
              boxShadow: ctaEnabled ? `0 10px 32px ${rgba(accent, .3)}` : 'none',
              transition: 'all .2s cubic-bezier(.4,0,.2,1)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            }}
          >
            {isPending
              ? <><Loader2 style={{ width: 18, height: 18, animation: 'bk-spin 1s linear infinite' }} /> Reservando...</>
              : ctaLabel
            }
          </button>
        </div>
      )}

      <style>{`
        .bk-card:active { transform: scale(.985); }
        .bk-back {
          width: 36px; height: 36px; border-radius: 50%;
          background: #F3F4F6; border: none; cursor: pointer;
          display: flex; align-items: center; justify-content: center;
          flex-shrink: 0; transition: background .12s;
        }
        .bk-back:active { background: #E5E7EB; }
        .bk-input:focus { box-shadow: 0 2px 16px rgba(0,0,0,.06), 0 0 0 1.5px ${accent} !important; }
        @keyframes bk-spin { to { transform: rotate(360deg); } }
        * { -webkit-tap-highlight-color: transparent; box-sizing: border-box; }
      `}</style>
    </div>
  )
}
