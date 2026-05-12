'use client'

import { useState, useTransition, useRef, useEffect, useMemo } from 'react'
import { addDays, format, isSameDay, parseISO, isToday, startOfDay, isPast } from 'date-fns'
import { es } from 'date-fns/locale'
import { createPublicAppointment, lookupCustomerByPhone, createGroupBooking } from '@/lib/actions/bookings'
import {
  ChevronLeft, ChevronRight, Loader2, CheckCircle2, AlertCircle,
  Shuffle, Mail, Users, Lock, Clock, ArrowLeft, Check, Plus, Minus,
} from 'lucide-react'
import { findGroupSlots, type GroupSlotOption } from '@/lib/group-slots'

/* ── Types ─────────────────────────────────────────────────── */
type BookingType   = 'individual' | 'separate' | 'same_staff' | 'auto_assign'
type TimePeriod    = 'mañana' | 'tarde' | 'noche' | 'todos'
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

/* ── Helpers ─────────────────────────────────────────────── */
function rgb(hex: string): [number, number, number] {
  const m = hex.replace('#','').match(/^([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i)
  return m ? [parseInt(m[1],16),parseInt(m[2],16),parseInt(m[3],16)] : [198,161,91]
}
function a(hex: string, alpha: number) { const [r,g,b] = rgb(hex); return `rgba(${r},${g},${b},${alpha})` }
function fg(hex: string) {
  const [r,g,b] = rgb(hex).map(c => { const n=c/255; return n<=.04?n/12.92:Math.pow((n+.055)/1.055,2.4) })
  return .2126*r+.7152*g+.0722*b>.35 ? '#0a0a0a' : '#ffffff'
}
function ini(name: string) { return name.split(' ').slice(0,2).map(w=>w[0]).join('').toUpperCase() }
function toMin(t: string) { const [h,m]=t.split(':').map(Number); return h*60+m }
function padTime(t: number) { return `${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}` }
function fmt(n: number) { return n.toLocaleString('es-MX', { minimumFractionDigits: 0 }) }

function computeSlots(dur: number, appts: ExistingAppt[], date: Date, svcs: Service[], sid: string|null, schedules: StaffSchedule[]): string[] {
  const dow = date.getDay()
  let dayStart=540, dayEnd=1140, bkS:number|null=null, bkE:number|null=null
  if (sid && sid!=='auto') {
    const sched = schedules.find(s=>s.staff_id===sid && s.day_of_week===dow)
    if (sched && !sched.is_working) return []
    if (sched) {
      dayStart=toMin(sched.start_time); dayEnd=toMin(sched.end_time)
      if (sched.break_start && sched.break_end) { bkS=toMin(sched.break_start); bkE=toMin(sched.break_end) }
    }
  } else {
    const ok=schedules.filter(s=>s.day_of_week===dow && s.is_working)
    if (ok.length) { dayStart=Math.min(...ok.map(s=>toMin(s.start_time))); dayEnd=Math.max(...ok.map(s=>toMin(s.end_time))) }
  }
  const busy = appts
    .filter(x => { const d=parseISO(x.scheduled_at); return d.getUTCFullYear()===date.getFullYear()&&d.getUTCMonth()===date.getMonth()&&d.getUTCDate()===date.getDate()&&(!sid||sid==='auto'||x.staff_id===sid) })
    .map(x => { const d=parseISO(x.scheduled_at),s=d.getUTCHours()*60+d.getUTCMinutes(); return {s,e:s+(svcs.find(v=>v.id===x.service_id)?.duration_minutes??30)} })
  const out:string[]=[]
  for (let t=dayStart; t+dur<=dayEnd; t+=30) {
    if (busy.some(b=>t<b.e&&t+dur>b.s)) continue
    if (bkS!==null&&bkE!==null&&t<bkE&&t+dur>bkS) continue
    out.push(padTime(t))
  }
  return out
}

function filterPeriod(times: string[], period: TimePeriod): string[] {
  if (period==='todos') return times
  return times.filter(t => {
    const h = parseInt(t.split(':')[0])
    if (period==='mañana') return h>=6 && h<12
    if (period==='tarde')  return h>=12 && h<18
    if (period==='noche')  return h>=18
    return true
  })
}

/* ── Paleta de avatares oscuros ─────────────────────────── */
const AVC:[[string,string],...[string,string][]] = [
  ['rgba(198,161,91,.18)','#C6A15B'],['rgba(94,172,224,.16)','#5EACE0'],
  ['rgba(82,208,142,.14)','#52D08E'],['rgba(224,169,74,.15)','#E0A94A'],
  ['rgba(178,120,212,.14)','#B278D4'],['rgba(180,180,180,.12)','#AAAAAA'],
]
function avColor(id:string):[string,string]{ let h=0; for(const c of id) h=c.charCodeAt(0)+((h<<5)-h); return AVC[Math.abs(h)%AVC.length] }

const STEP_LABELS = ['Personas','Servicio','Profesional','Fecha y hora','Tus datos']

/* ================================================================
   MAIN
   ================================================================ */
export function PremiumBookingPage({ tenant, services, existingAppointments, staff, staffServices, staffSchedules=[] }: Props) {
  const [step, setStep]       = useState<1|2|3|4|5>(1)
  const [groupSize, setGS]    = useState(1)
  const [bookingType, setBT]  = useState<BookingType>('individual')
  const [perSvcs,   setPerSvcs]   = useState<(Service|null)[]>([null])
  const [perTimes,  setPerTimes]  = useState<(string|null)[]>([null])
  const [persons,   setPersons]   = useState([{name:'',phone:'',email:''}])
  const [staffSel, setStaff]      = useState<StaffMember|'auto'|null>(null)
  const [date,      setDate]      = useState<Date|null>(null)
  const [groupOption, setGroupOpt]= useState<GroupSlotOption|null>(null)
  const [weekOffset, setWeekOffset] = useState(0)
  const [timePeriod, setTimePeriod] = useState<TimePeriod>('todos')
  const [expandedSvc, setExpandedSvc] = useState<string|null>(null)
  const [name,  setName]  = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [notes, setNotes] = useState('')
  const [result,    setResult]    = useState<{status:string}|null>(null)
  const [error,     setError]     = useState<string|null>(null)
  const [isPending, start]        = useTransition()
  const [lookingUp, setLookingUp] = useState(false)
  const [prefilled, setPrefilled] = useState(false)
  const rightRef = useRef<HTMLDivElement>(null)

  const ac  = tenant.brand_color || '#C6A15B'
  const fgc = fg(ac)

  /* ── Staff eligibility ── */
  const eligibleAll = useMemo(() => {
    const ids=[...new Set(perSvcs.filter(Boolean).map(s=>s!.id))]
    if(!ids.length) return staff
    return staff.filter(m=>ids.every(id=>staffServices.some(ss=>ss.staff_id===m.id&&ss.service_id===id)))
  }, [perSvcs, staffServices, staff])
  const eligibleForSvc = (svcId:string) => staff.filter(m=>staffServices.some(ss=>ss.staff_id===m.id&&ss.service_id===svcId))
  const eligibleStaff = bookingType==='same_staff' ? eligibleAll : perSvcs[0] ? eligibleForSvc(perSvcs[0].id) : staff
  const staffSid = staffSel==='auto' ? 'auto' : (staffSel as StaffMember|null)?.id ?? null

  /* ── Group slots ── */
  const groupStaffIds = useMemo(() => {
    if (bookingType==='same_staff'&&staffSel&&staffSel!=='auto') return [(staffSel as StaffMember).id]
    if (bookingType==='auto_assign') { const id=perSvcs[0]?.id; return id?eligibleForSvc(id).map(s=>s.id):[] }
    return []
  }, [bookingType, staffSel, perSvcs])
  const maxDur = Math.max(...perSvcs.filter(Boolean).map(s=>s!.duration_minutes),30)
  const groupOptions = useMemo(() => {
    if (!date||groupSize<2) return []
    if (bookingType!=='same_staff'&&bookingType!=='auto_assign') return []
    if (!groupStaffIds.length) return []
    return findGroupSlots(groupSize,maxDur,existingAppointments,date,services,groupStaffIds,staffSchedules)
  }, [date, groupSize, bookingType, groupStaffIds, maxDur, existingAppointments])

  /* ── Week calendar ── */
  const weekStart = addDays(startOfDay(new Date()), weekOffset*7)
  const weekDays  = Array.from({length:7},(_,i)=>addDays(weekStart,i))
  const canPrevWeek = weekOffset > 0

  /* ── Slots for current date ── */
  const rawSlots = useMemo(() => {
    if (!date||(bookingType==='same_staff'||bookingType==='auto_assign')) return []
    const dur = perSvcs[0]?.duration_minutes ?? 30
    return computeSlots(dur, existingAppointments, date, services, staffSid, staffSchedules)
  }, [date, perSvcs, staffSid, existingAppointments, bookingType])

  const filteredSlots = filterPeriod(rawSlots, timePeriod)

  const periodCounts = useMemo(() => ({
    mañana: filterPeriod(rawSlots,'mañana').length,
    tarde:  filterPeriod(rawSlots,'tarde').length,
    noche:  filterPeriod(rawSlots,'noche').length,
  }), [rawSlots])

  /* ── Sync arrays when groupSize changes ── */
  useEffect(() => {
    const fill=<T,>(arr:T[],def:T):T[]=>arr.length>=groupSize?arr.slice(0,groupSize):[...arr,...Array(groupSize-arr.length).fill(def)]
    setPerSvcs(prev=>fill(prev,null)); setPerTimes(prev=>fill(prev,null))
    setPersons(prev=>fill(prev,{name:'',phone:'',email:''}))
    if (groupSize===1) setBT('individual')
  }, [groupSize])

  useEffect(() => {
    setStaff(bookingType==='auto_assign'?'auto':null)
    setDate(null); setPerTimes(Array(groupSize).fill(null)); setGroupOpt(null)
  }, [bookingType])

  useEffect(() => { rightRef.current?.scrollTo({top:0,behavior:'smooth'}) }, [step])

  /* ── Validation ── */
  const canNext =
    step===1 ? true :
    step===2 ? perSvcs.every(s=>s!==null) :
    step===3 ? (bookingType==='auto_assign'||!!staffSel) :
    step===4 ? (bookingType==='individual'?!!(date&&perTimes[0]):bookingType==='separate'?!!(date&&perTimes.every(t=>t!==null)):!!(date&&groupOption)) :
    step===5 ? (groupSize===1?(name.trim().length>1||phone.replace(/\D/g,'').length>=7):persons.every(p=>p.name.trim().length>1||p.phone.replace(/\D/g,'').length>=7)) : false

  /* ── Phone lookup ── */
  async function handlePhoneBlur() {
    if (phone.replace(/\D/g,'').length<7) return
    setLookingUp(true)
    try { const f=await lookupCustomerByPhone(tenant.id,phone); if(f){setName(f.full_name);setEmail(f.email??'');setPrefilled(true)} }
    finally { setLookingUp(false) }
  }

  /* ── Submit ── */
  async function submit() {
    setError(null)
    if (bookingType==='individual') {
      const svc=perSvcs[0]; if(!svc||!date||!perTimes[0]) return
      const fd=new FormData()
      fd.set('tenant_id',tenant.id); fd.set('service_id',svc.id); fd.set('staff_id',staffSid??'auto')
      const [h,m]=perTimes[0].split(':').map(Number)
      fd.set('scheduled_at',new Date(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate(),h,m)).toISOString())
      fd.set('name',name); fd.set('phone',phone); fd.set('email',email); fd.set('notes',notes)
      start(async()=>{const r=await createPublicAppointment(fd);if(r.error)setError(r.error);else setResult({status:r.status!})})
      return
    }
    if (!date) return
    const fd=new FormData(); fd.set('tenant_id',tenant.id); fd.set('group_id',crypto.randomUUID())
    const payloads=persons.map((p,i)=>{
      const svc=perSvcs[i]; let scheduledAt:string,staffId:string
      if (bookingType==='separate'){const[h,m]=perTimes[i]!.split(':').map(Number);scheduledAt=new Date(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate(),h,m)).toISOString();staffId=staffSid??'auto'}
      else{const asgn=groupOption!.assignments[i];const[h,m]=asgn.time.split(':').map(Number);scheduledAt=new Date(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate(),h,m)).toISOString();staffId=asgn.staffId}
      return{name:p.name,phone:p.phone,email:p.email,serviceId:svc?.id??'',staffId,scheduledAt}
    })
    fd.set('persons',JSON.stringify(payloads))
    start(async()=>{const r=await createGroupBooking(fd);if(r.error)setError(r.error);else setResult({status:r.status!})})
  }

  /* ── UI colors ── */
  const BG  = '#F8F7F5'   // warm off-white
  const C   = { text:'#0A0A0A', sub:'#6B7280', dim:'#C4C4C4', line:'rgba(0,0,0,.07)', card:'#FFFFFF' }

  /* ─────────────────── SIDEBAR ─────────────────── */
  function Sidebar() {
    const svc = perSvcs[0]
    const selectedStaff = staffSel && staffSel!=='auto' ? staffSel as StaffMember : null
    return (
      <div style={{width:300,flexShrink:0,background:'#0A0A0A',display:'flex',flexDirection:'column',position:'relative',overflow:'hidden'}}>
        {/* Ambient glow */}
        <div style={{position:'absolute',top:-100,right:-100,width:320,height:320,borderRadius:'50%',background:`radial-gradient(circle,${a(ac,.15)} 0%,transparent 70%)`,pointerEvents:'none'}}/>
        <div style={{position:'absolute',bottom:-60,left:-60,width:200,height:200,borderRadius:'50%',background:`radial-gradient(circle,${a(ac,.07)} 0%,transparent 70%)`,pointerEvents:'none'}}/>

        <div style={{padding:'36px 28px',flex:1,display:'flex',flexDirection:'column',position:'relative'}}>
          {/* Back link */}
          {tenant.slug && !result && (
            <a href={`/${tenant.slug}`} style={{display:'inline-flex',alignItems:'center',gap:5,fontSize:12,color:'rgba(255,255,255,.3)',textDecoration:'none',marginBottom:36,alignSelf:'flex-start',transition:'color .15s'}}
              onMouseEnter={e=>{(e.currentTarget as HTMLElement).style.color='rgba(255,255,255,.6)'}}
              onMouseLeave={e=>{(e.currentTarget as HTMLElement).style.color='rgba(255,255,255,.3)'}}>
              <ArrowLeft style={{width:12,height:12}}/> Volver
            </a>
          )}

          {/* Business */}
          <div style={{marginBottom:36}}>
            <div style={{width:10,height:10,borderRadius:'50%',background:ac,boxShadow:`0 0 16px ${a(ac,.7)}`,marginBottom:14}}/>
            <h1 style={{fontSize:20,fontWeight:700,color:'#FFFFFF',letterSpacing:'-.02em',lineHeight:1.2,marginBottom:4}}>{tenant.name}</h1>
            <p style={{fontSize:11,color:'rgba(255,255,255,.28)',textTransform:'uppercase',letterSpacing:'.1em'}}>{tenant.business_type}</p>
          </div>

          {/* Step tracker — vertical breadcrumb */}
          {!result && (
            <div style={{marginBottom:36}}>
              {STEP_LABELS.map((label,i)=>{
                const n=i+1; const done=n<step; const active=n===step
                return (
                  <div key={n} style={{display:'flex',alignItems:'flex-start',gap:12}}>
                    <div style={{display:'flex',flexDirection:'column',alignItems:'center'}}>
                      <div style={{width:24,height:24,borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,background:done?ac:active?'transparent':'transparent',border:done?'none':active?`1.5px solid ${ac}`:'1.5px solid rgba(255,255,255,.12)',transition:'all .3s'}}>
                        {done
                          ? <Check style={{width:11,height:11,color:fgc}}/>
                          : <span style={{fontSize:10,fontWeight:700,color:active?ac:'rgba(255,255,255,.2)'}}>{n}</span>}
                      </div>
                      {n<5&&<div style={{width:1,height:24,background:done?a(ac,.35):'rgba(255,255,255,.06)',transition:'background .3s'}}/>}
                    </div>
                    <div style={{paddingTop:3,paddingBottom:n<5?24:0}}>
                      <p style={{fontSize:13,fontWeight:active?600:400,color:active?'#FFFFFF':done?a(ac,.7):'rgba(255,255,255,.25)',transition:'all .3s'}}>{label}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Live summary */}
          {!result && (svc||date||selectedStaff) && (
            <div style={{borderTop:'1px solid rgba(255,255,255,.07)',paddingTop:24,display:'flex',flexDirection:'column',gap:16}}>
              {svc && (
                <div>
                  <p style={{fontSize:9,letterSpacing:'.14em',textTransform:'uppercase',color:'rgba(255,255,255,.25)',marginBottom:5}}>Servicio</p>
                  <p style={{fontSize:14,color:'#FFFFFF',fontWeight:600,marginBottom:2}}>{svc.name}</p>
                  <p style={{fontSize:13,color:ac,fontWeight:700}}>${fmt(Number(svc.price))} <span style={{fontSize:11,color:'rgba(255,255,255,.25)',fontWeight:400}}>· {svc.duration_minutes} min</span></p>
                </div>
              )}
              {selectedStaff && (
                <div>
                  <p style={{fontSize:9,letterSpacing:'.14em',textTransform:'uppercase',color:'rgba(255,255,255,.25)',marginBottom:5}}>Profesional</p>
                  <p style={{fontSize:14,color:'#FFFFFF',fontWeight:500}}>{selectedStaff.full_name}</p>
                </div>
              )}
              {date && (
                <div>
                  <p style={{fontSize:9,letterSpacing:'.14em',textTransform:'uppercase',color:'rgba(255,255,255,.25)',marginBottom:5}}>Fecha</p>
                  <p style={{fontSize:14,color:'#FFFFFF',fontWeight:500,textTransform:'capitalize'}}>{format(date,"EEEE d 'de' MMMM",{locale:es})}</p>
                  {perTimes[0]&&<p style={{fontSize:13,color:a(ac,.8),marginTop:2}}>{perTimes[0]} hrs</p>}
                </div>
              )}
              {groupSize>1&&bookingType!=='individual'&&(
                <div>
                  <p style={{fontSize:9,letterSpacing:'.14em',textTransform:'uppercase',color:'rgba(255,255,255,.25)',marginBottom:5}}>Grupo</p>
                  <p style={{fontSize:13,color:'rgba(255,255,255,.5)'}}>{groupSize} personas</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div style={{display:'flex',height:'100dvh',overflow:'hidden',fontFamily:'"Inter",-apple-system,system-ui,sans-serif',WebkitFontSmoothing:'antialiased'}}>

      {/* ── SIDEBAR (desktop only) ── */}
      <div style={{display:'none'}} className="pbk-side"><Sidebar/></div>

      {/* ── RIGHT PANEL ── */}
      <div style={{flex:1,display:'flex',flexDirection:'column',background:BG,minWidth:0}}>

        {/* Mobile header */}
        <div className="pbk-mhdr" style={{background:'#0A0A0A',padding:'16px 20px',display:'flex',alignItems:'center',justifyContent:'space-between',flexShrink:0,position:'relative',overflow:'hidden'}}>
          <div style={{position:'absolute',top:-30,right:-30,width:120,height:120,borderRadius:'50%',background:`radial-gradient(circle,${a(ac,.2)} 0%,transparent 70%)`,pointerEvents:'none'}}/>
          <div style={{display:'flex',alignItems:'center',gap:10}}>
            {step>1&&!result
              ? <button onClick={()=>setStep(s=>(s-1) as 1|2|3|4|5)} style={{width:32,height:32,borderRadius:8,background:'rgba(255,255,255,.08)',border:'none',display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer',color:'#fff'}}><ChevronLeft style={{width:16,height:16}}/></button>
              : tenant.slug&&<a href={`/${tenant.slug}`} style={{width:32,height:32,borderRadius:8,background:'rgba(255,255,255,.08)',display:'flex',alignItems:'center',justifyContent:'center',color:'rgba(255,255,255,.6)',textDecoration:'none'}}><ChevronLeft style={{width:16,height:16}}/></a>}
            <div style={{width:7,height:7,borderRadius:'50%',background:ac,boxShadow:`0 0 8px ${a(ac,.7)}`}}/>
            <span style={{fontSize:14,fontWeight:700,color:'#FFFFFF'}}>{tenant.name}</span>
          </div>
          {/* Mobile step pills */}
          <div style={{display:'flex',gap:3}}>
            {[1,2,3,4,5].map(n=>(
              <div key={n} style={{width:n===step?16:4,height:4,borderRadius:999,background:n===step?ac:n<step?a(ac,.5):'rgba(255,255,255,.12)',transition:'all .3s'}}/>
            ))}
          </div>
        </div>

        {/* Scrollable content */}
        <div ref={rightRef} style={{flex:1,overflowY:'auto',overflowX:'hidden',WebkitOverflowScrolling:'touch'}}>

          {/* ══ STEP 1: Personas y tipo ══ */}
          {step===1&&!result&&(
            <div style={{maxWidth:560,margin:'0 auto',padding:'52px 28px 120px'}}>
              <p style={{fontSize:10,fontWeight:700,letterSpacing:'.18em',textTransform:'uppercase',color:a(ac,.8),marginBottom:12}}>Paso 1 · Personas</p>
              <h2 style={{fontSize:38,fontWeight:800,color:C.text,letterSpacing:'-.04em',lineHeight:1.05,marginBottom:8}}>¿Para cuántas<br/>personas?</h2>
              <p style={{fontSize:14,color:C.sub,marginBottom:36}}>Selecciona la cantidad y tipo de reserva.</p>

              {/* Count */}
              <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:10,marginBottom:40}}>
                {[1,2,3,4].map(n=>{
                  const sel=groupSize===n
                  return(
                    <button key={n} onClick={()=>{setGS(n);if(n===1)setBT('individual')}}
                      style={{height:72,borderRadius:16,border:`1.5px solid ${sel?ac:'rgba(0,0,0,.1)'}`,cursor:'pointer',fontFamily:'inherit',fontSize:26,fontWeight:900,background:sel?'#0A0A0A':C.card,color:sel?ac:C.text,boxShadow:sel?`0 0 0 1px ${a(ac,.3)},0 12px 32px ${a(ac,.15)}`:'0 1px 3px rgba(0,0,0,.05)',transition:'all .2s',letterSpacing:'-.04em'}}>
                      {n}
                    </button>
                  )
                })}
              </div>

              {groupSize>1&&(
                <div>
                  <p style={{fontSize:10,fontWeight:700,letterSpacing:'.14em',textTransform:'uppercase',color:C.dim,marginBottom:14}}>Tipo de reserva</p>
                  {([
                    {type:'separate'as BookingType,label:'Citas separadas',sub:'Cada persona elige su propio horario.'},
                    {type:'same_staff'as BookingType,label:'Mismo profesional',sub:'Un barbero para todo el grupo, turnos consecutivos.'},
                    {type:'auto_assign'as BookingType,label:'El sistema decide',sub:'Asignación automática con el horario óptimo.'},
                  ]).map((opt,idx)=>{
                    const sel=bookingType===opt.type
                    return(
                      <button key={opt.type} onClick={()=>setBT(opt.type)}
                        style={{display:'flex',alignItems:'center',width:'100%',textAlign:'left',padding:'16px 0',background:'transparent',border:'none',borderTop:idx===0?`1px solid ${C.line}`:'none',borderBottom:`1px solid ${C.line}`,cursor:'pointer',fontFamily:'inherit',gap:16,transition:'opacity .15s'}}>
                        <div style={{flex:1}}>
                          <p style={{fontSize:14,fontWeight:sel?700:500,color:sel?C.text:C.sub,marginBottom:3,transition:'all .15s'}}>{opt.label}</p>
                          <p style={{fontSize:12,color:C.dim,lineHeight:1.5}}>{opt.sub}</p>
                        </div>
                        <div style={{width:22,height:22,borderRadius:'50%',border:`1.5px solid ${sel?ac:'rgba(0,0,0,.12)'}`,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,background:sel?ac:'transparent',transition:'all .18s'}}>
                          {sel&&<Check style={{width:11,height:11,color:fgc}}/>}
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* ══ STEP 2: Servicio(s) ══ */}
          {step===2&&!result&&(
            <div style={{maxWidth:560,margin:'0 auto',padding:'52px 28px 120px'}}>
              <p style={{fontSize:10,fontWeight:700,letterSpacing:'.18em',textTransform:'uppercase',color:a(ac,.8),marginBottom:12}}>Paso 2 · Servicio</p>
              <h2 style={{fontSize:38,fontWeight:800,color:C.text,letterSpacing:'-.04em',lineHeight:1.05,marginBottom:8}}>{groupSize===1?'¿Qué servicio\ndeseas?':'Elige un servicio\npor persona'}</h2>
              <p style={{fontSize:14,color:C.sub,marginBottom:36}}>{groupSize===1?'Selecciona el servicio para tu cita.':'Cada persona puede tener un servicio diferente.'}</p>

              {groupSize===1 ? (
                /* Single — Fresha/Booksy style expandable list */
                <div>
                  {services.map((svc,idx)=>{
                    const sel=perSvcs[0]?.id===svc.id
                    const expanded=expandedSvc===svc.id
                    return(
                      <div key={svc.id} style={{borderTop:idx===0?`1px solid ${C.line}`:'none',borderBottom:`1px solid ${C.line}`}}>
                        <div style={{display:'flex',alignItems:'flex-start',padding:'20px 0',gap:16,cursor:'pointer',background:'transparent',transition:'background .12s'}}
                          onClick={()=>setPerSvcs([svc])}>
                          {/* Selector circle */}
                          <div style={{width:22,height:22,borderRadius:'50%',border:`1.5px solid ${sel?ac:'rgba(0,0,0,.15)'}`,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,marginTop:2,background:sel?ac:'transparent',transition:'all .18s'}}>
                            {sel&&<Check style={{width:11,height:11,color:fgc}}/>}
                          </div>
                          {/* Info */}
                          <div style={{flex:1,minWidth:0}}>
                            <div style={{display:'flex',alignItems:'flex-start',justifyContent:'space-between',gap:12,marginBottom:4}}>
                              <div>
                                <p style={{fontSize:16,fontWeight:600,color:C.text,letterSpacing:'-.015em',marginBottom:3}}>{svc.name}</p>
                                <div style={{display:'flex',alignItems:'center',gap:5}}>
                                  <Clock style={{width:11,height:11,color:C.dim}}/>
                                  <span style={{fontSize:12,color:C.sub}}>{svc.duration_minutes} min</span>
                                </div>
                              </div>
                              <p style={{fontSize:18,fontWeight:800,color:sel?ac:C.text,letterSpacing:'-.03em',flexShrink:0,transition:'color .18s'}}>${fmt(Number(svc.price))}</p>
                            </div>
                            {svc.description&&(
                              <>
                                {expanded&&<p style={{fontSize:13,color:C.sub,lineHeight:1.6,marginTop:8}}>{svc.description}</p>}
                                <button onClick={e=>{e.stopPropagation();setExpandedSvc(expanded?null:svc.id)}}
                                  style={{display:'inline-flex',alignItems:'center',gap:4,fontSize:11,color:a(ac,.7),background:'none',border:'none',cursor:'pointer',fontFamily:'inherit',marginTop:6,padding:0,fontWeight:500}}>
                                  {expanded?<><Minus style={{width:11,height:11}}/>Ocultar</>:<><Plus style={{width:11,height:11}}/>Ver descripción</>}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                  {services.length===0&&<p style={{padding:'48px 0',textAlign:'center',color:C.dim,fontSize:14}}>Sin servicios disponibles.</p>}
                </div>
              ) : (
                /* Group — per-person list */
                <div style={{display:'flex',flexDirection:'column',gap:16}}>
                  {persons.map((_,idx)=>(
                    <div key={idx} style={{background:C.card,borderRadius:16,overflow:'hidden',boxShadow:'0 1px 4px rgba(0,0,0,.06)'}}>
                      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'12px 18px',background:'#0A0A0A'}}>
                        <div style={{display:'flex',alignItems:'center',gap:10}}>
                          <div style={{width:24,height:24,borderRadius:7,background:a(ac,.18),border:`1px solid ${a(ac,.3)}`,display:'flex',alignItems:'center',justifyContent:'center'}}>
                            <span style={{fontSize:11,fontWeight:800,color:ac}}>{idx+1}</span>
                          </div>
                          <span style={{fontSize:13,fontWeight:600,color:'#FFFFFF'}}>Persona {idx+1}</span>
                        </div>
                        {perSvcs[idx]&&<span style={{fontSize:12,color:a(ac,.9),fontWeight:600}}>{perSvcs[idx]!.name}</span>}
                      </div>
                      <div style={{padding:'8px 0'}}>
                        {services.map((svc,si)=>{
                          const sel=perSvcs[idx]?.id===svc.id
                          return(
                            <button key={svc.id} onClick={()=>setPerSvcs(prev=>prev.map((x,j)=>j===idx?svc:x))}
                              style={{display:'flex',alignItems:'center',justifyContent:'space-between',width:'100%',textAlign:'left',padding:'12px 18px',background:sel?a(ac,.05):'transparent',border:'none',cursor:'pointer',fontFamily:'inherit',borderTop:si>0?`1px solid ${C.line}`:'none',transition:'background .12s'}}>
                              <div style={{display:'flex',alignItems:'center',gap:10}}>
                                <div style={{width:18,height:18,borderRadius:'50%',border:`1.5px solid ${sel?ac:'rgba(0,0,0,.12)'}`,background:sel?ac:'transparent',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,transition:'all .15s'}}>
                                  {sel&&<Check style={{width:9,height:9,color:fgc}}/>}
                                </div>
                                <div>
                                  <p style={{fontSize:13,fontWeight:sel?700:400,color:sel?C.text:C.sub}}>{svc.name}</p>
                                  <p style={{fontSize:11,color:C.dim}}>{svc.duration_minutes} min</p>
                                </div>
                              </div>
                              <p style={{fontSize:15,fontWeight:700,color:sel?ac:C.sub,flexShrink:0}}>${fmt(Number(svc.price))}</p>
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

          {/* ══ STEP 3: Profesional ══ */}
          {step===3&&!result&&(
            <div style={{maxWidth:560,margin:'0 auto',padding:'52px 28px 120px'}}>
              <p style={{fontSize:10,fontWeight:700,letterSpacing:'.18em',textTransform:'uppercase',color:a(ac,.8),marginBottom:12}}>Paso 3 · Profesional</p>
              <h2 style={{fontSize:38,fontWeight:800,color:C.text,letterSpacing:'-.04em',lineHeight:1.05,marginBottom:8}}>¿Con quién<br/>prefieres?</h2>
              <p style={{fontSize:14,color:C.sub,marginBottom:36}}>{bookingType==='auto_assign'?'El sistema asignará el mejor profesional.':bookingType==='same_staff'?'Todos serán atendidos por este profesional.':'¿Con quién prefieres tu cita?'}</p>

              {bookingType==='auto_assign' ? (
                <div style={{display:'flex',alignItems:'flex-start',gap:16,padding:'24px',borderRadius:16,border:`1px solid ${C.line}`,background:C.card}}>
                  <div style={{width:48,height:48,borderRadius:14,background:a(ac,.08),display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
                    <Users style={{width:20,height:20,color:ac}}/>
                  </div>
                  <div>
                    <p style={{fontSize:15,fontWeight:700,color:C.text,marginBottom:6}}>Asignación automática para {groupSize} personas</p>
                    <p style={{fontSize:13,color:C.sub,lineHeight:1.6}}>El sistema buscará los horarios donde el grupo pueda ser atendido al mismo tiempo o con la menor espera posible.</p>
                  </div>
                </div>
              ) : (
                <div style={{display:'flex',flexDirection:'column',gap:0}}>
                  {eligibleStaff.length<staff.length&&(
                    <div style={{display:'flex',alignItems:'center',gap:7,padding:'10px 14px',borderRadius:10,background:a(ac,.05),border:`1px solid ${a(ac,.12)}`,marginBottom:20}}>
                      <Lock style={{width:12,height:12,color:a(ac,.7)}}/>
                      <p style={{fontSize:12,color:C.sub}}>Solo los disponibles para los servicios elegidos.</p>
                    </div>
                  )}

                  {bookingType!=='same_staff'&&(
                    <button onClick={()=>setStaff('auto')}
                      style={{display:'flex',alignItems:'center',padding:'18px 0',background:'transparent',border:'none',borderBottom:`1px solid ${C.line}`,cursor:'pointer',fontFamily:'inherit',gap:16,width:'100%',textAlign:'left'}}>
                      <div style={{width:52,height:52,borderRadius:'50%',background:staffSel==='auto'?a(ac,.08):'rgba(0,0,0,.04)',border:`2px solid ${staffSel==='auto'?ac:'rgba(0,0,0,.08)'}`,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,transition:'all .18s'}}>
                        <Shuffle style={{width:18,height:18,color:staffSel==='auto'?ac:C.dim}}/>
                      </div>
                      <div style={{flex:1}}>
                        <p style={{fontSize:15,fontWeight:staffSel==='auto'?700:500,color:C.text,marginBottom:2}}>Sin preferencia</p>
                        <p style={{fontSize:12,color:C.sub}}>El más disponible</p>
                      </div>
                      {staffSel==='auto'&&<div style={{width:22,height:22,borderRadius:'50%',background:ac,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}><Check style={{width:11,height:11,color:fgc}}/></div>}
                    </button>
                  )}

                  {eligibleStaff.map((member,idx)=>{
                    const [avBg,avFg]=avColor(member.id)
                    const sel=staffSel!=='auto'&&(staffSel as StaffMember|null)?.id===member.id
                    return(
                      <button key={member.id} onClick={()=>setStaff(member)}
                        style={{display:'flex',alignItems:'center',padding:'18px 0',background:'transparent',border:'none',borderTop:idx===0&&bookingType==='same_staff'?'none':'none',borderBottom:`1px solid ${C.line}`,cursor:'pointer',fontFamily:'inherit',gap:16,width:'100%',textAlign:'left'}}>
                        <div style={{position:'relative',flexShrink:0}}>
                          <div style={{width:52,height:52,borderRadius:'50%',background:avBg,display:'flex',alignItems:'center',justifyContent:'center',fontSize:17,fontWeight:800,color:avFg,border:`2.5px solid ${sel?ac:'transparent'}`,transition:'border-color .18s',boxShadow:sel?`0 0 0 3px ${a(ac,.12)}`:'none'}}>
                            {ini(member.full_name)}
                          </div>
                        </div>
                        <div style={{flex:1}}>
                          <p style={{fontSize:15,fontWeight:sel?700:500,color:C.text,marginBottom:2,transition:'font-weight .15s'}}>{member.full_name}</p>
                          <p style={{fontSize:12,color:C.sub}}>{member.speciality??'Profesional'}</p>
                        </div>
                        {sel&&<div style={{width:22,height:22,borderRadius:'50%',background:ac,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}><Check style={{width:11,height:11,color:fgc}}/></div>}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* ══ STEP 4: Fecha y hora ══ */}
          {step===4&&!result&&(
            <div style={{maxWidth:560,margin:'0 auto',padding:'52px 28px 120px'}}>
              <p style={{fontSize:10,fontWeight:700,letterSpacing:'.18em',textTransform:'uppercase',color:a(ac,.8),marginBottom:12}}>Paso 4 · Fecha y hora</p>
              <h2 style={{fontSize:38,fontWeight:800,color:C.text,letterSpacing:'-.04em',lineHeight:1.05,marginBottom:36}}>¿Cuándo<br/>te atendemos?</h2>

              {/* Week navigator — Fresha style */}
              <div style={{marginBottom:28}}>
                <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:14}}>
                  <p style={{fontSize:13,fontWeight:600,color:C.text,textTransform:'capitalize'}}>
                    {format(weekStart,"'Sem.' d 'de' MMMM",{locale:es})}
                  </p>
                  <div style={{display:'flex',gap:4}}>
                    <button onClick={()=>setWeekOffset(w=>Math.max(0,w-1))} disabled={!canPrevWeek}
                      style={{width:32,height:32,borderRadius:8,border:`1px solid ${C.line}`,background:C.card,cursor:canPrevWeek?'pointer':'not-allowed',display:'flex',alignItems:'center',justifyContent:'center',opacity:canPrevWeek?1:.35}}>
                      <ChevronLeft style={{width:14,height:14,color:C.text}}/>
                    </button>
                    <button onClick={()=>setWeekOffset(w=>w+1)}
                      style={{width:32,height:32,borderRadius:8,border:`1px solid ${C.line}`,background:C.card,cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center'}}>
                      <ChevronRight style={{width:14,height:14,color:C.text}}/>
                    </button>
                  </div>
                </div>

                {/* 7 day pills */}
                <div style={{display:'grid',gridTemplateColumns:'repeat(7,1fr)',gap:6}}>
                  {weekDays.map(day=>{
                    const active=date?isSameDay(day,date):false
                    const today=isToday(day)
                    const past=isPast(startOfDay(day))&&!today
                    const daySlots=computeSlots(perSvcs[0]?.duration_minutes??30,existingAppointments,day,services,staffSid,staffSchedules)
                    const hasSlotsCount=daySlots.length
                    return(
                      <button key={day.toISOString()} onClick={()=>{if(!past){setDate(day);setPerTimes(Array(groupSize).fill(null));setGroupOpt(null);setTimePeriod('todos')}}}
                        disabled={past}
                        style={{display:'flex',flexDirection:'column',alignItems:'center',padding:'10px 4px 8px',borderRadius:12,border:`1.5px solid ${active?ac:today?a(ac,.3):'transparent'}`,background:active?'#0A0A0A':today?a(ac,.04):'transparent',cursor:past?'not-allowed':'pointer',opacity:past?.3:1,transition:'all .18s'}}>
                        <span style={{fontSize:9,fontWeight:700,textTransform:'uppercase',letterSpacing:'.06em',color:active?a(ac,.8):today?ac:C.dim,marginBottom:5}}>
                          {format(day,'EEE',{locale:es})}
                        </span>
                        <span style={{fontSize:19,fontWeight:800,color:active?'#FFFFFF':C.text,lineHeight:1,marginBottom:5,letterSpacing:'-.02em'}}>
                          {format(day,'d')}
                        </span>
                        <div style={{width:5,height:5,borderRadius:'50%',background:hasSlotsCount>0?(active?a(ac,.8):(today?ac:'rgba(0,0,0,.15)')):'transparent'}}/>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Time section */}
              {date&&(bookingType==='individual'||bookingType==='separate')&&(
                <>
                  {/* Mañana / Tarde / Noche filter — Fresha pattern */}
                  <div style={{display:'flex',gap:6,marginBottom:20,padding:'3px',background:'rgba(0,0,0,.04)',borderRadius:12}}>
                    {([
                      {k:'todos' as TimePeriod,label:'Todos',count:rawSlots.length},
                      {k:'mañana' as TimePeriod,label:'Mañana',count:periodCounts.mañana},
                      {k:'tarde' as TimePeriod,label:'Tarde',count:periodCounts.tarde},
                      {k:'noche' as TimePeriod,label:'Noche',count:periodCounts.noche},
                    ]).map(p=>{
                      const sel=timePeriod===p.k
                      return(
                        <button key={p.k} onClick={()=>setTimePeriod(p.k)}
                          style={{flex:1,height:36,borderRadius:10,border:'none',cursor:'pointer',fontFamily:'inherit',fontSize:12,fontWeight:sel?700:500,background:sel?C.card:'transparent',color:sel?C.text:C.sub,boxShadow:sel?'0 1px 4px rgba(0,0,0,.08)':'none',transition:'all .18s',display:'flex',alignItems:'center',justifyContent:'center',gap:5}}>
                          {p.label}
                          {p.count>0&&<span style={{fontSize:10,fontWeight:700,color:sel?ac:C.dim,background:sel?a(ac,.08):'transparent',padding:'1px 5px',borderRadius:999}}>{p.count}</span>}
                        </button>
                      )
                    })}
                  </div>

                  {/* Time grid */}
                  {filteredSlots.length===0 ? (
                    <div style={{padding:'32px',textAlign:'center',background:C.card,borderRadius:14,border:`1px solid ${C.line}`}}>
                      <p style={{fontSize:15,fontWeight:600,color:C.sub,marginBottom:4}}>{rawSlots.length===0?'Sin horarios disponibles':'Sin horarios en este periodo'}</p>
                      <p style={{fontSize:13,color:C.dim}}>{rawSlots.length===0?'Elige otro día':'Selecciona otro periodo del día'}</p>
                    </div>
                  ) : (
                    <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:8}}>
                      {filteredSlots.map(t=>{
                        const sel=perTimes[0]===t
                        return(
                          <button key={t} onClick={()=>setPerTimes([t])}
                            style={{height:50,borderRadius:12,border:`1.5px solid ${sel?ac:'rgba(0,0,0,.08)'}`,cursor:'pointer',fontFamily:'inherit',fontSize:15,fontWeight:700,fontVariantNumeric:'tabular-nums',background:sel?'#0A0A0A':C.card,color:sel?ac:C.text,boxShadow:sel?`0 0 0 1px ${a(ac,.3)},0 8px 20px ${a(ac,.15)}`:'0 1px 3px rgba(0,0,0,.04)',transition:'all .18s'}}>
                            {t}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </>
              )}

              {/* Group slot options */}
              {date&&(bookingType==='same_staff'||bookingType==='auto_assign')&&(
                groupOptions.length===0 ? (
                  <div style={{padding:'32px',textAlign:'center',background:C.card,borderRadius:14,border:`1px solid ${C.line}`}}>
                    <p style={{fontSize:15,fontWeight:600,color:C.sub,marginBottom:4}}>Sin opciones para {groupSize} personas</p>
                    <p style={{fontSize:13,color:C.dim}}>Prueba con otro día</p>
                  </div>
                ) : (
                  <div style={{display:'flex',flexDirection:'column',gap:8}}>
                    <p style={{fontSize:10,fontWeight:700,letterSpacing:'.14em',textTransform:'uppercase',color:C.dim,marginBottom:6}}>Opciones disponibles</p>
                    {groupOptions.map(opt=>{
                      const sel=groupOption?.key===opt.key
                      return(
                        <button key={opt.key} onClick={()=>setGroupOpt(opt)}
                          style={{textAlign:'left',cursor:'pointer',fontFamily:'inherit',background:sel?'#0A0A0A':C.card,border:`1.5px solid ${sel?ac:'rgba(0,0,0,.08)'}`,borderRadius:14,padding:'16px 20px',transition:'all .18s',boxShadow:sel?`0 0 0 1px ${a(ac,.3)},0 8px 24px ${a(ac,.12)}`:'0 1px 3px rgba(0,0,0,.04)'}}>
                          <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,marginBottom:8}}>
                            <span style={{display:'inline-flex',alignItems:'center',gap:5,fontSize:10,fontWeight:700,letterSpacing:'.08em',padding:'3px 10px',borderRadius:999,background:opt.type==='parallel'?(sel?'rgba(82,208,142,.2)':'rgba(82,208,142,.08)'):(sel?'rgba(224,169,74,.18)':'rgba(224,169,74,.08)'),color:opt.type==='parallel'?'#52D08E':'#E0A94A'}}>
                              {opt.type==='parallel'?'✦ Todos al mismo tiempo':`⟳ Espera máx. ${opt.maxWaitMinutes} min`}
                            </span>
                            <span style={{fontSize:20,fontWeight:800,color:sel?ac:C.text,fontVariantNumeric:'tabular-nums',letterSpacing:'-.03em'}}>{opt.startTime}</span>
                          </div>
                          <p style={{fontSize:12,color:sel?'rgba(255,255,255,.4)':C.sub}}>
                            {opt.assignments.map((aa,i)=>`P${i+1}: ${aa.time}`).join(' · ')}
                          </p>
                        </button>
                      )
                    })}
                  </div>
                )
              )}

              {/* Confirmation chip */}
              {date&&perTimes[0]&&(
                <div style={{display:'flex',alignItems:'center',gap:8,marginTop:20,padding:'10px 14px',borderRadius:10,background:a(ac,.07),border:`1px solid ${a(ac,.18)}`}}>
                  <CheckCircle2 style={{width:14,height:14,color:ac,flexShrink:0}}/>
                  <p style={{fontSize:13,color:ac,fontWeight:600}}>
                    {format(date,"EEEE d 'de' MMMM",{locale:es})} · {perTimes[0]} hrs
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ══ STEP 5: Datos ══ */}
          {step===5&&!result&&(
            <div style={{maxWidth:560,margin:'0 auto',padding:'52px 28px 120px'}}>
              <p style={{fontSize:10,fontWeight:700,letterSpacing:'.18em',textTransform:'uppercase',color:a(ac,.8),marginBottom:12}}>Paso 5 · Datos</p>
              <h2 style={{fontSize:38,fontWeight:800,color:C.text,letterSpacing:'-.04em',lineHeight:1.05,marginBottom:8}}>{groupSize===1?'Casi listo.':'Datos del grupo.'}</h2>
              <p style={{fontSize:14,color:C.sub,marginBottom:36}}>Solo necesitamos un poco más de información.</p>

              {groupSize===1 ? (
                <div>
                  {/* Summary card */}
                  <div style={{background:'#0A0A0A',borderRadius:18,overflow:'hidden',marginBottom:36,position:'relative'}}>
                    <div style={{height:3,background:ac,boxShadow:`0 0 8px ${a(ac,.5)}`}}/>
                    <div style={{padding:'20px 22px',position:'relative'}}>
                      <div style={{position:'absolute',top:-20,right:-20,width:100,height:100,borderRadius:'50%',background:`radial-gradient(circle,${a(ac,.15)} 0%,transparent 70%)`,pointerEvents:'none'}}/>
                      <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:12}}>
                        <div>
                          <p style={{fontSize:16,fontWeight:700,color:'#FFFFFF',marginBottom:3}}>{perSvcs[0]?.name}</p>
                          <p style={{fontSize:12,color:'rgba(255,255,255,.35)',textTransform:'capitalize'}}>
                            {date?format(date,"EEEE d 'de' MMMM",{locale:es}):''} · {perTimes[0]} hrs
                            {staffSel&&staffSel!=='auto'?` · ${(staffSel as StaffMember).full_name.split(' ')[0]}`:''}
                          </p>
                        </div>
                        {perSvcs[0]?.price&&<p style={{fontSize:22,fontWeight:900,color:ac,letterSpacing:'-.04em'}}>${fmt(Number(perSvcs[0].price))}</p>}
                      </div>
                    </div>
                  </div>

                  {/* Stripe-quality form — underline inputs */}
                  <div style={{display:'flex',flexDirection:'column',gap:0}}>
                    {/* Phone */}
                    <div style={{marginBottom:28}}>
                      <label style={{display:'block',fontSize:10,fontWeight:700,letterSpacing:'.14em',textTransform:'uppercase',color:C.dim,marginBottom:10}}>Teléfono</label>
                      <div style={{position:'relative'}}>
                        <input type="tel" placeholder="555 · 0000" value={phone} onChange={e=>{setPhone(e.target.value);setPrefilled(false)}} onBlur={handlePhoneBlur} autoComplete="tel"
                          style={{width:'100%',background:'transparent',border:'none',borderBottom:`2px solid ${phone?a(ac,.6):'rgba(0,0,0,.12)'}`,padding:'10px 0',fontSize:18,color:C.text,fontFamily:'inherit',outline:'none',transition:'border-color .2s',fontWeight:500,WebkitAppearance:'none'}}/>
                        {lookingUp&&<div style={{position:'absolute',right:0,top:'50%',transform:'translateY(-50%)'}}><Loader2 style={{width:16,height:16,color:C.dim,animation:'pbk-spin 1s linear infinite'}}/></div>}
                      </div>
                      {prefilled&&(
                        <div style={{display:'flex',alignItems:'center',gap:7,marginTop:10,padding:'9px 12px',borderRadius:10,background:a(ac,.06),border:`1px solid ${a(ac,.15)}`}}>
                          <CheckCircle2 style={{width:12,height:12,color:ac,flexShrink:0}}/>
                          <p style={{fontSize:12,color:ac,fontWeight:500}}>Datos precargados desde tu registro.</p>
                        </div>
                      )}
                    </div>

                    {/* Name */}
                    <div style={{marginBottom:28}}>
                      <label style={{display:'block',fontSize:10,fontWeight:700,letterSpacing:'.14em',textTransform:'uppercase',color:C.dim,marginBottom:10}}>Nombre completo *</label>
                      <input type="text" placeholder="Tu nombre" value={name} onChange={e=>setName(e.target.value)} autoComplete="name"
                        style={{width:'100%',background:'transparent',border:'none',borderBottom:`2px solid ${name?a(ac,.6):'rgba(0,0,0,.12)'}`,padding:'10px 0',fontSize:18,color:C.text,fontFamily:'inherit',outline:'none',transition:'border-color .2s',fontWeight:500,WebkitAppearance:'none'}}/>
                    </div>

                    {/* Email */}
                    <div style={{marginBottom:28}}>
                      <label style={{display:'block',fontSize:10,fontWeight:700,letterSpacing:'.14em',textTransform:'uppercase',color:C.dim,marginBottom:10}}>Correo electrónico · <span style={{fontWeight:400,letterSpacing:0,textTransform:'none'}}>opcional</span></label>
                      <input type="email" placeholder="tu@correo.com" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email"
                        style={{width:'100%',background:'transparent',border:'none',borderBottom:`2px solid ${email?a(ac,.6):'rgba(0,0,0,.12)'}`,padding:'10px 0',fontSize:18,color:C.text,fontFamily:'inherit',outline:'none',transition:'border-color .2s',fontWeight:500,WebkitAppearance:'none'}}/>
                      <div style={{display:'flex',alignItems:'center',gap:6,marginTop:10}}>
                        <Mail style={{width:12,height:12,color:C.dim}}/>
                        <p style={{fontSize:12,color:C.dim}}>Para recordatorio automático antes de tu cita.</p>
                      </div>
                    </div>

                    {/* Notes */}
                    <div>
                      <label style={{display:'block',fontSize:10,fontWeight:700,letterSpacing:'.14em',textTransform:'uppercase',color:C.dim,marginBottom:10}}>Notas · <span style={{fontWeight:400,letterSpacing:0,textTransform:'none'}}>opcional</span></label>
                      <textarea placeholder="Preferencias o indicaciones..." value={notes} onChange={e=>setNotes(e.target.value)} rows={2}
                        style={{width:'100%',background:'transparent',border:'none',borderBottom:`2px solid ${notes?a(ac,.6):'rgba(0,0,0,.12)'}`,padding:'10px 0',fontSize:16,color:C.text,fontFamily:'inherit',outline:'none',resize:'none',lineHeight:1.5,WebkitAppearance:'none'}}/>
                    </div>
                  </div>

                  {error&&<div style={{display:'flex',gap:8,padding:'12px 14px',borderRadius:12,background:'rgba(196,64,53,.06)',border:'1px solid rgba(196,64,53,.18)',alignItems:'flex-start',marginTop:24}}><AlertCircle style={{width:14,height:14,color:'#C44035',flexShrink:0,marginTop:1}}/><p style={{fontSize:13,color:'#C44035',lineHeight:1.4}}>{error}</p></div>}
                </div>
              ) : (
                /* Group forms */
                <div style={{display:'flex',flexDirection:'column',gap:14}}>
                  <div style={{padding:'12px 16px',borderRadius:12,background:a(ac,.06),border:`1px solid ${a(ac,.15)}`}}>
                    <p style={{fontSize:12,color:ac,fontWeight:600}}>
                      {bookingType==='separate'?`Citas separadas · ${date?format(date,"d 'de' MMMM",{locale:es}):''}`:
                       `${groupOption?.type==='parallel'?'Todos al mismo tiempo':`Espera máx. ${groupOption?.maxWaitMinutes}min`} · Desde ${groupOption?.startTime}`}
                    </p>
                  </div>
                  {persons.map((p,i)=>{
                    const t=bookingType==='separate'?perTimes[i]:groupOption?.assignments[i]?.time
                    return(
                      <div key={i} style={{background:C.card,borderRadius:16,overflow:'hidden',boxShadow:'0 1px 4px rgba(0,0,0,.06)'}}>
                        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'12px 18px',background:'#0A0A0A'}}>
                          <div style={{display:'flex',alignItems:'center',gap:8}}>
                            <div style={{width:24,height:24,borderRadius:7,background:a(ac,.18),border:`1px solid ${a(ac,.3)}`,display:'flex',alignItems:'center',justifyContent:'center'}}>
                              <span style={{fontSize:11,fontWeight:800,color:ac}}>{i+1}</span>
                            </div>
                            <span style={{fontSize:13,fontWeight:600,color:'#FFFFFF'}}>Persona {i+1}</span>
                          </div>
                          {t&&<span style={{fontSize:12,color:a(ac,.9),fontWeight:600}}>{t} hrs</span>}
                        </div>
                        <div style={{padding:'18px'}}>
                          {[
                            {label:'Teléfono',type:'tel',value:p.phone,onChange:(v:string)=>setPersons(prev=>prev.map((x,j)=>j===i?{...x,phone:v}:x)),ph:'555-0000'},
                            {label:'Nombre *',type:'text',value:p.name,onChange:(v:string)=>setPersons(prev=>prev.map((x,j)=>j===i?{...x,name:v}:x)),ph:'Nombre completo'},
                            {label:'Correo · opcional',type:'email',value:p.email,onChange:(v:string)=>setPersons(prev=>prev.map((x,j)=>j===i?{...x,email:v}:x)),ph:'correo@'},
                          ].map((f,fi)=>(
                            <div key={f.label} style={{marginBottom:fi<2?18:0}}>
                              <label style={{fontSize:9,fontWeight:700,letterSpacing:'.14em',textTransform:'uppercase',color:C.dim,display:'block',marginBottom:6}}>{f.label}</label>
                              <input type={f.type} placeholder={f.ph} value={f.value} onChange={e=>f.onChange(e.target.value)}
                                style={{width:'100%',background:'transparent',border:'none',borderBottom:`1.5px solid ${f.value?a(ac,.5):'rgba(0,0,0,.1)'}`,padding:'8px 0',fontSize:16,color:C.text,fontFamily:'inherit',outline:'none',transition:'border-color .18s',WebkitAppearance:'none'}}/>
                            </div>
                          ))}
                        </div>
                      </div>
                    )
                  })}
                  {error&&<div style={{display:'flex',gap:8,padding:'12px 14px',borderRadius:12,background:'rgba(196,64,53,.06)',border:'1px solid rgba(196,64,53,.18)',alignItems:'flex-start'}}><AlertCircle style={{width:14,height:14,color:'#C44035',flexShrink:0,marginTop:1}}/><p style={{fontSize:13,color:'#C44035',lineHeight:1.4}}>{error}</p></div>}
                </div>
              )}
            </div>
          )}

          {/* ══ CONFIRMACIÓN ══ */}
          {result&&date&&(
            <div style={{maxWidth:520,margin:'0 auto',padding:'80px 28px 60px',display:'flex',flexDirection:'column',alignItems:'center'}}>
              <div style={{width:80,height:80,borderRadius:'50%',marginBottom:28,background:result.status==='confirmada'?'rgba(82,208,142,.1)':'rgba(224,169,74,.1)',display:'flex',alignItems:'center',justifyContent:'center',border:`1px solid ${result.status==='confirmada'?'rgba(82,208,142,.25)':'rgba(224,169,74,.2)'}`,boxShadow:result.status==='confirmada'?'0 0 0 12px rgba(82,208,142,.05)':'0 0 0 12px rgba(224,169,74,.05)'}}>
                <CheckCircle2 style={{width:36,height:36,color:result.status==='confirmada'?'#52D08E':'#E0A94A'}}/>
              </div>
              <p style={{fontSize:10,fontWeight:700,letterSpacing:'.18em',textTransform:'uppercase',color:C.dim,marginBottom:12}}>{result.status==='confirmada'?'Confirmado':'Solicitud enviada'}</p>
              <h2 style={{fontSize:40,fontWeight:900,color:C.text,textAlign:'center',marginBottom:12,letterSpacing:'-.04em',lineHeight:1.02}}>{result.status==='confirmada'?'Te esperamos.':'Lo tenemos.'}</h2>
              <p style={{fontSize:15,color:C.sub,textAlign:'center',lineHeight:1.7,marginBottom:44,maxWidth:280}}>
                {result.status==='confirmada'
                  ?groupSize>1?`${groupSize} citas el ${format(date,"d 'de' MMMM",{locale:es})} · ${tenant.name}`:`${format(date,"d 'de' MMMM",{locale:es})} a las ${perTimes[0]} · ${tenant.name}`
                  :`${tenant.name} revisará tu solicitud y te confirmará pronto.`}
              </p>

              <div style={{width:'100%',background:'#0A0A0A',borderRadius:18,overflow:'hidden',position:'relative'}}>
                <div style={{height:3,background:ac,boxShadow:`0 0 10px ${a(ac,.5)}`}}/>
                <div style={{padding:'24px 26px',display:'flex',flexDirection:'column',gap:16}}>
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start'}}>
                    <div>
                      <p style={{fontSize:17,fontWeight:700,color:'#FFFFFF',marginBottom:4}}>{perSvcs[0]?.name??'Reserva grupal'}</p>
                      <p style={{fontSize:13,color:'rgba(255,255,255,.35)'}}>{groupSize>1?`${groupSize} personas`:`${perSvcs[0]?.duration_minutes} min`}</p>
                    </div>
                    {perSvcs[0]?.price&&<p style={{fontSize:22,fontWeight:900,color:ac,letterSpacing:'-.04em'}}>${fmt(Number(perSvcs[0].price))}</p>}
                  </div>
                  <div style={{height:1,background:'rgba(255,255,255,.06)'}}/>
                  <div>
                    <p style={{fontSize:14,fontWeight:600,color:'#FFFFFF',textTransform:'capitalize',marginBottom:3}}>{format(date,"EEEE d 'de' MMMM",{locale:es})}</p>
                    <p style={{fontSize:13,color:'rgba(255,255,255,.35)'}}>{groupSize===1&&perTimes[0]?`${perTimes[0]} hrs`:groupOption?`Desde ${groupOption.startTime} hrs`:''}</p>
                  </div>
                </div>
              </div>

              {tenant.slug&&<a href={`/${tenant.slug}`} style={{marginTop:28,fontSize:13,color:C.sub,textDecoration:'none',fontWeight:500}}>← Volver al inicio</a>}
            </div>
          )}
        </div>

        {/* ══ CTA FOOTER ══ */}
        {!result&&(step>1||true)&&(
          <div style={{flexShrink:0,padding:'14px 28px',background:'rgba(248,247,245,.97)',backdropFilter:'blur(24px)',WebkitBackdropFilter:'blur(24px)',borderTop:`1px solid ${C.line}`,display:'flex',justifyContent:'space-between',alignItems:'center',gap:12}}>
            {step>1 ? (
              <button onClick={()=>setStep(s=>(s-1) as 1|2|3|4|5)}
                style={{height:48,padding:'0 20px',borderRadius:12,border:`1px solid ${C.line}`,background:C.card,color:C.sub,fontSize:14,fontWeight:600,cursor:'pointer',fontFamily:'inherit',display:'flex',alignItems:'center',gap:6,transition:'all .15s'}}>
                <ChevronLeft style={{width:15,height:15}}/> Atrás
              </button>
            ) : <div/>}

            <button onClick={step===5?submit:()=>setStep(s=>(s+1) as 1|2|3|4|5)} disabled={!canNext||isPending}
              style={{flex:1,maxWidth:280,height:52,borderRadius:14,border:'none',background:canNext&&!isPending?'#0A0A0A':'rgba(0,0,0,.06)',color:canNext&&!isPending?ac:'rgba(0,0,0,.2)',fontSize:15,fontWeight:700,cursor:canNext&&!isPending?'pointer':'not-allowed',fontFamily:'inherit',transition:'all .22s',boxShadow:canNext&&!isPending?`0 8px 28px rgba(0,0,0,.15),inset 0 0 0 1px ${a(ac,.2)}`:'none',display:'flex',alignItems:'center',justifyContent:'center',gap:8,letterSpacing:'-.01em'}}>
              {isPending?<><Loader2 style={{width:16,height:16,animation:'pbk-spin 1s linear infinite'}}/>Confirmando...</>
                :step===5?'Confirmar cita →':'Continuar →'}
            </button>
          </div>
        )}
      </div>

      <style>{`
        @media(min-width:768px){.pbk-side{display:flex!important}.pbk-mhdr{display:none!important}}
        @keyframes pbk-spin{to{transform:rotate(360deg)}}
        input::placeholder,textarea::placeholder{color:rgba(0,0,0,.2)}
        input:focus,textarea:focus{border-bottom-color:${ac}!important}
        *{-webkit-tap-highlight-color:transparent;box-sizing:border-box}
        ::-webkit-scrollbar{display:none}
      `}</style>
    </div>
  )
}
