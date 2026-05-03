'use client'

import { useState, useTransition, useRef, useEffect } from 'react'
import { addDays, format, isSameDay, parseISO, isToday, startOfDay } from 'date-fns'
import { es } from 'date-fns/locale'
import { createPublicAppointment } from '@/lib/actions/bookings'
import {
  ChevronLeft, CheckCircle2, AlertCircle, Loader2,
  Scissors, Clock, Shuffle, ArrowRight,
} from 'lucide-react'

/* ── Types ────────────────────────────────────────────────────── */
type Tenant      = { id: string; name: string; brand_color: string; booking_mode: string; business_type: string }
type Service     = { id: string; name: string; description: string | null; duration_minutes: number; price: number }
type ExistingAppt= { scheduled_at: string; service_id: string | null; staff_id: string | null }
type StaffMember = { id: string; full_name: string; speciality: string | null }
type StaffService= { staff_id: string; service_id: string }

interface Props {
  tenant: Tenant; services: Service[]
  existingAppointments: ExistingAppt[]
  staff: StaffMember[]; staffServices: StaffService[]
}

/* ── Color utilities ──────────────────────────────────────────── */
function hexToRgb(hex: string) {
  const m = hex.replace('#','').match(/^([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i)
  if (!m) return [124,58,237] as [number,number,number]
  return [parseInt(m[1],16), parseInt(m[2],16), parseInt(m[3],16)] as [number,number,number]
}
function accentBg(hex: string, a: number) {
  const [r,g,b] = hexToRgb(hex)
  return `rgba(${r},${g},${b},${a})`
}
function luminance(hex: string) {
  const [r,g,b] = hexToRgb(hex).map(c => {
    const n = c/255; return n<=0.03928?n/12.92:Math.pow((n+0.055)/1.055,2.4)
  })
  return 0.2126*r + 0.7152*g + 0.0722*b
}
function accentFg(hex: string) { return luminance(hex) > 0.35 ? '#1a1a1a' : '#ffffff' }

/* ── Staff avatar colors ──────────────────────────────────────── */
const AVATAR_PALETTE: [string,string][] = [
  ['#F0E6FF','#7C3AED'], ['#E0F2FE','#0284C7'], ['#DCFCE7','#16A34A'],
  ['#FEF3C7','#D97706'], ['#FCE7F3','#BE185D'], ['#F1F5F9','#475569'],
]
function staffColor(id: string): [string,string] {
  let h = 0; for (const c of id) h = c.charCodeAt(0)+((h<<5)-h)
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length]
}
function initials(name: string) {
  return name.split(' ').slice(0,2).map(w=>w[0]).join('').toUpperCase()
}

/* ── Slot calculator ──────────────────────────────────────────── */
function getSlots(duration: number, appts: ExistingAppt[], date: Date, allSvcs: Service[], staffId: string|null): string[] {
  const START = 9*60, END = 19*60
  const relevant = appts.filter(a => {
    if (!isSameDay(parseISO(a.scheduled_at), date)) return false
    if (staffId && staffId !== 'auto' && a.staff_id !== staffId) return false
    return true
  }).map(a => {
    const d = parseISO(a.scheduled_at)
    const start = d.getHours()*60 + d.getMinutes()
    const dur   = allSvcs.find(s=>s.id===a.service_id)?.duration_minutes ?? 30
    return { start, end: start+dur }
  })
  const slots: string[] = []
  for (let t = START; t+duration <= END; t += 30) {
    if (!relevant.some(a => t < a.end && t+duration > a.start)) {
      slots.push(`${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`)
    }
  }
  return slots
}

/* ================================================================
   MAIN COMPONENT
   ================================================================ */
export function BookingPage({ tenant, services, existingAppointments, staff, staffServices }: Props) {
  const [step, setStep]           = useState<1|2|3|4>(1)
  const [service, setService]     = useState<Service|null>(null)
  const [staffSel, setStaffSel]   = useState<StaffMember|'auto'|null>(null)
  const [date, setDate]           = useState<Date|null>(null)
  const [time, setTime]           = useState<string|null>(null)
  const [name, setName]           = useState('')
  const [phone, setPhone]         = useState('')
  const [notes, setNotes]         = useState('')
  const [result, setResult]       = useState<{status:string}|null>(null)
  const [error, setError]         = useState<string|null>(null)
  const [isPending, start]        = useTransition()
  const dateScrollRef             = useRef<HTMLDivElement>(null)
  const contentRef                = useRef<HTMLDivElement>(null)

  const accent    = tenant.brand_color ?? '#7c3aed'
  const fg        = accentFg(accent)
  const days      = Array.from({length:28}, (_,i) => addDays(startOfDay(new Date()), i))
  const staffAvail = service
    ? staff.filter(s => staffServices.some(ss => ss.staff_id===s.id && ss.service_id===service.id))
    : []
  const staffId   = staffSel === 'auto' ? 'auto' : staffSel?.id ?? null
  const slots     = service && date ? getSlots(service.duration_minutes, existingAppointments, date, services, staffId) : []

  // Reset scroll when step changes
  useEffect(() => { contentRef.current?.scrollTo({top:0}) }, [step])

  // Scroll today into view on date step
  useEffect(() => {
    if (step === 3) setTimeout(() => dateScrollRef.current?.scrollTo({left:0}), 50)
  }, [step])

  function goTo(s: 1|2|3|4) { setStep(s) }

  async function handleSubmit() {
    if (!service||!date||!time||!name.trim()) return
    setError(null)
    const fd = new FormData()
    fd.set('tenant_id', tenant.id); fd.set('service_id', service.id)
    fd.set('staff_id', staffId ?? 'auto'); fd.set('date', format(date,'yyyy-MM-dd'))
    fd.set('time', time); fd.set('name', name); fd.set('phone', phone); fd.set('notes', notes)
    start(async () => {
      const res = await createPublicAppointment(fd)
      if (res.error) setError(res.error)
      else { setResult({status:res.status!}); setStep(4) }
    })
  }

  /* ── Sticky CTA config per step ── */
  const canContinue2 = !!staffSel
  const canContinue3 = !!date && !!time
  const canContinue4 = name.trim().length > 1

  const ctaLabel = isPending ? 'Reservando...' :
    step === 1 ? null :
    step === 2 ? (canContinue2 ? 'Continuar' : 'Elige un profesional') :
    step === 3 ? (canContinue3 ? 'Continuar' : 'Elige fecha y hora') :
    (canContinue4 ? 'Confirmar reserva' : 'Ingresa tu nombre')

  const ctaEnabled = step===2 ? canContinue2 : step===3 ? canContinue3 : step===4 ? canContinue4 : false

  function handleCta() {
    if (step===2 && canContinue2) goTo(3)
    else if (step===3 && canContinue3) goTo(4)
    else if (step===4 && canContinue4) handleSubmit()
  }

  /* ── Progress % ── */
  const progress = result ? 100 : ((step-1)/3)*100

  return (
    <div style={{
      position: 'fixed', inset: 0,
      background: '#F7F7F8',
      display: 'flex', flexDirection: 'column',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Inter", system-ui, sans-serif',
      WebkitFontSmoothing: 'antialiased',
      overscrollBehavior: 'none',
      WebkitTapHighlightColor: 'transparent',
    }}>

      {/* ── Header ──────────────────────────────────────────── */}
      <header style={{
        flexShrink: 0,
        background: '#FFFFFF',
        borderBottom: '1px solid rgba(0,0,0,.06)',
        zIndex: 10,
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 12,
          padding: '14px 20px',
          paddingTop: 'max(14px, env(safe-area-inset-top))',
        }}>
          {step > 1 && !result ? (
            <button
              onClick={() => goTo((step-1) as 1|2|3|4)}
              style={{
                width: 36, height: 36, borderRadius: '50%',
                background: '#F3F4F6', border: 'none', cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                flexShrink: 0, transition: 'background .12s',
              }}
            >
              <ChevronLeft style={{width:18,height:18,color:'#374151'}} />
            </button>
          ) : (
            <div style={{
              width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
              background: accentBg(accent, .12),
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Scissors style={{width:16,height:16,color:accent}} />
            </div>
          )}

          <div style={{flex:1,minWidth:0}}>
            <p style={{fontSize:15,fontWeight:700,color:'#111827',letterSpacing:'-.01em',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>
              {tenant.name}
            </p>
            {!result && (
              <p style={{fontSize:12,color:'#9CA3AF',marginTop:1}}>
                Paso {step} de 4
              </p>
            )}
          </div>
        </div>

        {/* Progress bar */}
        {!result && (
          <div style={{height:2,background:'#F3F4F6',position:'relative'}}>
            <div style={{
              position:'absolute',left:0,top:0,bottom:0,
              background: accent,
              width: `${progress}%`,
              transition: 'width .4s cubic-bezier(.4,0,.2,1)',
              borderRadius: '0 999px 999px 0',
            }} />
          </div>
        )}
      </header>

      {/* ── Content (scrollable) ────────────────────────────── */}
      <div
        ref={contentRef}
        style={{
          flex:1, overflowY:'auto', overflowX:'hidden',
          WebkitOverflowScrolling:'touch',
          paddingBottom: result ? 'max(24px,env(safe-area-inset-bottom))' : 96,
        }}
      >

        {/* ════════════════════════════════════════════════════
            STEP 1 — Servicio
        ════════════════════════════════════════════════════ */}
        {step === 1 && (
          <div style={{padding:'28px 0 0'}}>
            <div style={{padding:'0 20px',marginBottom:22}}>
              <h1 style={{fontSize:24,fontWeight:700,color:'#111827',letterSpacing:'-.02em',marginBottom:6}}>
                Elige un servicio
              </h1>
              <p style={{fontSize:14,color:'#6B7280',lineHeight:1.5}}>
                Selecciona el servicio que deseas reservar
              </p>
            </div>

            {services.length === 0 ? (
              <div style={{padding:'60px 20px',textAlign:'center',color:'#9CA3AF',fontSize:14}}>
                No hay servicios disponibles.
              </div>
            ) : (
              <div style={{display:'flex',flexDirection:'column',gap:10,padding:'0 16px'}}>
                {services.map((svc, i) => (
                  <button
                    key={svc.id}
                    onClick={() => { setService(svc); setStaffSel(null); setDate(null); setTime(null); goTo(2) }}
                    style={{
                      width:'100%', textAlign:'left',
                      background:'#FFFFFF',
                      borderRadius:18,
                      padding:'18px 18px',
                      border:'none', cursor:'pointer',
                      boxShadow:'0 2px 12px rgba(0,0,0,.06)',
                      transition:'transform .12s, box-shadow .12s',
                      animation:`fadeUp .35s ease both`,
                      animationDelay:`${i*0.05}s`,
                    }}
                    onTouchStart={e => (e.currentTarget.style.transform='scale(.98)')}
                    onTouchEnd={e => (e.currentTarget.style.transform='scale(1)')}
                  >
                    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:14}}>
                      <div style={{flex:1,minWidth:0}}>
                        <p style={{fontSize:16,fontWeight:700,color:'#111827',letterSpacing:'-.01em',marginBottom:4}}>
                          {svc.name}
                        </p>
                        {svc.description && (
                          <p style={{fontSize:13,color:'#6B7280',marginBottom:10,lineHeight:1.4,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>
                            {svc.description}
                          </p>
                        )}
                        <div style={{display:'flex',alignItems:'center',gap:14}}>
                          <span style={{display:'flex',alignItems:'center',gap:5,fontSize:13,color:'#9CA3AF'}}>
                            <Clock style={{width:13,height:13}} />
                            {svc.duration_minutes} min
                          </span>
                          <span style={{fontSize:17,fontWeight:800,color:'#111827',letterSpacing:'-.02em'}}>
                            ${Number(svc.price).toLocaleString('es-MX',{minimumFractionDigits:0})}
                          </span>
                        </div>
                      </div>
                      <div style={{
                        width:36,height:36,borderRadius:'50%',flexShrink:0,
                        background:accentBg(accent,.08),
                        display:'flex',alignItems:'center',justifyContent:'center',
                      }}>
                        <ArrowRight style={{width:16,height:16,color:accent}} />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ════════════════════════════════════════════════════
            STEP 2 — Profesional
        ════════════════════════════════════════════════════ */}
        {step === 2 && service && (
          <div style={{padding:'28px 0 0'}}>
            <div style={{padding:'0 20px',marginBottom:22}}>
              <h1 style={{fontSize:24,fontWeight:700,color:'#111827',letterSpacing:'-.02em',marginBottom:6}}>
                Elige un profesional
              </h1>
              <p style={{fontSize:14,color:'#6B7280'}}>{service.name}</p>
            </div>

            <div style={{display:'flex',flexDirection:'column',gap:10,padding:'0 16px'}}>
              {/* Sin preferencia */}
              <button
                onClick={() => { setStaffSel('auto'); setDate(null); setTime(null); goTo(3) }}
                style={{
                  width:'100%',textAlign:'left',
                  background: staffSel==='auto' ? accentBg(accent,.07) : '#FFFFFF',
                  borderRadius:18, padding:'18px 18px',
                  border: staffSel==='auto' ? `1.5px solid ${accent}` : '1.5px solid transparent',
                  cursor:'pointer',
                  boxShadow: staffSel==='auto' ? `0 4px 20px ${accentBg(accent,.15)}` : '0 2px 12px rgba(0,0,0,.06)',
                  transition:'all .15s',
                }}
                onTouchStart={e => (e.currentTarget.style.transform='scale(.98)')}
                onTouchEnd={e => (e.currentTarget.style.transform='scale(1)')}
              >
                <div style={{display:'flex',alignItems:'center',gap:14}}>
                  <div style={{
                    width:52,height:52,borderRadius:'50%',flexShrink:0,
                    background:'#F3F4F6',
                    display:'flex',alignItems:'center',justifyContent:'center',
                  }}>
                    <Shuffle style={{width:22,height:22,color:'#6B7280'}} />
                  </div>
                  <div style={{flex:1}}>
                    <p style={{fontSize:16,fontWeight:700,color:'#111827',marginBottom:3}}>Sin preferencia</p>
                    <p style={{fontSize:13,color:'#9CA3AF',lineHeight:1.4}}>El profesional mas disponible</p>
                  </div>
                  {staffSel==='auto' && (
                    <div style={{width:22,height:22,borderRadius:'50%',background:accent,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
                      <CheckCircle2 style={{width:14,height:14,color:fg}} />
                    </div>
                  )}
                </div>
              </button>

              {/* Empleados */}
              {staffAvail.length > 0 && (
                <>
                  <p style={{fontSize:11,fontWeight:700,letterSpacing:'.1em',textTransform:'uppercase',color:'#C0C0C0',padding:'4px 4px'}}>
                    O elige especificamente
                  </p>
                  {staffAvail.map((member, i) => {
                    const [bg, fg2] = staffColor(member.id)
                    const isSelected = staffSel !== 'auto' && staffSel?.id === member.id
                    return (
                      <button
                        key={member.id}
                        onClick={() => { setStaffSel(member); setDate(null); setTime(null); goTo(3) }}
                        style={{
                          width:'100%',textAlign:'left',
                          background: isSelected ? accentBg(accent,.07) : '#FFFFFF',
                          borderRadius:18, padding:'18px 18px',
                          border: isSelected ? `1.5px solid ${accent}` : '1.5px solid transparent',
                          cursor:'pointer',
                          boxShadow: isSelected ? `0 4px 20px ${accentBg(accent,.15)}` : '0 2px 12px rgba(0,0,0,.06)',
                          transition:'all .15s',
                          animation:`fadeUp .35s ease both`,
                          animationDelay:`${i*0.06}s`,
                        }}
                        onTouchStart={e => (e.currentTarget.style.transform='scale(.98)')}
                        onTouchEnd={e => (e.currentTarget.style.transform='scale(1)')}
                      >
                        <div style={{display:'flex',alignItems:'center',gap:14}}>
                          <div style={{
                            width:52,height:52,borderRadius:'50%',flexShrink:0,
                            background:bg,
                            display:'flex',alignItems:'center',justifyContent:'center',
                            fontSize:18,fontWeight:700,color:fg2,
                          }}>
                            {initials(member.full_name)}
                          </div>
                          <div style={{flex:1,minWidth:0}}>
                            <p style={{fontSize:16,fontWeight:700,color:'#111827',marginBottom:3,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>
                              {member.full_name}
                            </p>
                            <p style={{fontSize:13,color:'#9CA3AF'}}>
                              {member.speciality ?? 'Profesional'}
                            </p>
                          </div>
                          {isSelected && (
                            <div style={{width:22,height:22,borderRadius:'50%',background:accent,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
                              <CheckCircle2 style={{width:14,height:14,color:fg}} />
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

        {/* ════════════════════════════════════════════════════
            STEP 3 — Fecha y hora
        ════════════════════════════════════════════════════ */}
        {step === 3 && service && (
          <div style={{padding:'28px 0 0'}}>
            <div style={{padding:'0 20px',marginBottom:22}}>
              <h1 style={{fontSize:24,fontWeight:700,color:'#111827',letterSpacing:'-.02em',marginBottom:6}}>
                Elige fecha y hora
              </h1>
              <p style={{fontSize:14,color:'#6B7280'}}>
                {service.name}
                {staffSel !== 'auto' && staffSel && ` · ${staffSel.full_name}`}
              </p>
            </div>

            {/* Date scroll */}
            <div style={{marginBottom:28}}>
              <p style={{fontSize:11,fontWeight:700,letterSpacing:'.1em',textTransform:'uppercase',color:'#C0C0C0',padding:'0 20px',marginBottom:12}}>
                Fecha
              </p>
              <div
                ref={dateScrollRef}
                style={{
                  display:'flex',gap:10,
                  overflowX:'auto',
                  padding:'4px 20px 12px',
                  scrollbarWidth:'none',
                  WebkitOverflowScrolling:'touch',
                }}
              >
                {days.map(day => {
                  const active = date && isSameDay(day, date)
                  const today  = isToday(day)
                  return (
                    <button
                      key={day.toISOString()}
                      onClick={() => { setDate(day); setTime(null) }}
                      style={{
                        flexShrink:0, width:62,
                        display:'flex',flexDirection:'column',alignItems:'center',
                        padding:'14px 8px',
                        borderRadius:16,
                        border:'none',
                        cursor:'pointer',
                        background: active ? accent : today ? accentBg(accent,.08) : '#FFFFFF',
                        boxShadow: active ? `0 6px 20px ${accentBg(accent,.25)}` : '0 2px 8px rgba(0,0,0,.06)',
                        transition:'all .15s',
                      }}
                      onTouchStart={e => !active && (e.currentTarget.style.transform='scale(.95)')}
                      onTouchEnd={e => (e.currentTarget.style.transform='scale(1)')}
                    >
                      <span style={{
                        fontSize:10,fontWeight:700,letterSpacing:'.06em',textTransform:'uppercase',
                        color: active ? `${fg}99` : today ? accent : '#9CA3AF',
                        marginBottom:6,
                      }}>
                        {today ? 'Hoy' : format(day,'EEE',{locale:es})}
                      </span>
                      <span style={{
                        fontSize:22,fontWeight:800,
                        color: active ? fg : today ? accent : '#111827',
                        lineHeight:1,marginBottom:4,
                        letterSpacing:'-.02em',
                      }}>
                        {format(day,'d')}
                      </span>
                      <span style={{
                        fontSize:10,fontWeight:500,
                        color: active ? `${fg}80` : '#C0C0C0',
                        textTransform:'capitalize',
                      }}>
                        {format(day,'MMM',{locale:es})}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Time slots */}
            {date && (
              <div style={{padding:'0 20px'}}>
                <p style={{fontSize:11,fontWeight:700,letterSpacing:'.1em',textTransform:'uppercase',color:'#C0C0C0',marginBottom:12}}>
                  Horario disponible
                </p>
                {slots.length === 0 ? (
                  <div style={{
                    padding:'32px 20px',textAlign:'center',
                    background:'#FFFFFF',borderRadius:18,
                    boxShadow:'0 2px 12px rgba(0,0,0,.06)',
                  }}>
                    <p style={{fontSize:15,color:'#9CA3AF',fontWeight:500}}>Sin horarios disponibles</p>
                    <p style={{fontSize:13,color:'#C0C0C0',marginTop:4}}>Elige otro dia</p>
                  </div>
                ) : (
                  <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:10}}>
                    {slots.map(slot => {
                      const active = time === slot
                      return (
                        <button
                          key={slot}
                          onClick={() => setTime(slot)}
                          style={{
                            height:52, borderRadius:14,
                            border:'none', cursor:'pointer',
                            fontFamily:'inherit',
                            fontSize:15,fontWeight:700,
                            letterSpacing:'-.01em',
                            fontVariantNumeric:'tabular-nums',
                            background: active ? accent : '#FFFFFF',
                            color: active ? fg : '#374151',
                            boxShadow: active ? `0 6px 18px ${accentBg(accent,.25)}` : '0 2px 8px rgba(0,0,0,.06)',
                            transition:'all .15s',
                          }}
                          onTouchStart={e => !active && (e.currentTarget.style.transform='scale(.95)')}
                          onTouchEnd={e => (e.currentTarget.style.transform='scale(1)')}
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

        {/* ════════════════════════════════════════════════════
            STEP 4 — Datos del cliente
        ════════════════════════════════════════════════════ */}
        {step === 4 && service && date && time && !result && (
          <div style={{padding:'28px 0 0'}}>
            <div style={{padding:'0 20px',marginBottom:22}}>
              <h1 style={{fontSize:24,fontWeight:700,color:'#111827',letterSpacing:'-.02em',marginBottom:6}}>
                Tus datos
              </h1>
              <p style={{fontSize:14,color:'#6B7280'}}>Solo necesitamos tu nombre para reservar</p>
            </div>

            {/* Resumen compacto */}
            <div style={{
              margin:'0 16px 20px',
              background:'#FFFFFF',borderRadius:18,
              boxShadow:'0 2px 12px rgba(0,0,0,.06)',
              overflow:'hidden',
            }}>
              <div style={{
                height:4, background:accentBg(accent,.15),
                position:'relative',
              }}>
                <div style={{height:'100%',width:'100%',background:accent,opacity:.7}} />
              </div>
              <div style={{padding:'16px 18px',display:'flex',flexDirection:'column',gap:10}}>
                <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
                  <div>
                    <p style={{fontSize:15,fontWeight:700,color:'#111827',marginBottom:2}}>{service.name}</p>
                    <p style={{fontSize:13,color:'#9CA3AF'}}>
                      {format(date,"EEE d 'de' MMM",{locale:es})} · {time}
                    </p>
                  </div>
                  <p style={{fontSize:20,fontWeight:800,color:'#111827',letterSpacing:'-.02em'}}>
                    ${Number(service.price).toLocaleString('es-MX',{minimumFractionDigits:0})}
                  </p>
                </div>
                {staffSel !== 'auto' && staffSel && (() => {
                  const [bg, fg2] = staffColor(staffSel.id)
                  return (
                    <div style={{display:'flex',alignItems:'center',gap:10,paddingTop:10,borderTop:'1px solid #F3F4F6'}}>
                      <div style={{width:28,height:28,borderRadius:'50%',background:bg,display:'flex',alignItems:'center',justifyContent:'center',fontSize:11,fontWeight:700,color:fg2,flexShrink:0}}>
                        {initials(staffSel.full_name)}
                      </div>
                      <p style={{fontSize:13,color:'#6B7280'}}>{staffSel.full_name}</p>
                    </div>
                  )
                })()}
              </div>
            </div>

            {/* Form fields */}
            <div style={{padding:'0 16px',display:'flex',flexDirection:'column',gap:12}}>
              <div>
                <label style={{fontSize:11,fontWeight:700,letterSpacing:'.08em',textTransform:'uppercase',color:'#9CA3AF',display:'block',marginBottom:8}}>
                  Nombre completo *
                </label>
                <input
                  type="text" placeholder="Tu nombre" value={name}
                  onChange={e => setName(e.target.value)}
                  autoComplete="name"
                  style={{
                    width:'100%',height:52,
                    padding:'0 16px',
                    background:'#FFFFFF',border:'none',
                    borderRadius:14,
                    fontSize:16,color:'#111827',fontFamily:'inherit',
                    boxShadow: name ? `0 2px 12px rgba(0,0,0,.06), 0 0 0 1.5px ${accent}` : '0 2px 12px rgba(0,0,0,.06)',
                    outline:'none',
                    transition:'box-shadow .15s',
                  }}
                />
              </div>

              <div>
                <label style={{fontSize:11,fontWeight:700,letterSpacing:'.08em',textTransform:'uppercase',color:'#9CA3AF',display:'block',marginBottom:8}}>
                  Telefono <span style={{fontWeight:400,textTransform:'none',letterSpacing:'0'}}>· opcional</span>
                </label>
                <input
                  type="tel" placeholder="555-0000" value={phone}
                  onChange={e => setPhone(e.target.value)}
                  autoComplete="tel"
                  style={{
                    width:'100%',height:52,
                    padding:'0 16px',
                    background:'#FFFFFF',border:'none',
                    borderRadius:14,
                    fontSize:16,color:'#111827',fontFamily:'inherit',
                    boxShadow:'0 2px 12px rgba(0,0,0,.06)',
                    outline:'none',
                    transition:'box-shadow .15s',
                  }}
                  onFocus={e => e.currentTarget.style.boxShadow=`0 2px 12px rgba(0,0,0,.06), 0 0 0 1.5px ${accent}`}
                  onBlur={e => e.currentTarget.style.boxShadow='0 2px 12px rgba(0,0,0,.06)'}
                />
              </div>

              <div>
                <label style={{fontSize:11,fontWeight:700,letterSpacing:'.08em',textTransform:'uppercase',color:'#9CA3AF',display:'block',marginBottom:8}}>
                  Notas <span style={{fontWeight:400,textTransform:'none',letterSpacing:'0'}}>· opcional</span>
                </label>
                <textarea
                  placeholder="Preferencias, alergias u otra informacion..." value={notes}
                  onChange={e => setNotes(e.target.value)} rows={3}
                  style={{
                    width:'100%',
                    padding:'14px 16px',
                    background:'#FFFFFF',border:'none',
                    borderRadius:14,
                    fontSize:15,color:'#111827',fontFamily:'inherit',
                    boxShadow:'0 2px 12px rgba(0,0,0,.06)',
                    outline:'none', resize:'none', lineHeight:1.5,
                    transition:'box-shadow .15s',
                  }}
                  onFocus={e => e.currentTarget.style.boxShadow=`0 2px 12px rgba(0,0,0,.06), 0 0 0 1.5px ${accent}`}
                  onBlur={e => e.currentTarget.style.boxShadow='0 2px 12px rgba(0,0,0,.06)'}
                />
              </div>

              {error && (
                <div style={{
                  display:'flex',alignItems:'flex-start',gap:10,
                  padding:'12px 14px',borderRadius:12,
                  background:'#FEF2F2',
                }}>
                  <AlertCircle style={{width:16,height:16,color:'#EF4444',flexShrink:0,marginTop:1}} />
                  <p style={{fontSize:13,color:'#DC2626'}}>{error}</p>
                </div>
              )}

              <p style={{fontSize:12,color:'#C0C0C0',textAlign:'center',marginTop:4}}>
                No necesitas crear una cuenta para reservar
              </p>
            </div>
          </div>
        )}

        {/* ════════════════════════════════════════════════════
            RESULTADO — Confirmacion
        ════════════════════════════════════════════════════ */}
        {result && service && date && time && (
          <div style={{
            display:'flex',flexDirection:'column',alignItems:'center',
            padding:'48px 24px 32px',
            minHeight:'calc(100vh - 80px)',
          }}>
            {/* Success circle */}
            <div style={{
              width:88,height:88,borderRadius:'50%',marginBottom:24,
              background: result.status==='confirmada' ? '#ECFDF5' : '#FEF3C7',
              display:'flex',alignItems:'center',justifyContent:'center',
            }}>
              <CheckCircle2 style={{
                width:44,height:44,
                color: result.status==='confirmada' ? '#10B981' : '#F59E0B',
              }} />
            </div>

            <h1 style={{fontSize:26,fontWeight:800,color:'#111827',letterSpacing:'-.02em',marginBottom:10,textAlign:'center'}}>
              {result.status==='confirmada' ? 'Cita confirmada' : 'Solicitud enviada'}
            </h1>
            <p style={{fontSize:14,color:'#6B7280',lineHeight:1.6,textAlign:'center',maxWidth:280,marginBottom:32}}>
              {result.status==='confirmada'
                ? `Te esperamos en ${tenant.name} el ${format(date,"d 'de' MMMM",{locale:es})} a las ${time}.`
                : `Tu solicitud fue recibida. ${tenant.name} la revisara y te confirmara pronto.`}
            </p>

            {/* Summary card */}
            <div style={{
              width:'100%',
              background:'#FFFFFF',borderRadius:20,
              boxShadow:'0 4px 24px rgba(0,0,0,.08)',
              overflow:'hidden',
              marginBottom:32,
            }}>
              <div style={{height:4,background:accent}} />
              <div style={{padding:'20px 20px',display:'flex',flexDirection:'column',gap:14}}>
                <SummaryRow icon={<Scissors style={{width:16,height:16,color:'#9CA3AF'}}/>}>
                  <span style={{fontSize:15,fontWeight:600,color:'#111827'}}>{service.name}</span>
                  <span style={{fontSize:13,color:'#9CA3AF'}}>{service.duration_minutes} min · ${Number(service.price).toLocaleString('es-MX',{minimumFractionDigits:0})}</span>
                </SummaryRow>
                <SummaryRow icon={<CalIcon accent={accent} />}>
                  <span style={{fontSize:15,fontWeight:600,color:'#111827',textTransform:'capitalize'}}>
                    {format(date,"EEEE d 'de' MMMM",{locale:es})}
                  </span>
                  <span style={{fontSize:15,color:'#6B7280'}}>{time} hrs</span>
                </SummaryRow>
                {staffSel !== 'auto' && staffSel && (
                  <SummaryRow icon={<div style={{width:16,height:16,borderRadius:'50%',...(() => {const [bg,fc]=staffColor(staffSel.id);return{background:bg,display:'flex',alignItems:'center',justifyContent:'center',fontSize:7,fontWeight:800,color:fc}})()}}>{initials(staffSel.full_name)}</div>}>
                    <span style={{fontSize:15,fontWeight:600,color:'#111827'}}>{staffSel.full_name}</span>
                    {staffSel.speciality && <span style={{fontSize:13,color:'#9CA3AF'}}>{staffSel.speciality}</span>}
                  </SummaryRow>
                )}
              </div>
            </div>

            <button
              onClick={() => { setStep(1); setService(null); setStaffSel(null); setDate(null); setTime(null); setName(''); setPhone(''); setNotes(''); setResult(null) }}
              style={{
                fontSize:14,fontWeight:600,color:accent,background:'none',border:'none',
                cursor:'pointer',fontFamily:'inherit',letterSpacing:'-.01em',
                textDecoration:'underline',textDecorationColor:`${accent}40`,
                textUnderlineOffset:3,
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
          flexShrink:0,
          background:'rgba(247,247,248,.92)',
          backdropFilter:'blur(16px)',
          borderTop:'1px solid rgba(0,0,0,.06)',
          padding:`14px 16px max(20px,env(safe-area-inset-bottom))`,
          zIndex:10,
        }}>
          <button
            onClick={handleCta}
            disabled={!ctaEnabled || isPending}
            style={{
              width:'100%',height:56,
              borderRadius:16,border:'none',cursor:'pointer',
              fontFamily:'inherit',
              fontSize:16,fontWeight:700,letterSpacing:'-.01em',
              background: ctaEnabled ? accent : '#E5E7EB',
              color: ctaEnabled ? fg : '#9CA3AF',
              boxShadow: ctaEnabled ? `0 8px 28px ${accentBg(accent,.28)}` : 'none',
              transition:'all .2s',
              display:'flex',alignItems:'center',justifyContent:'center',gap:8,
            }}
          >
            {isPending
              ? <><Loader2 style={{width:18,height:18,animation:'spin 1s linear infinite'}}/> Reservando...</>
              : ctaLabel
            }
          </button>
        </div>
      )}

      <style>{`
        @keyframes fadeUp { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:none; } }
        @keyframes spin   { to { transform:rotate(360deg); } }
        * { -webkit-tap-highlight-color: transparent; }
      `}</style>
    </div>
  )
}

/* ── Small helpers ────────────────────────────────────────────── */
function SummaryRow({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div style={{display:'flex',alignItems:'flex-start',gap:12}}>
      <div style={{marginTop:2,flexShrink:0}}>{icon}</div>
      <div style={{display:'flex',flexDirection:'column',gap:1}}>{children}</div>
    </div>
  )
}
function CalIcon({ accent }: { accent: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <rect x="1" y="3" width="14" height="12" rx="3" stroke={accent} strokeWidth="1.5" fill="none"/>
      <path d="M5 1v4M11 1v4M1 7h14" stroke={accent} strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  )
}
