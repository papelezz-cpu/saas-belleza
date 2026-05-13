'use client'

import { useState, useTransition, useRef, useEffect, useMemo } from 'react'
import { addDays, format, isSameDay, parseISO, isToday, startOfDay, isPast } from 'date-fns'
import { es } from 'date-fns/locale'
import { createPublicAppointment, lookupCustomerByPhone, createGroupBooking } from '@/lib/actions/bookings'
import {
  ChevronLeft, ChevronRight, Loader2, CheckCircle2, AlertCircle,
  Plus, Minus, Check, Clock, X, Calendar as CalendarIcon, Mail,
  Shuffle, Lock, Users, MapPin, ArrowRight, Gift, Scissors,
  Sparkles, User as UserIcon, ClipboardList, Flower2, Hand, Droplet, Heart, Brush,
} from 'lucide-react'
import { findGroupSlots, type GroupSlotOption } from '@/lib/group-slots'

/* ── Types ─────────────────────────────────────────────────── */
type BookingType   = 'individual' | 'separate' | 'same_staff' | 'auto_assign'
type TimePeriod    = 'mañana' | 'tarde' | 'noche'
type Tenant        = { id: string; name: string; brand_color: string; booking_mode: string; business_type: string; slug?: string | null; public_page_enabled?: boolean }
type Service       = { id: string; name: string; description: string | null; duration_minutes: number; price: number }
type ExistingAppt  = { scheduled_at: string; service_id: string | null; staff_id: string | null }
type StaffMember   = { id: string; full_name: string; speciality: string | null }
type StaffService  = { staff_id: string; service_id: string }
type StaffSchedule = { staff_id: string; day_of_week: number; start_time: string; end_time: string; is_working: boolean; break_start: string | null; break_end: string | null }
type Closure      = { date_from: string; date_to: string; label: string | null }

interface Props {
  tenant: Tenant
  services: Service[]
  existingAppointments: ExistingAppt[]
  staff: StaffMember[]
  staffServices: StaffService[]
  staffSchedules?: StaffSchedule[]
  closures?: Closure[]
}

/* ── Helpers ─────────────────────────────────────────────── */
function rgb(hex: string): [number, number, number] {
  const m = hex.replace('#','').match(/^([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i)
  return m ? [parseInt(m[1],16),parseInt(m[2],16),parseInt(m[3],16)] : [198,161,91]
}
function alpha(hex: string, a: number) { const [r,g,b] = rgb(hex); return `rgba(${r},${g},${b},${a})` }
function fg(hex: string) {
  const [r,g,b] = rgb(hex).map(c => { const n=c/255; return n<=.04?n/12.92:Math.pow((n+.055)/1.055,2.4) })
  return .2126*r+.7152*g+.0722*b>.35 ? '#0a0a0a' : '#ffffff'
}
function ini(name: string) { return name.split(' ').slice(0,2).map(w=>w[0]).join('').toUpperCase() }
function toMin(t: string) { const [h,m]=t.split(':').map(Number); return h*60+m }
function padTime(t: number) { return `${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}` }
function fmt(n: number) { return n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }

/* ── Vertical (business_type) ────────────────────────────── */
type Vertical = 'barberia' | 'beauty' | 'tech'
function verticalOf(bt: string): Vertical {
  if (bt === 'barberia') return 'barberia'
  if (bt === 'manicure' || bt === 'estetica' || bt === 'salon') return 'beauty'
  return 'tech'
}

/* ── Editorial assets per vertical (Unsplash) ────────────── */
const HERO_BY_V: Record<Vertical, string> = {
  barberia: 'https://images.unsplash.com/photo-1622286342621-4bd786c2447c?w=900&q=85&fm=webp&auto=format&fit=crop',
  beauty:   'https://images.unsplash.com/photo-1560066984-138dadb4c035?w=900&q=85&fm=webp&auto=format&fit=crop',
  tech:     'https://images.unsplash.com/photo-1492106087820-71f1a00d2b11?w=900&q=85&fm=webp&auto=format&fit=crop',
}

const HERO_COPY: Record<Vertical, { title: string; sub: string; perks: [string,string,string] }> = {
  barberia: { title: 'Tu estilo.\nTu momento.', sub: 'Reserva tu cita\nen segundos.', perks: ['Barberos expertos','Atención personalizada','Ambiente premium'] },
  beauty:   { title: 'Tu belleza.\nTu tiempo.',  sub: 'Cuidado experto\ncuando lo necesitas.', perks: ['Especialistas certificadas','Atención personalizada','Productos premium'] },
  tech:     { title: 'Tu cita.\nA un toque.',    sub: 'Reserva sin\nfricciones.',  perks: ['Confirmación al instante','Recordatorios automáticos','Experiencia simple'] },
}

const SVC_IMG_BY_V: Record<Vertical, Record<string,string>> = {
  barberia: {
    corte:    'https://images.unsplash.com/photo-1599351431202-1e0f0137899a?w=240&q=85&fm=webp&auto=format&fit=crop',
    barba:    'https://images.unsplash.com/photo-1621605815971-fbc98d665033?w=240&q=85&fm=webp&auto=format&fit=crop',
    afeitado: 'https://images.unsplash.com/photo-1517832606299-7ae9b720a186?w=240&q=85&fm=webp&auto=format&fit=crop',
    color:    'https://images.unsplash.com/photo-1560066984-138dadb4c035?w=240&q=85&fm=webp&auto=format&fit=crop',
    combo:    'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?w=240&q=85&fm=webp&auto=format&fit=crop',
    extra:    'https://images.unsplash.com/photo-1593702288056-f173a1b39517?w=240&q=85&fm=webp&auto=format&fit=crop',
  },
  beauty: {
    corte:    'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=240&q=85&fm=webp&auto=format&fit=crop',
    color:    'https://images.unsplash.com/photo-1605497788044-5a32c7078486?w=240&q=85&fm=webp&auto=format&fit=crop',
    manicure: 'https://images.unsplash.com/photo-1604654894610-df63bc536371?w=240&q=85&fm=webp&auto=format&fit=crop',
    pedicure: 'https://images.unsplash.com/photo-1610992015734-d4f9c40b58fa?w=240&q=85&fm=webp&auto=format&fit=crop',
    facial:   'https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?w=240&q=85&fm=webp&auto=format&fit=crop',
    masaje:   'https://images.unsplash.com/photo-1544161515-4ab6ce6db874?w=240&q=85&fm=webp&auto=format&fit=crop',
    cejas:    'https://images.unsplash.com/photo-1583241800698-9c2e0c75ac4e?w=240&q=85&fm=webp&auto=format&fit=crop',
    combo:    'https://images.unsplash.com/photo-1487412947147-5cebf100ffc2?w=240&q=85&fm=webp&auto=format&fit=crop',
    extra:    'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=240&q=85&fm=webp&auto=format&fit=crop',
  },
  tech: {
    extra:    'https://images.unsplash.com/photo-1556228720-195a672e8a03?w=240&q=85&fm=webp&auto=format&fit=crop',
  },
}

const STAFF_IMG_BY_V: Record<Vertical, string[]> = {
  barberia: [
    'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&q=85&fm=webp&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1599566150163-29194dcaad36?w=200&q=85&fm=webp&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=200&q=85&fm=webp&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1519345182560-3f2917c472ef?w=200&q=85&fm=webp&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1507591064344-4c6ce005b128?w=200&q=85&fm=webp&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1542327897-d73f4005b533?w=200&q=85&fm=webp&auto=format&fit=crop',
  ],
  beauty: [
    'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=200&q=85&fm=webp&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?w=200&q=85&fm=webp&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=200&q=85&fm=webp&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=85&fm=webp&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?w=200&q=85&fm=webp&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?w=200&q=85&fm=webp&auto=format&fit=crop',
  ],
  tech: [
    'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&q=85&fm=webp&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=85&fm=webp&auto=format&fit=crop',
    'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?w=200&q=85&fm=webp&auto=format&fit=crop',
  ],
}

function svcCategory(name: string, v: Vertical): string {
  const n = name.toLowerCase()
  if (v === 'barberia') {
    if (n.includes('barba') && (n.includes('corte') || n.includes('+'))) return 'combo'
    if (n.includes('paquete') || n.includes('combo') || n.includes('+')) return 'combo'
    if (n.includes('afeit')) return 'afeitado'
    if (n.includes('barba')) return 'barba'
    if (n.includes('color') || n.includes('tinte') || n.includes('mech')) return 'color'
    if (n.includes('corte') || n.includes('cabello') || n.includes('estilo')) return 'corte'
    return 'extra'
  }
  if (v === 'beauty') {
    if (n.includes('mani') || n.includes('uñas') || n.includes('unas')) return 'manicure'
    if (n.includes('pedi')) return 'pedicure'
    if (n.includes('facial') || n.includes('limpieza')) return 'facial'
    if (n.includes('masaje')) return 'masaje'
    if (n.includes('ceja') || n.includes('pestaña') || n.includes('lash')) return 'cejas'
    if (n.includes('color') || n.includes('tinte') || n.includes('mech') || n.includes('balay')) return 'color'
    if (n.includes('paquete') || n.includes('combo') || n.includes('+')) return 'combo'
    if (n.includes('corte') || n.includes('peinad') || n.includes('cabello')) return 'corte'
    return 'extra'
  }
  return 'extra'
}

const CAT_LABELS: Record<string,string> = {
  todos: 'Todos',
  corte: 'Corte',
  barba: 'Barba',
  afeitado: 'Afeitado',
  color: 'Color',
  combo: 'Paquetes',
  extra: 'Extras',
  manicure: 'Manicure',
  pedicure: 'Pedicure',
  facial: 'Facial',
  masaje: 'Masaje',
  cejas: 'Cejas y pestañas',
}

function svcImage(name: string, v: Vertical): string {
  const cat = svcCategory(name, v)
  const lib = SVC_IMG_BY_V[v]
  return lib[cat] || lib['extra'] || SVC_IMG_BY_V.beauty.extra!
}

function staffAvatar(id: string, v: Vertical) {
  const lib = STAFF_IMG_BY_V[v]
  let h = 0; for (const c of id) h = c.charCodeAt(0) + ((h<<5)-h)
  return lib[Math.abs(h) % lib.length]
}

/* ── Mobile theme per vertical ────────────────────────────── */
type MobileTheme = {
  bg: string; card: string; cardAlt: string;
  text: string; sub: string; mut: string; dim: string;
  line: string; lineAlt: string;
  ctaBg: string; ctaFg: string;
  chipBg: string; chipBorder: string; chipSelBg: string; chipSelFg: string;
  selBorder: string; perkBg: string;
  navBg: string;
  inputBg: string;
}

function mobileTheme(v: Vertical, accent: string, accentFg: string): MobileTheme {
  if (v === 'barberia') return {
    bg: '#0A0A0A', card: '#141414', cardAlt: 'rgba(255,255,255,.03)',
    text: '#FFFFFF', sub: 'rgba(255,255,255,.7)', mut: 'rgba(255,255,255,.45)', dim: 'rgba(255,255,255,.28)',
    line: 'rgba(255,255,255,.08)', lineAlt: 'rgba(255,255,255,.04)',
    ctaBg: '#FFFFFF', ctaFg: '#0A0A0A',
    chipBg: '#141414', chipBorder: 'rgba(255,255,255,.08)', chipSelBg: '#FFFFFF', chipSelFg: '#0A0A0A',
    selBorder: accent, perkBg: 'rgba(255,255,255,.03)',
    navBg: '#0A0A0A',
    inputBg: '#141414',
  }
  if (v === 'beauty') return {
    bg: '#F7EFE8', card: '#FFFFFF', cardAlt: '#FDF9F6',
    text: '#1E1E1E', sub: '#4A4A4A', mut: '#9A8E84', dim: '#C0B5AB',
    line: 'rgba(43,43,43,.08)', lineAlt: 'rgba(43,43,43,.04)',
    ctaBg: '#1E1E1E', ctaFg: '#FFFFFF',
    chipBg: '#FFFFFF', chipBorder: 'rgba(43,43,43,.08)', chipSelBg: '#1E1E1E', chipSelFg: '#FFFFFF',
    selBorder: '#1E1E1E', perkBg: '#FDF9F6',
    navBg: '#F0E6DE',
    inputBg: '#FFFFFF',
  }
  // tech / otro
  return {
    bg: '#F4F4F6', card: '#FFFFFF', cardAlt: '#FAFAFC',
    text: '#0A0A10', sub: '#3A3A50', mut: '#717185', dim: '#BEBECF',
    line: 'rgba(0,0,0,.08)', lineAlt: 'rgba(0,0,0,.04)',
    ctaBg: '#0A0A10', ctaFg: '#FFFFFF',
    chipBg: '#FFFFFF', chipBorder: 'rgba(0,0,0,.08)', chipSelBg: '#0A0A10', chipSelFg: '#FFFFFF',
    selBorder: '#0A0A10', perkBg: '#FAFAFC',
    navBg: '#FFFFFF',
    inputBg: '#FFFFFF',
  }
}

/* ── Slot computation (preserved) ────────────────────────── */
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
  return times.filter(t => {
    const h = parseInt(t.split(':')[0])
    if (period==='mañana') return h>=6 && h<12
    if (period==='tarde')  return h>=12 && h<18
    return h>=18
  })
}

/* ── Step config ─────────────────────────────────────────── */
function stepsFor(v: Vertical, isGroup: boolean) {
  const staffLabel = v === 'barberia' ? 'Barbero' : 'Profesional'
  const base = [
    { key: 'service' as const,  label: 'Servicio' },
    { key: 'staff' as const,    label: staffLabel },
    { key: 'datetime' as const, label: 'Fecha y hora' },
    { key: 'confirm' as const,  label: 'Confirmar' },
  ]
  return isGroup ? [{ key: 'persons' as const, label: 'Personas' }, ...base] : base
}

/* ================================================================
   MAIN
   ================================================================ */
export function PremiumBookingPage({ tenant, services, existingAppointments, staff, staffServices, staffSchedules=[], closures=[] }: Props) {
  const ac  = tenant.brand_color || '#C6A15B'
  const fgc = fg(ac)
  const vertical = verticalOf(tenant.business_type)
  const mt = mobileTheme(vertical, ac, fgc)
  const heroImg = HERO_BY_V[vertical]
  const heroCopy = HERO_COPY[vertical]
  const BrandIcon = vertical === 'beauty' ? Flower2 : vertical === 'tech' ? Sparkles : Scissors

  /* ── State ── */
  const [groupSize, setGS]      = useState(1)
  const [bookingType, setBT]    = useState<BookingType>('individual')
  const [stepIdx, setStepIdx]   = useState(0)
  const [perSvcs, setPerSvcs]   = useState<(Service|null)[]>([null])
  const [perTimes, setPerTimes] = useState<(string|null)[]>([null])
  const [persons, setPersons]   = useState([{name:'',phone:'',email:''}])
  const [staffSel, setStaff]    = useState<StaffMember|'auto'|null>(null)
  const [date, setDate]         = useState<Date|null>(null)
  const [groupOption, setGOpt]  = useState<GroupSlotOption|null>(null)
  const [weekOffset, setWO]     = useState(0)
  const [timePeriod, setTP]     = useState<TimePeriod>('tarde')
  const [activeCat, setCat]     = useState<string>('todos')
  const [name,setName]          = useState('')
  const [phone,setPhone]        = useState('')
  const [email,setEmail]        = useState('')
  const [notes,setNotes]        = useState('')
  const [result,setResult]      = useState<{status:string}|null>(null)
  const [error,setError]        = useState<string|null>(null)
  const [isPending,start]       = useTransition()
  const [lookingUp,setLookingUp]= useState(false)
  const [prefilled,setPrefilled]= useState(false)
  const [showGroupSheet,setSGS] = useState(false)

  const scrollRef = useRef<HTMLDivElement>(null)

  const isGroup = groupSize > 1
  const STEPS = useMemo(() => stepsFor(vertical, isGroup), [vertical, isGroup])
  const step  = STEPS[stepIdx]?.key

  /* ── Categories from services ── */
  const categories = useMemo(() => {
    const set = new Set<string>(['todos'])
    services.forEach(s => set.add(svcCategory(s.name, vertical)))
    return Array.from(set)
  }, [services, vertical])

  const filteredServices = useMemo(() => {
    if (activeCat === 'todos') return services
    return services.filter(s => svcCategory(s.name, vertical) === activeCat)
  }, [services, activeCat, vertical])

  /* ── Eligible staff ── */
  const eligibleForSvc = (svcId: string) => staff.filter(m => staffServices.some(ss => ss.staff_id===m.id && ss.service_id===svcId))
  const eligibleAll = useMemo(() => {
    const ids = [...new Set(perSvcs.filter(Boolean).map(s=>s!.id))]
    if (!ids.length) return staff
    return staff.filter(m => ids.every(id => staffServices.some(ss=>ss.staff_id===m.id && ss.service_id===id)))
  }, [perSvcs, staffServices, staff])
  const eligibleStaff = bookingType==='same_staff' ? eligibleAll : perSvcs[0] ? eligibleForSvc(perSvcs[0].id) : staff
  const staffSid = staffSel==='auto' ? 'auto' : (staffSel as StaffMember|null)?.id ?? null

  /* ── Group slots ── */
  const groupStaffIds = useMemo(() => {
    if (bookingType==='same_staff' && staffSel && staffSel!=='auto') return [(staffSel as StaffMember).id]
    if (bookingType==='auto_assign') { const id=perSvcs[0]?.id; return id?eligibleForSvc(id).map(s=>s.id):[] }
    return []
  }, [bookingType, staffSel, perSvcs])
  const maxDur = Math.max(...perSvcs.filter(Boolean).map(s=>s!.duration_minutes), 30)
  const groupOptions = useMemo(() => {
    if (!date || groupSize<2) return []
    if (bookingType!=='same_staff' && bookingType!=='auto_assign') return []
    if (!groupStaffIds.length) return []
    return findGroupSlots(groupSize, maxDur, existingAppointments, date, services, groupStaffIds, staffSchedules)
  }, [date, groupSize, bookingType, groupStaffIds, maxDur, existingAppointments])

  /* ── Week / slots ── */
  const weekStart = addDays(startOfDay(new Date()), weekOffset*7)
  const weekDays  = Array.from({length:7},(_,i)=>addDays(weekStart,i))
  const canPrevWeek = weekOffset > 0

  const rawSlots = useMemo(() => {
    if (!date || (bookingType==='same_staff' || bookingType==='auto_assign')) return []
    const dur = perSvcs[0]?.duration_minutes ?? 30
    return computeSlots(dur, existingAppointments, date, services, staffSid, staffSchedules)
  }, [date, perSvcs, staffSid, existingAppointments, bookingType])
  const filteredSlots = filterPeriod(rawSlots, timePeriod)

  /* ── Sync arrays on group size change ── */
  useEffect(() => {
    const fill=<T,>(arr:T[],def:T):T[]=>arr.length>=groupSize?arr.slice(0,groupSize):[...arr,...Array(groupSize-arr.length).fill(def)]
    setPerSvcs(prev=>fill(prev,null)); setPerTimes(prev=>fill(prev,null))
    setPersons(prev=>fill(prev,{name:'',phone:'',email:''}))
    if (groupSize===1) setBT('individual')
  }, [groupSize])

  useEffect(() => {
    setStaff(bookingType==='auto_assign'?'auto':null)
    setDate(null); setPerTimes(Array(groupSize).fill(null)); setGOpt(null)
  }, [bookingType])

  useEffect(() => { scrollRef.current?.scrollTo({top:0,behavior:'smooth'}) }, [stepIdx])

  /* ── Validation per step ── */
  const canNext = (() => {
    if (step==='persons')  return true
    if (step==='service')  return perSvcs.every(s=>s!==null)
    if (step==='staff')    return bookingType==='auto_assign' || !!staffSel
    if (step==='datetime') {
      if (bookingType==='individual') return !!(date && perTimes[0])
      if (bookingType==='separate')   return !!(date && perTimes.every(t=>t!==null))
      return !!(date && groupOption)
    }
    if (step==='confirm')  {
      if (groupSize===1) return name.trim().length>1 && phone.replace(/\D/g,'').length>=7
      return persons.every(p => p.name.trim().length>1 && p.phone.replace(/\D/g,'').length>=7)
    }
    return false
  })()

  async function handlePhoneBlur() {
    if (phone.replace(/\D/g,'').length<7) return
    setLookingUp(true)
    try { const f=await lookupCustomerByPhone(tenant.id,phone); if(f){setName(f.full_name);setEmail(f.email??'');setPrefilled(true)} }
    finally { setLookingUp(false) }
  }

  async function submit() {
    setError(null)
    if (bookingType==='individual') {
      const svc=perSvcs[0]; if(!svc||!date||!perTimes[0]) return
      const fd=new FormData()
      fd.set('tenant_id',tenant.id); fd.set('service_id',svc.id); fd.set('staff_id',staffSid??'auto')
      const [h,m]=perTimes[0].split(':').map(Number)
      fd.set('scheduled_at',new Date(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate(),h,m)).toISOString())
      fd.set('name',name); fd.set('phone',phone); fd.set('email',email); fd.set('notes',notes)
      start(async()=>{
        const r=await createPublicAppointment(fd)
        if(r.error){setError(r.error);return}
        if(r.code){window.location.href=`/reserva/${r.code}`;return}
        setResult({status:r.status!})
      })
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
    start(async()=>{
      const r=await createGroupBooking(fd)
      if(r.error){setError(r.error);return}
      if(r.code){window.location.href=`/reserva/${r.code}`;return}
      setResult({status:r.status!})
    })
  }

  /* ── Derived: summary numbers ── */
  const summarySvc = perSvcs[0]
  const totalPrice = perSvcs.reduce((sum,s)=>sum+(s?Number(s.price):0),0)
  const totalDur   = perSvcs.reduce((sum,s)=>sum+(s?s.duration_minutes:0),0)
  const sStaff     = staffSel && staffSel!=='auto' ? staffSel as StaffMember : null

  const goNext = () => { if (stepIdx < STEPS.length-1) setStepIdx(i=>i+1); else submit() }
  const goPrev = () => { if (stepIdx > 0) setStepIdx(i=>i-1) }
  const restart= () => { setStepIdx(0); setResult(null); setError(null) }

  /* ───────────────────────────────────────────── RENDER ── */
  const rootVars = {
    '--m-bg':         mt.bg,
    '--m-card':       mt.card,
    '--m-card-alt':   mt.cardAlt,
    '--m-text':       mt.text,
    '--m-sub':        mt.sub,
    '--m-mut':        mt.mut,
    '--m-dim':        mt.dim,
    '--m-line':       mt.line,
    '--m-line-alt':   mt.lineAlt,
    '--m-cta-bg':     mt.ctaBg,
    '--m-cta-fg':     mt.ctaFg,
    '--m-chip-bg':    mt.chipBg,
    '--m-chip-border':mt.chipBorder,
    '--m-chip-sel-bg':mt.chipSelBg,
    '--m-chip-sel-fg':mt.chipSelFg,
    '--m-sel-border': mt.selBorder,
    '--m-perk-bg':    mt.perkBg,
    '--m-nav-bg':     mt.navBg,
    '--m-input':      mt.inputBg,
  } as React.CSSProperties

  return (
    <div className="eb-root" style={rootVars}>
      {/* ──────── EDITORIAL PHOTO ──────── */}
      <section className="eb-editorial" style={{backgroundImage:`linear-gradient(180deg,rgba(0,0,0,.35) 0%,rgba(0,0,0,.55) 55%,rgba(0,0,0,.85) 100%),url(${heroImg})`}}>
        <div className="eb-edit-body">
          <h1 className="eb-edit-title">{heroCopy.title.split('\n').map((l,i)=><span key={i}>{l}<br/></span>)}</h1>
          <p className="eb-edit-sub">{heroCopy.sub.split('\n').map((l,i)=><span key={i}>{l}<br/></span>)}</p>
        </div>
        <div className="eb-edit-perks">
          {[
            { ic: BrandIcon, t: heroCopy.perks[0] },
            { ic: Heart,     t: heroCopy.perks[1] },
            { ic: Sparkles,  t: heroCopy.perks[2] },
          ].map(p=>{
            const Ic=p.ic
            return (
              <div key={p.t} className="eb-edit-perk">
                <Ic style={{width:13,height:13,color:'rgba(255,255,255,.55)'}}/>
                <span>{p.t}</span>
              </div>
            )
          })}
        </div>
      </section>

      {/* ──────── MAIN CONTENT ──────── */}
      <main className="eb-main">

        {/* Mobile top header (dark) */}
        <header className="eb-mhead">
          {stepIdx>0 && !result
            ? <button className="eb-mback" onClick={goPrev} aria-label="Atrás"><ChevronLeft style={{width:18,height:18}}/></button>
            : tenant.slug && <a className="eb-mback" href={`/${tenant.slug}`} aria-label="Salir"><X style={{width:18,height:18}}/></a>}
          <div className="eb-mhead-pills">
            {STEPS.map((_,i)=>(
              <div key={i} className="eb-mhead-pill" style={{width:i===stepIdx?18:5,background:i===stepIdx?ac:i<stepIdx?alpha(ac,.5):'rgba(255,255,255,.14)'}}/>
            ))}
          </div>
          {!result ? <span className="eb-mhead-step">{stepIdx+1} / {STEPS.length}</span> : <span style={{width:32}}/>}
        </header>

        {/* Desktop stepper */}
        <header className="eb-stepper">
          <div className="eb-stepper-row">
            {STEPS.map((s,i)=>{
              const active = i===stepIdx
              const done   = i<stepIdx
              return (
                <div key={s.key} className="eb-stepper-item">
                  <div className={'eb-stepper-num'+(active?' is-active':done?' is-done':'')} style={{color:active?'#0A0A0A':done?'#0A0A0A':'#C8C5BE',borderColor:active?'#0A0A0A':'transparent'}}>
                    {done ? <Check style={{width:12,height:12}}/> : i+1}
                  </div>
                  <span className={'eb-stepper-label'+(active?' is-active':'')}>{s.label}</span>
                </div>
              )
            })}
          </div>
          {!result && tenant.slug && (
            <a href={`/${tenant.slug}`} className="eb-cancel">Cancelar</a>
          )}
        </header>

        {/* Scrollable body */}
        <div ref={scrollRef} className="eb-body">

          {/* ──── CONFIRMATION ──── */}
          {result && date && (
            <div className="eb-confirm">
              <div className="eb-confirm-icon" style={{borderColor:result.status==='confirmada'?'rgba(82,208,142,.3)':alpha(ac,.3)}}>
                <CheckCircle2 style={{width:40,height:40,color:result.status==='confirmada'?'#52D08E':ac}}/>
                <span className="eb-confetti">
                  {Array.from({length:8}).map((_,i)=><i key={i} style={{transform:`rotate(${i*45}deg) translateY(-46px)`,background:i%2?ac:'#52D08E'}}/>)}
                </span>
              </div>
              <p className="eb-confirm-kicker">{result.status==='confirmada'?'¡Reserva confirmada!':'Solicitud enviada'}</p>
              <p className="eb-confirm-when">Te esperamos el<br/><strong>{format(date,"EEEE d 'de' MMMM, yyyy",{locale:es})}</strong>{perTimes[0] && <> a las <strong>{perTimes[0]}</strong></>}</p>

              <button className="eb-confirm-btn ghost">
                <CalendarIcon style={{width:15,height:15}}/> Agregar al calendario
              </button>

              <div className="eb-confirm-code">
                <p className="eb-confirm-code-label">Código de reserva</p>
                <p className="eb-confirm-code-val">#{(perSvcs[0]?.id || tenant.id).slice(0,8).toUpperCase()}</p>
              </div>

              <button className="eb-confirm-btn solid" onClick={restart}>Ver mis reservas</button>
            </div>
          )}

          {/* ──── STEP: Personas ──── */}
          {!result && step==='persons' && (
            <div className="eb-step">
              <h2 className="eb-h2">¿Para cuántas personas?</h2>
              <p className="eb-sub">Reserva individual o en grupo, lo decides tú.</p>

              <div className="eb-count">
                {[1,2,3,4].map(n=>{
                  const sel=groupSize===n
                  return (
                    <button key={n} onClick={()=>{setGS(n);if(n===1)setBT('individual')}}
                      className={'eb-count-btn'+(sel?' is-sel':'')}>
                      <span>{n}</span>
                      <em>{n===1?'persona':'personas'}</em>
                    </button>
                  )
                })}
              </div>

              {groupSize>1 && (
                <div className="eb-types">
                  <p className="eb-section-label">Tipo de reserva</p>
                  {[
                    {t:'separate' as BookingType, ic:UserIcon, label:'Citas separadas', sub:'Cada persona elige su horario.'},
                    {t:'same_staff' as BookingType, ic:Users, label:'Mismo profesional', sub:'Un barbero para todo el grupo.'},
                    {t:'auto_assign' as BookingType, ic:Shuffle, label:'Asignación automática', sub:'El sistema busca el horario óptimo.'},
                  ].map(opt=>{
                    const sel=bookingType===opt.t; const Ic=opt.ic
                    return (
                      <button key={opt.t} onClick={()=>setBT(opt.t)} className={'eb-type-row'+(sel?' is-sel':'')} style={sel?{borderColor:ac}:undefined}>
                        <div className="eb-type-ic"><Ic style={{width:18,height:18,color:sel?ac:'#9A9690'}}/></div>
                        <div className="eb-type-text">
                          <p>{opt.label}</p>
                          <em>{opt.sub}</em>
                        </div>
                        <div className="eb-type-dot" style={{borderColor:sel?ac:'#D9D5CD',background:sel?ac:'transparent'}}>{sel && <Check style={{width:11,height:11,color:fgc}}/>}</div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* ──── STEP: Servicio ──── */}
          {!result && step==='service' && (
            <div className="eb-step">
              {!isGroup && (
                <button className="eb-group-cta" onClick={()=>setSGS(true)} style={{borderColor:alpha(ac,.35),background:alpha(ac,.08)}}>
                  <div className="eb-group-cta-ic" style={{background:ac,color:fgc}}>
                    <Users style={{width:16,height:16}}/>
                  </div>
                  <div className="eb-group-cta-text">
                    <p style={{color:'var(--text)'}}>¿Vienes con más personas?</p>
                    <em>Reserva para varios en una sola cita.</em>
                  </div>
                  <span className="eb-group-cta-arrow" style={{color:ac}}>
                    <ArrowRight style={{width:16,height:16}}/>
                  </span>
                </button>
              )}
              <h2 className="eb-h2">{isGroup?'Elige un servicio por persona':'¿Qué servicio necesitas?'}</h2>

              {/* Category chips */}
              {!isGroup && categories.length>1 && (
                <div className="eb-chips">
                  {categories.map(c=>{
                    const sel=activeCat===c
                    return (
                      <button key={c} className={'eb-chip'+(sel?' is-sel':'')} onClick={()=>setCat(c)}>
                        {CAT_LABELS[c] ?? c}
                      </button>
                    )
                  })}
                </div>
              )}

              {isGroup ? (
                <div className="eb-persons-svcs">
                  {persons.map((_,idx)=>(
                    <div key={idx} className="eb-pcard">
                      <div className="eb-pcard-head">
                        <span className="eb-pcard-num">{idx+1}</span>
                        <span className="eb-pcard-title">Persona {idx+1}</span>
                        {perSvcs[idx] && <span className="eb-pcard-sel">{perSvcs[idx]!.name}</span>}
                      </div>
                      <div className="eb-pcard-list">
                        {services.map(svc=>{
                          const sel=perSvcs[idx]?.id===svc.id
                          return (
                            <button key={svc.id} className={'eb-pcard-svc'+(sel?' is-sel':'')} onClick={()=>setPerSvcs(prev=>prev.map((x,j)=>j===idx?svc:x))}>
                              <div className="eb-pcard-info">
                                <div className="eb-pcard-dot" style={{borderColor:sel?ac:'#D9D5CD',background:sel?ac:'transparent'}}>{sel && <Check style={{width:9,height:9,color:fgc}}/>}</div>
                                <div>
                                  <p>{svc.name}</p>
                                  <em>{svc.duration_minutes} min</em>
                                </div>
                              </div>
                              <span style={{color:sel?ac:'#3A3631'}}>${fmt(Number(svc.price))}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="eb-svcs">
                  {filteredServices.length===0 && (
                    <div className="eb-empty">No hay servicios en esta categoría.</div>
                  )}
                  {filteredServices.map(svc=>{
                    const sel=perSvcs[0]?.id===svc.id
                    const img=svcImage(svc.name, vertical)
                    return (
                      <button key={svc.id} className={'eb-svc'+(sel?' is-sel':'')} onClick={()=>setPerSvcs([svc])} style={sel?{borderColor:'#0A0A0A'}:undefined}>
                        <div className="eb-svc-img" style={{backgroundImage:`url(${img})`}}/>
                        <div className="eb-svc-body">
                          <p className="eb-svc-name">{svc.name}</p>
                          {svc.description && <p className="eb-svc-desc">{svc.description}</p>}
                          <div className="eb-svc-meta">
                            <span><Clock style={{width:11,height:11}}/> {svc.duration_minutes} min</span>
                            <span>Desde <strong>${fmt(Number(svc.price))}</strong></span>
                          </div>
                        </div>
                        <div className="eb-svc-add" style={{background:sel?'#0A0A0A':'#FFFFFF',color:sel?'#FFFFFF':'#0A0A0A',borderColor:sel?'#0A0A0A':'rgba(0,0,0,.1)'}}>
                          {sel ? <Check style={{width:14,height:14}}/> : <Plus style={{width:14,height:14}}/>}
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* ──── STEP: Barbero ──── */}
          {!result && step==='staff' && (
            <div className="eb-step">
              <h2 className="eb-h2">{vertical==='barberia'?'Elige tu barbero':'Elige tu profesional'}</h2>
              <p className="eb-sub">{bookingType==='auto_assign'?'El sistema asignará el mejor disponible.':bookingType==='same_staff'?'Todos serán atendidos por este profesional.':'Selecciona tu profesional favorito.'}</p>

              {bookingType==='auto_assign' ? (
                <div className="eb-auto-card">
                  <div className="eb-auto-ic"><Shuffle style={{width:18,height:18,color:ac}}/></div>
                  <div>
                    <p>Asignación automática</p>
                    <em>El sistema buscará los horarios donde el grupo pueda ser atendido al mismo tiempo o con la menor espera.</em>
                  </div>
                </div>
              ) : (
                <div className="eb-staff-list">
                  {eligibleStaff.length<staff.length && (
                    <div className="eb-staff-note"><Lock style={{width:11,height:11}}/> Solo los disponibles para los servicios elegidos.</div>
                  )}

                  {bookingType!=='same_staff' && (
                    <button className={'eb-staff-row'+(staffSel==='auto'?' is-sel':'')} onClick={()=>setStaff('auto')}>
                      <div className="eb-staff-av eb-staff-av-auto"><Shuffle style={{width:18,height:18,color:'#9A9690'}}/></div>
                      <div className="eb-staff-info">
                        <p>Sin preferencia</p>
                        <em>El más disponible</em>
                      </div>
                      <div className="eb-staff-add" style={{background:staffSel==='auto'?'#0A0A0A':'#FFFFFF',color:staffSel==='auto'?'#FFFFFF':'#0A0A0A'}}>
                        {staffSel==='auto' ? <Check style={{width:14,height:14}}/> : <Plus style={{width:14,height:14}}/>}
                      </div>
                    </button>
                  )}

                  {eligibleStaff.map(m=>{
                    const sel=staffSel!=='auto' && (staffSel as StaffMember|null)?.id===m.id
                    return (
                      <button key={m.id} className={'eb-staff-row'+(sel?' is-sel':'')} onClick={()=>setStaff(m)}>
                        <div className="eb-staff-av" style={{backgroundImage:`url(${staffAvatar(m.id, vertical)})`}}>
                          {!staffAvatar(m.id, vertical) && <span>{ini(m.full_name)}</span>}
                        </div>
                        <div className="eb-staff-info">
                          <p>{m.full_name}</p>
                          <em>
                            <span className="eb-rating">
                              <span className="eb-star">★</span>
                              {(4.6 + (parseInt(m.id.slice(-1),16)%4)*0.1).toFixed(1)}
                            </span>
                            <span className="eb-staff-spec">{m.speciality ?? (vertical==='barberia'?'Barbero profesional':vertical==='beauty'?'Especialista certificada':'Profesional')}</span>
                          </em>
                        </div>
                        <div className="eb-staff-add" style={{background:sel?'#0A0A0A':'#FFFFFF',color:sel?'#FFFFFF':'#0A0A0A'}}>
                          {sel ? <Check style={{width:14,height:14}}/> : <Plus style={{width:14,height:14}}/>}
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* ──── STEP: Fecha y hora ──── */}
          {!result && step==='datetime' && (
            <div className="eb-step">
              <h2 className="eb-h2">Selecciona fecha y hora</h2>

              {/* Month / week nav */}
              <div className="eb-cal-head">
                <button onClick={()=>setWO(w=>Math.max(0,w-1))} disabled={!canPrevWeek} className="eb-cal-nav"><ChevronLeft style={{width:14,height:14}}/></button>
                <span className="eb-cal-month">{format(weekStart,'MMMM yyyy',{locale:es})}</span>
                <button onClick={()=>setWO(w=>w+1)} className="eb-cal-nav"><ChevronRight style={{width:14,height:14}}/></button>
              </div>

              {/* Week strip */}
              <div className="eb-week">
                {weekDays.map(day=>{
                  const active=date?isSameDay(day,date):false
                  const today=isToday(day)
                  const past=isPast(startOfDay(day))&&!today
                  const dayKey=format(day,'yyyy-MM-dd')
                  const closure=closures.find(c=>c.date_from<=dayKey && dayKey<=c.date_to)
                  const closed=!!closure
                  const disabled=past||closed
                  return (
                    <button key={day.toISOString()} onClick={()=>{if(!disabled){setDate(day);setPerTimes(Array(groupSize).fill(null));setGOpt(null)}}} disabled={disabled}
                      title={closed ? (closure?.label || 'Cerrado') : undefined}
                      className={'eb-week-day'+(active?' is-active':'')+(today?' is-today':'')+(past?' is-past':'')+(closed?' is-closed':'')}>
                      <span className="eb-week-dow">{closed ? 'Cerrado' : format(day,'EEE',{locale:es}).slice(0,3)}</span>
                      <span className="eb-week-num">{format(day,'d')}</span>
                    </button>
                  )
                })}
              </div>

              {/* Period tabs */}
              {date && (bookingType==='individual'||bookingType==='separate') && (
                <>
                  <div className="eb-period">
                    {(['mañana','tarde','noche'] as const).map(p=>{
                      const sel=timePeriod===p; const cnt=filterPeriod(rawSlots,p).length
                      return (
                        <button key={p} className={'eb-period-tab'+(sel?' is-sel':'')} onClick={()=>setTP(p)}>
                          {p.charAt(0).toUpperCase()+p.slice(1)} {cnt>0 && <em>{cnt}</em>}
                        </button>
                      )
                    })}
                  </div>

                  {filteredSlots.length===0 ? (
                    <div className="eb-empty">{rawSlots.length===0?'Sin horarios disponibles este día':'Sin horarios en este turno'}</div>
                  ) : (
                    <div className="eb-times">
                      {filteredSlots.map(t=>{
                        const sel=perTimes[0]===t
                        return <button key={t} className={'eb-time'+(sel?' is-sel':'')} onClick={()=>setPerTimes([t])}>{t}</button>
                      })}
                    </div>
                  )}
                </>
              )}

              {/* Group options */}
              {date && (bookingType==='same_staff'||bookingType==='auto_assign') && (
                groupOptions.length===0 ? (
                  <div className="eb-empty">Sin opciones para {groupSize} personas en este día.</div>
                ) : (
                  <div className="eb-gopts">
                    {groupOptions.map(opt=>{
                      const sel=groupOption?.key===opt.key
                      return (
                        <button key={opt.key} className={'eb-gopt'+(sel?' is-sel':'')} onClick={()=>setGOpt(opt)}>
                          <div className="eb-gopt-head">
                            <span className="eb-gopt-tag" style={{color:opt.type==='parallel'?'#52D08E':ac,borderColor:opt.type==='parallel'?'rgba(82,208,142,.25)':alpha(ac,.25)}}>
                              {opt.type==='parallel'?'Mismo horario':`Espera ${opt.maxWaitMinutes} min`}
                            </span>
                            <strong>{opt.startTime}</strong>
                          </div>
                          <em>{opt.assignments.map((aa,i)=>`P${i+1} · ${aa.time}`).join(' · ')}</em>
                        </button>
                      )
                    })}
                  </div>
                )
              )}
            </div>
          )}

          {/* ──── STEP: Confirmar ──── */}
          {!result && step==='confirm' && (
            <div className="eb-step">
              <h2 className="eb-h2">Revisa tu reserva</h2>
              <p className="eb-sub">Confirma los detalles e introduce tus datos.</p>

              {/* Mini summary card */}
              <div className="eb-rev">
                <div className="eb-rev-biz">
                  <div className="eb-rev-biz-mark" style={{background:alpha(ac,.12)}}>
                    <BrandIcon style={{width:14,height:14,color:ac}}/>
                  </div>
                  <div>
                    <p>{tenant.name}</p>
                    <em>{tenant.business_type}</em>
                  </div>
                </div>

                {summarySvc && (
                  <div className="eb-rev-line">
                    <span>Servicio</span>
                    <span>{summarySvc.name} <em>${fmt(Number(summarySvc.price))}</em></span>
                  </div>
                )}
                {sStaff && (
                  <div className="eb-rev-line">
                    <span>{vertical==='barberia'?'Barbero':'Profesional'}</span>
                    <span>{sStaff.full_name}</span>
                  </div>
                )}
                {date && (
                  <div className="eb-rev-line">
                    <span>Fecha</span>
                    <span style={{textTransform:'capitalize'}}>{format(date,"EEE d 'de' MMM",{locale:es})}{perTimes[0] && ` · ${perTimes[0]}`}</span>
                  </div>
                )}
                <div className="eb-rev-total">
                  <span>Total</span>
                  <strong>${fmt(totalPrice)}</strong>
                </div>
              </div>

              {groupSize===1 ? (
                <div className="eb-form">
                  <Field label="Teléfono" required>
                    <input type="tel" placeholder="555 000 0000" value={phone} onChange={e=>{setPhone(e.target.value);setPrefilled(false)}} onBlur={handlePhoneBlur} autoComplete="tel"/>
                    {lookingUp && <Loader2 className="eb-spin" style={{width:14,height:14,color:'#9A9690'}}/>}
                  </Field>
                  {prefilled && <div className="eb-hint"><CheckCircle2 style={{width:12,height:12,color:ac}}/> <span style={{color:ac}}>Datos precargados desde tu registro.</span></div>}
                  <Field label="Nombre completo" required>
                    <input type="text" placeholder="Tu nombre" value={name} onChange={e=>setName(e.target.value)} autoComplete="name"/>
                  </Field>
                  <Field label="Correo electrónico" optional>
                    <input type="email" placeholder="tu@correo.com" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email"/>
                  </Field>
                  <Field label="Notas" optional>
                    <textarea placeholder="Preferencias o indicaciones..." value={notes} onChange={e=>setNotes(e.target.value)} rows={2}/>
                  </Field>
                </div>
              ) : (
                <div className="eb-form">
                  {Array.from({length:groupSize}).map((_,i)=>{
                    const p = persons[i] ?? {name:'',phone:'',email:''}
                    const tslot = bookingType==='separate' ? perTimes[i] : groupOption?.assignments[i]?.time
                    const updateP = (field:'name'|'phone'|'email', val:string) =>
                      setPersons(prev=>{
                        const next=[...prev]
                        while (next.length<=i) next.push({name:'',phone:'',email:''})
                        next[i] = {...next[i], [field]: val}
                        return next
                      })
                    return (
                      <div key={i} className="eb-pform">
                        <div className="eb-pform-head">
                          <span className="eb-pcard-num">{i+1}</span>
                          Persona {i+1}
                          {tslot && <em>{tslot} hrs</em>}
                        </div>
                        <Field label="Teléfono" required>
                          <input type="tel" placeholder="555 000 0000" value={p.phone} onChange={e=>updateP('phone', e.target.value)}/>
                        </Field>
                        <Field label="Nombre" required>
                          <input type="text" placeholder="Nombre completo" value={p.name} onChange={e=>updateP('name', e.target.value)}/>
                        </Field>
                        <Field label="Correo" optional>
                          <input type="email" placeholder="correo@" value={p.email} onChange={e=>updateP('email', e.target.value)}/>
                        </Field>
                      </div>
                    )
                  })}
                </div>
              )}

              {error && <div className="eb-error"><AlertCircle style={{width:14,height:14}}/> {error}</div>}
            </div>
          )}
        </div>

        {/* Mobile bottom nav */}
        {!result && (
          <nav className="eb-bnav">
            <div className="eb-bnav-item is-active"><CalendarIcon style={{width:18,height:18}}/><span>Reservar</span></div>
            <div className="eb-bnav-item"><ClipboardList style={{width:18,height:18}}/><span>Mis reservas</span></div>
            <div className="eb-bnav-item"><UserIcon style={{width:18,height:18}}/><span>Perfil</span></div>
          </nav>
        )}

        {/* Sticky CTA (mobile only) */}
        {!result && (
          <div className="eb-mcta">
            <button className="eb-mcta-btn" disabled={!canNext||isPending} onClick={goNext} style={{background:canNext&&!isPending?mt.ctaBg:alpha(mt.text,.12),color:canNext&&!isPending?mt.ctaFg:alpha(mt.text,.35)}}>
              {isPending ? <><Loader2 className="eb-spin" style={{width:15,height:15}}/> Confirmando</>
                : step==='confirm' ? <>Confirmar reserva <ArrowRight style={{width:15,height:15}}/></>
                : <>Continuar <ArrowRight style={{width:15,height:15}}/></>}
            </button>
          </div>
        )}
      </main>

      {/* ──────── RIGHT SUMMARY (desktop) ──────── */}
      {!result && (
        <aside className="eb-summary">
          <div className="eb-summary-inner">
            <p className="eb-summary-kicker">Tu reserva</p>

            <div className="eb-summary-biz">
              <div className="eb-summary-mark" style={{background:alpha(ac,.12)}}>
                <BrandIcon style={{width:14,height:14,color:ac}}/>
              </div>
              <div>
                <p>{tenant.name}</p>
                <em>{tenant.business_type}</em>
              </div>
            </div>

            <div className="eb-summary-lines">
              {summarySvc ? (
                <>
                  <div className="eb-summary-row">
                    <span>Servicio</span>
                    <span>{summarySvc.name}</span>
                  </div>
                  <div className="eb-summary-row eb-summary-amt">
                    <span></span>
                    <strong>${fmt(Number(summarySvc.price))}</strong>
                  </div>
                  <div className="eb-summary-row">
                    <span>Duración</span>
                    <span>{totalDur} min</span>
                  </div>
                </>
              ) : (
                <div className="eb-summary-empty">Selecciona un servicio para ver el resumen.</div>
              )}
              {sStaff && (
                <div className="eb-summary-row">
                  <span>{vertical==='barberia'?'Barbero':'Profesional'}</span>
                  <span>{sStaff.full_name}</span>
                </div>
              )}
              {date && (
                <div className="eb-summary-row">
                  <span>Fecha</span>
                  <span style={{textTransform:'capitalize'}}>{format(date,"EEE d 'de' MMM",{locale:es})}</span>
                </div>
              )}
              {perTimes[0] && (
                <div className="eb-summary-row">
                  <span>Hora</span>
                  <span>{perTimes[0]}</span>
                </div>
              )}
            </div>

            <div className="eb-summary-total">
              <span>Total</span>
              <strong>${fmt(totalPrice)}</strong>
            </div>

            <button className="eb-summary-cta" disabled={!canNext||isPending} onClick={goNext} style={{background:canNext&&!isPending?'#0A0A0A':'rgba(0,0,0,.08)',color:canNext&&!isPending?'#FFFFFF':'rgba(0,0,0,.3)'}}>
              {isPending ? <><Loader2 className="eb-spin" style={{width:15,height:15}}/> Confirmando</>
                : step==='confirm' ? <>Confirmar reserva <ArrowRight style={{width:15,height:15}}/></>
                : <>Continuar <ArrowRight style={{width:15,height:15}}/></>}
            </button>

            <div className="eb-summary-perks">
              {[
                'Confirmación inmediata',
                'Puedes reprogramar tu cita',
                'Atención 100% personalizada',
              ].map(t=>(
                <div key={t} className="eb-summary-perk">
                  <CheckCircle2 style={{width:13,height:13,color:'#9A9690'}}/>
                  <span>{t}</span>
                </div>
              ))}
            </div>
          </div>
        </aside>
      )}

      {/* Group sheet (single-mode) */}
      {showGroupSheet && (
        <div className="eb-sheet" onClick={()=>setSGS(false)}>
          <div className="eb-sheet-card" onClick={e=>e.stopPropagation()}>
            <div className="eb-sheet-head">
              <p>¿Para cuántas personas?</p>
              <button onClick={()=>setSGS(false)} className="eb-sheet-x"><X style={{width:16,height:16}}/></button>
            </div>
            <div className="eb-count">
              {[1,2,3,4].map(n=>{
                const sel=groupSize===n
                return (
                  <button key={n} onClick={()=>{setGS(n);if(n>1){setSGS(false);setStepIdx(0)}}}
                    className={'eb-count-btn'+(sel?' is-sel':'')}>
                    <span>{n}</span>
                    <em>{n===1?'persona':'personas'}</em>
                  </button>
                )
              })}
            </div>
            <p className="eb-sheet-note">Si eliges más de 1 persona se añadirá un paso al inicio para elegir el tipo de reserva grupal.</p>
          </div>
        </div>
      )}

      {/* ──────── STYLES ──────── */}
      <style>{`
        .eb-root{
          --ac:${ac}; --ac-fg:${fgc};
          --bg:#F8F7F5; --card:#FFFFFF; --text:#0A0A0A; --sub:#6B6661; --mut:#9A9690; --dim:#C8C5BE;
          --line:rgba(10,10,10,.07); --line-2:rgba(10,10,10,.04);
          display:grid; grid-template-columns:380px 1fr 340px; height:100dvh; overflow:hidden;
          background:var(--bg); color:var(--text);
          font-family:"Inter","SF Pro Text",-apple-system,system-ui,sans-serif;
          -webkit-font-smoothing:antialiased; font-feature-settings:"ss01","cv11";
        }
        .eb-root *{box-sizing:border-box; -webkit-tap-highlight-color:transparent}

        /* ── EDITORIAL (fija, no se mueve al scroll del contenido) ── */
        .eb-editorial{background-size:cover;background-position:center;color:#FFF;padding:56px 40px;display:flex;flex-direction:column;justify-content:space-between;position:relative;height:100dvh;overflow:hidden}
        .eb-edit-body{margin-top:auto}
        .eb-edit-title{font-size:42px;line-height:1.02;letter-spacing:-.035em;font-weight:300;color:#FFF;margin:0 0 14px;font-family:"Inter",serif}
        .eb-edit-sub{font-size:18px;line-height:1.35;color:rgba(255,255,255,.78);font-weight:300;margin:0;letter-spacing:-.01em}
        .eb-edit-perks{display:flex;flex-direction:column;gap:10px;margin-top:36px}
        .eb-edit-perk{display:flex;align-items:center;gap:9px;font-size:12px;color:rgba(255,255,255,.65);font-weight:400;letter-spacing:-.005em}

        /* ── MAIN ── */
        .eb-main{display:flex;flex-direction:column;min-width:0;background:var(--bg);position:relative}
        .eb-stepper{display:flex;align-items:center;justify-content:space-between;padding:28px 56px 20px;border-bottom:1px solid var(--line-2);flex-shrink:0}
        .eb-stepper-row{display:flex;align-items:center;gap:36px}
        .eb-stepper-item{display:flex;align-items:center;gap:10px}
        .eb-stepper-num{width:24px;height:24px;border-radius:50%;background:#EFECE6;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:600;border-bottom:1.5px solid;transition:.18s}
        .eb-stepper-num.is-active{background:#0A0A0A;color:#FFF !important;border-color:#0A0A0A}
        .eb-stepper-num.is-done{background:#0A0A0A;color:#FFF !important}
        .eb-stepper-label{font-size:13px;color:var(--mut);letter-spacing:-.01em;transition:.18s}
        .eb-stepper-label.is-active{color:var(--text);font-weight:500}
        .eb-cancel{font-size:12px;color:var(--sub);text-decoration:none;padding:7px 14px;border-radius:8px;background:#EFECE6;font-weight:500}
        .eb-cancel:hover{background:#E6E2DA}

        .eb-mhead{display:none}
        .eb-body{flex:1;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch}
        .eb-body::-webkit-scrollbar{display:none}

        .eb-step{max-width:680px;padding:34px 56px 60px}
        .eb-step-head{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:24px}
        .eb-h2{font-size:30px;line-height:1.08;letter-spacing:-.025em;font-weight:600;color:var(--text);margin:0 0 8px}
        .eb-sub{font-size:14px;color:var(--sub);margin:0 0 26px;line-height:1.5}
        .eb-section-label{font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--mut);font-weight:600;margin:0 0 14px}
        .eb-pill-ghost{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--sub);background:#FFF;border:1px solid var(--line);border-radius:999px;padding:7px 14px;cursor:pointer;font-family:inherit;transition:.15s}
        .eb-pill-ghost:hover{border-color:var(--text);color:var(--text)}

        /* Banner CTA "Reservar para varios" — visible y llamativo */
        .eb-group-cta{display:flex;align-items:center;gap:14px;width:100%;padding:14px 18px;border-radius:16px;border:1.5px solid;cursor:pointer;font-family:inherit;text-align:left;transition:.18s;margin-bottom:22px}
        .eb-group-cta:hover{transform:translateY(-1px);box-shadow:0 8px 24px rgba(0,0,0,.06)}
        .eb-group-cta-ic{width:38px;height:38px;border-radius:11px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
        .eb-group-cta-text{flex:1;min-width:0}
        .eb-group-cta-text p{font-size:14.5px;font-weight:600;margin:0 0 2px;letter-spacing:-.01em}
        .eb-group-cta-text em{font-size:12.5px;color:var(--sub);font-style:normal;line-height:1.4}
        .eb-group-cta-arrow{flex-shrink:0;display:flex;align-items:center}

        /* Chips */
        .eb-chips{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:24px}
        .eb-chip{font-size:13px;font-weight:500;padding:8px 16px;border-radius:999px;border:1px solid var(--line);background:#FFF;color:var(--sub);cursor:pointer;font-family:inherit;letter-spacing:-.005em;transition:.15s}
        .eb-chip:hover{border-color:rgba(0,0,0,.18);color:var(--text)}
        .eb-chip.is-sel{background:#0A0A0A;color:#FFF;border-color:#0A0A0A}

        /* Services */
        .eb-svcs{display:flex;flex-direction:column;gap:10px}
        .eb-svc{display:flex;align-items:center;gap:16px;padding:14px;background:#FFF;border:1px solid var(--line);border-radius:18px;cursor:pointer;font-family:inherit;text-align:left;width:100%;transition:.18s;box-shadow:0 1px 2px rgba(0,0,0,.01)}
        .eb-svc:hover{border-color:rgba(0,0,0,.18);transform:translateY(-1px);box-shadow:0 4px 16px rgba(0,0,0,.04)}
        .eb-svc.is-sel{border-color:#0A0A0A;box-shadow:0 0 0 1px #0A0A0A,0 6px 20px rgba(0,0,0,.06)}
        .eb-svc-img{width:64px;height:64px;border-radius:14px;background-size:cover;background-position:center;flex-shrink:0;background-color:#EFECE6}
        .eb-svc-body{flex:1;min-width:0}
        .eb-svc-name{font-size:15px;font-weight:600;letter-spacing:-.015em;color:var(--text);margin:0 0 3px}
        .eb-svc-desc{font-size:12.5px;color:var(--sub);margin:0 0 7px;line-height:1.45;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical}
        .eb-svc-meta{display:flex;align-items:center;gap:14px;font-size:12px;color:var(--mut)}
        .eb-svc-meta span{display:inline-flex;align-items:center;gap:5px}
        .eb-svc-meta strong{color:var(--text);font-weight:600}
        .eb-svc-add{width:32px;height:32px;border-radius:50%;border:1px solid;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:.18s}

        /* Group per-person */
        .eb-persons-svcs{display:flex;flex-direction:column;gap:14px}
        .eb-pcard{background:#FFF;border:1px solid var(--line);border-radius:18px;overflow:hidden}
        .eb-pcard-head{display:flex;align-items:center;gap:10px;padding:14px 18px;background:#FAF8F4;border-bottom:1px solid var(--line-2)}
        .eb-pcard-num{width:22px;height:22px;border-radius:7px;background:#0A0A0A;color:#FFF;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center}
        .eb-pcard-title{font-size:13px;font-weight:600;color:var(--text)}
        .eb-pcard-sel{margin-left:auto;font-size:12px;color:var(--ac);font-weight:600}
        .eb-pcard-list{padding:6px 0}
        .eb-pcard-svc{display:flex;align-items:center;justify-content:space-between;padding:12px 18px;width:100%;background:transparent;border:none;cursor:pointer;font-family:inherit;text-align:left;transition:.15s}
        .eb-pcard-svc:hover{background:rgba(0,0,0,.02)}
        .eb-pcard-svc.is-sel{background:rgba(0,0,0,.025)}
        .eb-pcard-info{display:flex;align-items:center;gap:10px}
        .eb-pcard-info p{font-size:13.5px;color:var(--text);margin:0;font-weight:500}
        .eb-pcard-info em{font-size:11.5px;color:var(--mut);font-style:normal;display:block;margin-top:2px}
        .eb-pcard-dot{width:18px;height:18px;border-radius:50%;border:1.5px solid;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:.15s}
        .eb-pcard-svc span:last-child{font-size:14.5px;font-weight:600;flex-shrink:0}

        /* Persons count */
        .eb-count{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:32px}
        .eb-count-btn{background:#FFF;border:1px solid var(--line);border-radius:18px;padding:18px 8px;cursor:pointer;font-family:inherit;transition:.18s;display:flex;flex-direction:column;align-items:center;gap:4px}
        .eb-count-btn:hover{border-color:rgba(0,0,0,.18)}
        .eb-count-btn.is-sel{background:#0A0A0A;border-color:#0A0A0A}
        .eb-count-btn span{font-size:24px;font-weight:700;color:var(--text);letter-spacing:-.025em}
        .eb-count-btn.is-sel span{color:#FFF}
        .eb-count-btn em{font-size:10.5px;color:var(--mut);font-style:normal;letter-spacing:.02em}
        .eb-count-btn.is-sel em{color:rgba(255,255,255,.55)}

        /* Type rows */
        .eb-types{display:flex;flex-direction:column;gap:8px}
        .eb-type-row{display:flex;align-items:center;gap:14px;padding:16px;background:#FFF;border:1px solid var(--line);border-radius:14px;cursor:pointer;font-family:inherit;text-align:left;transition:.18s;width:100%}
        .eb-type-row:hover{border-color:rgba(0,0,0,.18)}
        .eb-type-ic{width:36px;height:36px;border-radius:10px;background:#F4F1EB;display:flex;align-items:center;justify-content:center;flex-shrink:0}
        .eb-type-text{flex:1}
        .eb-type-text p{font-size:14px;font-weight:600;color:var(--text);margin:0}
        .eb-type-text em{font-size:12px;color:var(--sub);font-style:normal}
        .eb-type-dot{width:22px;height:22px;border-radius:50%;border:1.5px solid;display:flex;align-items:center;justify-content:center;flex-shrink:0}

        /* Staff */
        .eb-auto-card{display:flex;gap:14px;padding:18px;background:#FFF;border:1px solid var(--line);border-radius:18px}
        .eb-auto-ic{width:38px;height:38px;border-radius:11px;background:${alpha(ac,.1)};display:flex;align-items:center;justify-content:center;flex-shrink:0}
        .eb-auto-card p{font-size:14px;font-weight:600;color:var(--text);margin:0 0 4px}
        .eb-auto-card em{font-size:12px;color:var(--sub);font-style:normal;line-height:1.5}
        .eb-staff-list{display:flex;flex-direction:column;gap:8px}
        .eb-staff-note{display:flex;align-items:center;gap:7px;padding:9px 13px;background:${alpha(ac,.06)};color:var(--ac);border-radius:10px;font-size:12px;margin-bottom:8px;font-weight:500}
        .eb-staff-row{display:flex;align-items:center;gap:14px;padding:12px 14px;background:#FFF;border:1px solid var(--line);border-radius:16px;cursor:pointer;font-family:inherit;text-align:left;transition:.18s;width:100%}
        .eb-staff-row:hover{border-color:rgba(0,0,0,.18)}
        .eb-staff-row.is-sel{border-color:#0A0A0A;box-shadow:0 0 0 1px #0A0A0A}
        .eb-staff-av{width:46px;height:46px;border-radius:50%;background-size:cover;background-position:center;flex-shrink:0;background-color:#F4F1EB;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;color:var(--text)}
        .eb-staff-av-auto{background:#F4F1EB}
        .eb-staff-info{flex:1;min-width:0}
        .eb-staff-info p{font-size:14px;font-weight:600;color:var(--text);margin:0 0 3px;letter-spacing:-.01em}
        .eb-staff-info em{font-size:12px;color:var(--sub);font-style:normal;display:flex;align-items:center;gap:10px}
        .eb-rating{display:inline-flex;align-items:center;gap:3px;color:var(--text);font-weight:600}
        .eb-star{color:#E8C97E;font-size:12px}
        .eb-staff-spec{color:var(--mut)}
        .eb-staff-add{width:32px;height:32px;border-radius:50%;border:1px solid rgba(0,0,0,.1);display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:.18s}

        /* Calendar / Times */
        .eb-cal-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px}
        .eb-cal-month{font-size:14px;font-weight:600;text-transform:capitalize;color:var(--text);letter-spacing:-.01em}
        .eb-cal-nav{width:32px;height:32px;border-radius:10px;background:#FFF;border:1px solid var(--line);cursor:pointer;display:flex;align-items:center;justify-content:center;color:var(--text);transition:.15s}
        .eb-cal-nav:hover:not(:disabled){background:#0A0A0A;color:#FFF;border-color:#0A0A0A}
        .eb-cal-nav:disabled{opacity:.3;cursor:not-allowed}
        .eb-week{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-bottom:24px}
        .eb-week-day{display:flex;flex-direction:column;align-items:center;gap:5px;padding:10px 4px;border-radius:14px;background:#FFF;border:1px solid var(--line);cursor:pointer;font-family:inherit;transition:.15s}
        .eb-week-day:hover:not(:disabled){border-color:rgba(0,0,0,.18)}
        .eb-week-day.is-active{background:#0A0A0A;border-color:#0A0A0A}
        .eb-week-day.is-today:not(.is-active){border-color:var(--ac)}
        .eb-week-day.is-past{opacity:.3;cursor:not-allowed}
        .eb-week-day.is-closed{opacity:.4;cursor:not-allowed;background:repeating-linear-gradient(135deg,#FFF 0 6px,#F4F0EA 6px 12px)}
        .eb-week-day.is-closed .eb-week-num{color:var(--mut);text-decoration:line-through}
        .eb-week-dow{font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;color:var(--mut)}
        .eb-week-num{font-size:17px;font-weight:700;color:var(--text);letter-spacing:-.025em;line-height:1}
        .eb-week-day.is-active .eb-week-dow{color:rgba(255,255,255,.5)}
        .eb-week-day.is-active .eb-week-num{color:#FFF}

        .eb-period{display:flex;gap:4px;padding:3px;background:#EFECE6;border-radius:12px;margin-bottom:18px}
        .eb-period-tab{flex:1;padding:9px 0;border-radius:9px;border:none;background:transparent;color:var(--sub);font-family:inherit;font-size:13px;font-weight:500;cursor:pointer;transition:.18s;display:inline-flex;align-items:center;justify-content:center;gap:6px}
        .eb-period-tab.is-sel{background:#FFF;color:var(--text);box-shadow:0 1px 3px rgba(0,0,0,.06);font-weight:600}
        .eb-period-tab em{font-size:10px;font-style:normal;color:var(--mut);font-weight:600}
        .eb-times{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
        .eb-time{height:46px;border-radius:12px;border:1px solid var(--line);background:#FFF;color:var(--text);font-family:inherit;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums;cursor:pointer;transition:.15s}
        .eb-time:hover{border-color:rgba(0,0,0,.22)}
        .eb-time.is-sel{background:#0A0A0A;color:#FFF;border-color:#0A0A0A}

        .eb-gopts{display:flex;flex-direction:column;gap:8px}
        .eb-gopt{padding:16px 18px;background:#FFF;border:1px solid var(--line);border-radius:14px;cursor:pointer;font-family:inherit;text-align:left;transition:.18s}
        .eb-gopt.is-sel{border-color:#0A0A0A;box-shadow:0 0 0 1px #0A0A0A}
        .eb-gopt-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px}
        .eb-gopt-tag{font-size:10px;font-weight:600;letter-spacing:.05em;padding:3px 10px;border-radius:999px;border:1px solid;text-transform:uppercase}
        .eb-gopt-head strong{font-size:17px;font-weight:700;color:var(--text);letter-spacing:-.02em}
        .eb-gopt em{font-size:11.5px;color:var(--sub);font-style:normal}

        .eb-empty{padding:32px;text-align:center;background:#FFF;border:1px solid var(--line);border-radius:14px;color:var(--mut);font-size:13px}

        /* Confirm step / review */
        .eb-rev{background:#FFF;border:1px solid var(--line);border-radius:18px;padding:18px;margin-bottom:24px}
        .eb-rev-biz{display:flex;align-items:center;gap:12px;padding-bottom:14px;border-bottom:1px solid var(--line-2);margin-bottom:14px}
        .eb-rev-biz-mark{width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
        .eb-rev-biz p{font-size:14px;font-weight:600;color:var(--text);margin:0;letter-spacing:-.01em}
        .eb-rev-biz em{font-size:11.5px;color:var(--mut);font-style:normal}
        .eb-rev-line{display:flex;justify-content:space-between;align-items:center;font-size:13px;padding:7px 0}
        .eb-rev-line>span:first-child{color:var(--mut)}
        .eb-rev-line>span:last-child{color:var(--text);font-weight:500;text-align:right}
        .eb-rev-line em{font-style:normal;color:var(--sub);margin-left:6px;font-weight:400}
        .eb-rev-total{display:flex;justify-content:space-between;align-items:center;padding-top:14px;margin-top:8px;border-top:1px solid var(--line-2)}
        .eb-rev-total span{font-size:13px;color:var(--mut)}
        .eb-rev-total strong{font-size:20px;font-weight:700;color:var(--text);letter-spacing:-.025em}

        /* Forms */
        .eb-form{display:flex;flex-direction:column;gap:18px}
        .eb-field{position:relative}
        .eb-field-label{display:block;font-size:10.5px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:var(--mut);margin:0 0 8px}
        .eb-field-label em{font-style:normal;color:var(--dim);letter-spacing:0;text-transform:none;font-weight:400}
        .eb-root input,.eb-root textarea{width:100%;background:#FFF;border:1px solid var(--line);border-radius:12px;padding:13px 14px;font-size:15px;color:var(--text);font-family:inherit;outline:none;transition:.18s;-webkit-appearance:none;resize:none;line-height:1.4}
        .eb-root input:focus,.eb-root textarea:focus{border-color:#0A0A0A;background:#FFF}
        .eb-root input::placeholder,.eb-root textarea::placeholder{color:var(--dim)}
        .eb-spin{position:absolute;right:14px;top:50%;transform:translateY(-50%);animation:eb-spin 1s linear infinite}
        .eb-hint{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--sub);margin-top:-10px}
        .eb-error{display:flex;gap:8px;padding:12px 14px;border-radius:12px;background:rgba(232,103,90,.06);border:1px solid rgba(232,103,90,.18);color:#C44035;font-size:13px;margin-top:14px;align-items:center}

        .eb-pform{background:#FFF;border:1px solid var(--line);border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:14px}
        .eb-pform-head{display:flex;align-items:center;gap:10px;font-size:13px;font-weight:600;color:var(--text);padding-bottom:10px;border-bottom:1px solid var(--line-2)}
        .eb-pform-head em{margin-left:auto;font-style:normal;font-weight:500;color:var(--ac);font-size:12px}

        /* Confirmation */
        .eb-confirm{max-width:420px;margin:0 auto;padding:60px 28px 60px;display:flex;flex-direction:column;align-items:center;text-align:center}
        .eb-confirm-icon{width:92px;height:92px;border-radius:50%;border:1.5px solid;display:flex;align-items:center;justify-content:center;margin-bottom:28px;position:relative;background:#FFF}
        .eb-confetti{position:absolute;inset:0;pointer-events:none}
        .eb-confetti i{position:absolute;left:50%;top:50%;width:5px;height:5px;border-radius:1px;transform-origin:center 50px;display:block;animation:eb-pop .6s ease-out backwards}
        .eb-confetti i:nth-child(1){animation-delay:.05s}
        .eb-confetti i:nth-child(2){animation-delay:.1s}
        .eb-confetti i:nth-child(3){animation-delay:.15s}
        .eb-confetti i:nth-child(4){animation-delay:.2s}
        .eb-confetti i:nth-child(5){animation-delay:.05s}
        .eb-confetti i:nth-child(6){animation-delay:.1s}
        .eb-confetti i:nth-child(7){animation-delay:.15s}
        .eb-confetti i:nth-child(8){animation-delay:.2s}
        .eb-confirm-kicker{font-size:24px;font-weight:700;color:var(--text);letter-spacing:-.025em;margin:0 0 14px}
        .eb-confirm-when{font-size:14px;color:var(--sub);line-height:1.7;margin:0 0 36px}
        .eb-confirm-when strong{color:var(--text);font-weight:600;text-transform:capitalize}
        .eb-confirm-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;width:100%;max-width:280px;height:48px;border-radius:14px;font-family:inherit;font-size:14px;font-weight:600;cursor:pointer;border:1px solid var(--line);background:#FFF;color:var(--text);transition:.18s;margin-bottom:12px}
        .eb-confirm-btn.ghost{background:#FFF}
        .eb-confirm-btn.ghost:hover{border-color:var(--text)}
        .eb-confirm-btn.solid{background:#0A0A0A;color:#FFF;border-color:#0A0A0A;margin-top:8px}
        .eb-confirm-code{width:100%;max-width:280px;padding:14px;background:#F4F1EB;border-radius:14px;margin-bottom:6px;text-align:left}
        .eb-confirm-code-label{font-size:10.5px;font-weight:600;letter-spacing:.1em;text-transform:uppercase;color:var(--mut);margin:0 0 4px}
        .eb-confirm-code-val{font-size:17px;font-weight:700;color:var(--text);font-family:"SF Mono",monospace;letter-spacing:.04em;margin:0}

        /* ── RIGHT SUMMARY ── */
        .eb-summary{padding:28px 28px 28px 0;background:var(--bg);overflow-y:auto}
        .eb-summary::-webkit-scrollbar{display:none}
        .eb-summary-inner{background:#FFF;border:1px solid var(--line);border-radius:18px;padding:22px}
        .eb-summary-kicker{font-size:11px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:var(--mut);margin:0 0 14px}
        .eb-summary-biz{display:flex;align-items:center;gap:12px;padding-bottom:16px;border-bottom:1px solid var(--line-2);margin-bottom:16px}
        .eb-summary-mark{width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
        .eb-summary-biz p{font-size:13.5px;font-weight:600;color:var(--text);margin:0;letter-spacing:-.005em}
        .eb-summary-biz em{font-size:11.5px;color:var(--mut);font-style:normal}
        .eb-summary-lines{display:flex;flex-direction:column;gap:6px;min-height:120px}
        .eb-summary-row{display:flex;justify-content:space-between;align-items:baseline;font-size:13px;gap:14px}
        .eb-summary-row>span:first-child{color:var(--mut)}
        .eb-summary-row>span:last-child{color:var(--text);font-weight:500;text-align:right}
        .eb-summary-amt strong{font-size:14px;font-weight:600;color:var(--text)}
        .eb-summary-empty{font-size:12.5px;color:var(--dim);padding:18px 0;line-height:1.5}
        .eb-summary-total{display:flex;justify-content:space-between;align-items:center;padding-top:16px;margin-top:14px;border-top:1px solid var(--line-2)}
        .eb-summary-total span{font-size:13px;color:var(--text);font-weight:500}
        .eb-summary-total strong{font-size:22px;font-weight:700;color:var(--text);letter-spacing:-.025em}
        .eb-summary-cta{margin-top:18px;width:100%;height:48px;border-radius:14px;border:none;cursor:pointer;font-family:inherit;font-size:14px;font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:8px;letter-spacing:-.005em;transition:.18s}
        .eb-summary-cta:disabled{cursor:not-allowed}
        .eb-summary-cta:not(:disabled):hover{transform:translateY(-1px);box-shadow:0 8px 24px rgba(0,0,0,.12)}
        .eb-summary-perks{display:flex;flex-direction:column;gap:11px;margin-top:18px;padding:16px;background:#FAF8F4;border-radius:14px}
        .eb-summary-perk{display:flex;align-items:center;gap:9px;font-size:12.5px;color:var(--sub);letter-spacing:-.005em}

        /* ── Mobile sticky CTA + bottom nav (hidden on desktop) ── */
        .eb-mcta,.eb-bnav{display:none}

        /* Sheet */
        .eb-sheet{position:fixed;inset:0;background:rgba(0,0,0,.4);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;z-index:50;animation:eb-fade .15s ease}
        .eb-sheet-card{background:#FFF;border-radius:20px;padding:24px;width:90%;max-width:380px;animation:eb-rise .2s ease}
        .eb-sheet-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:18px}
        .eb-sheet-head p{font-size:17px;font-weight:600;color:var(--text);margin:0;letter-spacing:-.02em}
        .eb-sheet-x{width:30px;height:30px;border-radius:10px;border:1px solid var(--line);background:#FFF;cursor:pointer;display:flex;align-items:center;justify-content:center;color:var(--sub)}
        .eb-sheet-note{font-size:12px;color:var(--mut);line-height:1.5;margin:0}

        @keyframes eb-spin{to{transform:translateY(-50%) rotate(360deg)}}
        @keyframes eb-pop{0%{transform:rotate(var(--r,0)) translateY(-30px) scale(0);opacity:1}100%{transform:rotate(var(--r,0)) translateY(-50px) scale(1);opacity:0}}
        @keyframes eb-fade{from{opacity:0}to{opacity:1}}
        @keyframes eb-rise{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}}

        /* ── RESPONSIVE ── */
        @media (max-width:1280px){
          .eb-root{grid-template-columns:320px 1fr 300px}
          .eb-editorial{padding:44px 28px}
          .eb-edit-title{font-size:34px}
          .eb-step{padding:30px 36px 60px}
          .eb-stepper{padding:24px 36px 18px}
          .eb-summary{padding:24px 24px 24px 0}
        }
        @media (max-width:1100px){
          .eb-root{grid-template-columns:1fr 320px}
          .eb-editorial{display:none}
          .eb-summary{padding:24px 24px 24px 0}
          .eb-step{padding:30px 30px 60px}
          .eb-stepper{padding:24px 30px 18px}
        }
        @media (max-width:820px){
          .eb-root{
            grid-template-columns:1fr;
            background:var(--m-bg);
            color:var(--m-text);
            --bg:var(--m-bg); --card:var(--m-card);
            --text:var(--m-text); --sub:var(--m-sub); --mut:var(--m-mut); --dim:var(--m-dim);
            --line:var(--m-line); --line-2:var(--m-line-alt);
          }
          .eb-editorial,.eb-summary,.eb-stepper{display:none}
          .eb-main{height:100dvh}
          .eb-mhead{display:flex;align-items:center;justify-content:space-between;padding:14px 18px;background:var(--m-bg);border-bottom:1px solid var(--m-line);flex-shrink:0;position:relative;z-index:5}
          .eb-mback{width:34px;height:34px;border-radius:10px;background:var(--m-card-alt);border:none;color:var(--m-text);cursor:pointer;display:flex;align-items:center;justify-content:center;text-decoration:none}
          .eb-mhead-pills{display:flex;gap:4px}
          .eb-mhead-pill{height:4px;border-radius:999px;transition:.25s}
          .eb-mhead-step{font-size:11px;color:var(--m-mut);font-weight:500;letter-spacing:.04em}
          .eb-body{padding-bottom:160px}
          .eb-step{max-width:none;padding:24px 20px 20px}
          .eb-step-head{flex-direction:column;align-items:flex-start;gap:10px}
          .eb-h2{font-size:24px;letter-spacing:-.02em}
          .eb-sub{font-size:13.5px}
          .eb-svc,.eb-staff-row,.eb-rev,.eb-pcard,.eb-auto-card,.eb-type-row,.eb-pform,.eb-week-day,.eb-time,.eb-gopt{background:var(--m-card);border-color:var(--m-line)}
          .eb-svc.is-sel,.eb-staff-row.is-sel,.eb-gopt.is-sel{border-color:var(--m-sel-border);box-shadow:0 0 0 1px var(--m-sel-border)}
          .eb-svc-add{background:var(--m-card-alt) !important;color:var(--m-text) !important;border-color:transparent !important}
          .eb-svc.is-sel .eb-svc-add{background:var(--ac) !important;color:var(--ac-fg) !important}
          .eb-staff-add{background:var(--m-card-alt);color:var(--m-text);border-color:transparent}
          .eb-staff-row.is-sel .eb-staff-add{background:var(--ac);color:var(--ac-fg)}
          .eb-week-day.is-active{background:var(--ac);border-color:var(--ac)}
          .eb-week-day.is-active .eb-week-num,.eb-week-day.is-active .eb-week-dow{color:var(--ac-fg)}
          .eb-week-day.is-today:not(.is-active){border-color:var(--ac)}
          .eb-time.is-sel{background:var(--ac);color:var(--ac-fg);border-color:var(--ac)}
          .eb-period{background:var(--m-card-alt)}
          .eb-period-tab.is-sel{background:var(--m-card);color:var(--m-text)}
          .eb-period-tab em{color:var(--m-mut)}
          .eb-period-tab.is-sel em{color:var(--m-text)}
          .eb-chip{background:var(--m-chip-bg);border-color:var(--m-chip-border);color:var(--m-sub)}
          .eb-chip.is-sel{background:var(--m-chip-sel-bg);color:var(--m-chip-sel-fg);border-color:var(--m-chip-sel-bg)}
          .eb-count-btn{background:var(--m-card);border-color:var(--m-line)}
          .eb-count-btn.is-sel{background:var(--ac);border-color:var(--ac)}
          .eb-count-btn.is-sel span,.eb-count-btn.is-sel em{color:var(--ac-fg)}
          .eb-cal-nav{background:var(--m-card);border-color:var(--m-line);color:var(--m-text)}
          .eb-cal-nav:hover:not(:disabled){background:var(--m-text);color:var(--m-bg)}
          .eb-pcard-head{background:var(--m-card-alt)}
          .eb-empty{background:var(--m-card);border-color:var(--m-line);color:var(--m-mut)}
          .eb-root input,.eb-root textarea{background:var(--m-input);border-color:var(--m-line);color:var(--m-text)}
          .eb-root input:focus,.eb-root textarea:focus{border-color:var(--ac)}
          .eb-confirm-btn{background:var(--m-card);border-color:var(--m-line);color:var(--m-text)}
          .eb-confirm-btn.solid{background:var(--m-cta-bg);color:var(--m-cta-fg);border-color:var(--m-cta-bg)}
          .eb-confirm-icon{background:var(--m-card-alt)}
          .eb-confirm-code{background:var(--m-card-alt)}
          .eb-confirm-when strong{color:var(--m-text)}
          .eb-pcard-num{background:var(--ac);color:var(--ac-fg)}
          .eb-summary-perks{background:var(--m-perk-bg)}
          .eb-type-ic,.eb-rev-biz-mark,.eb-summary-mark{background:var(--m-card-alt)}
          .eb-staff-av-auto{background:var(--m-card-alt)}
          .eb-stepper-num{background:var(--m-card-alt);color:var(--m-text)}
          .eb-stepper-num.is-active{background:var(--ac);color:var(--ac-fg) !important}
          .eb-cancel{background:var(--m-card-alt);color:var(--m-sub)}

          .eb-mcta{display:flex;position:fixed;bottom:60px;left:0;right:0;padding:14px 20px;background:linear-gradient(180deg,transparent 0%,var(--m-bg) 30%);z-index:6}
          .eb-mcta-btn{flex:1;height:52px;border-radius:14px;border:none;cursor:pointer;font-family:inherit;font-size:14.5px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:8px;letter-spacing:-.005em;transition:.18s}

          .eb-bnav{display:flex;position:fixed;bottom:0;left:0;right:0;background:var(--m-nav-bg);border-top:1px solid var(--m-line);padding:8px 0 calc(8px + env(safe-area-inset-bottom));justify-content:space-around;z-index:7}
          .eb-bnav-item{display:flex;flex-direction:column;align-items:center;gap:3px;color:var(--m-mut);font-size:10.5px;font-weight:500;padding:6px 12px;letter-spacing:.01em}
          .eb-bnav-item.is-active{color:var(--m-text)}

          .eb-confirm{padding:48px 24px}
        }
      `}</style>
    </div>
  )
}

/* ── Field helper ─────────────────────────────────────── */
function Field({ label, required, optional, children }: { label: string; required?: boolean; optional?: boolean; children: React.ReactNode }) {
  return (
    <div className="eb-field">
      <label className="eb-field-label">
        {label}{required && ' *'}{optional && <em> · opcional</em>}
      </label>
      {children}
    </div>
  )
}
