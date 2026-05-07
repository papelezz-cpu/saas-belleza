'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Plus, X, Users, Clock, CheckCircle2, XCircle, CalendarClock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { addToQueue, updateQueueStatus, removeFromQueue, acceptQueueEntry, completeWithPayment } from '@/lib/actions/queue'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import type { Database, QueueStatus } from '@/lib/supabase/types'

/* ── Types ────────────────────────────────────────────────── */
type QueueEntry  = Database['public']['Tables']['queue_entries']['Row']
type Service     = Pick<Database['public']['Tables']['services']['Row'], 'id' | 'name' | 'duration_minutes' | 'price'>
type PayMethod   = 'efectivo' | 'transferencia' | 'tarjeta'
type TodayAppt   = { scheduled_at: string; service_id: string | null; staff_id: string | null; status: string }
type StaffMember = { id: string; full_name: string }
type StaffSvc    = { staff_id: string; service_id: string }
type StaffSched  = { staff_id: string; day_of_week: number; start_time: string; end_time: string; is_working: boolean; break_start: string | null; break_end: string | null }

interface Props {
  entries:        QueueEntry[]
  services:       Service[]
  appointments?:  TodayAppt[]
  staff?:         StaffMember[]
  staffSchedules?: StaffSched[]
  staffServices?: StaffSvc[]
}

/* ── Slot estimation helpers ──────────────────────────────── */
function toMin(t: string) { const [h, m] = t.split(':').map(Number); return h * 60 + m }
function padTime(t: number) { return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` }

type SlotResult = { time: string; staffId: string | null } | null

function estimateQueueSlots(
  waiting:        QueueEntry[],
  services:       Service[],
  appointments:   TodayAppt[],
  allStaff:       StaffMember[],
  staffServices:  StaffSvc[],
  staffSchedules: StaffSched[],
): Map<string, SlotResult> {
  const result  = new Map<string, SlotResult>()
  const now     = new Date()
  const nowMin  = now.getHours() * 60 + now.getMinutes()
  const today   = now.getDay()

  // Real appointment blocks for today
  const real = appointments.map(a => {
    const d   = new Date(a.scheduled_at)
    const s   = d.getHours() * 60 + d.getMinutes()
    const dur = services.find(sv => sv.id === a.service_id)?.duration_minutes ?? 30
    return { staffId: a.staff_id, s, e: s + dur }
  })

  // Virtual blocks from queue entries already assigned in this run
  const virtual: { staffId: string; s: number; e: number }[] = []

  for (const entry of waiting) {
    const dur = services.find(sv => sv.id === entry.service_id)?.duration_minutes ?? 30

    // Eligible staff: those who offer the service, or all staff if no service
    const eligibleIds = entry.service_id
      ? staffServices.filter(ss => ss.service_id === entry.service_id).map(ss => ss.staff_id)
      : allStaff.map(s => s.id)

    let best: { t: number; staffId: string } | null = null

    for (const sid of eligibleIds) {
      const sched = staffSchedules.find(sc => sc.staff_id === sid && sc.day_of_week === today)
      if (!sched || !sched.is_working) continue

      const dayStart = toMin(sched.start_time)
      const dayEnd   = toMin(sched.end_time)
      const brkS     = sched.break_start ? toMin(sched.break_start) : null
      const brkE     = sched.break_end   ? toMin(sched.break_end)   : null

      // Start from now (rounded up to next 30-min boundary)
      const startFrom = Math.max(nowMin, dayStart)
      const rounded   = Math.ceil(startFrom / 30) * 30

      for (let t = rounded; t + dur <= dayEnd; t += 30) {
        if (brkS !== null && brkE !== null && t < brkE && t + dur > brkS) continue
        if (real.some(b => b.staffId === sid && t < b.e && t + dur > b.s)) continue
        if (virtual.some(v => v.staffId === sid && t < v.e && t + dur > v.s)) continue

        if (!best || t < best.t) best = { t, staffId: sid }
        break
      }
    }

    if (best) {
      result.set(entry.id, { time: padTime(best.t), staffId: best.staffId })
      virtual.push({ staffId: best.staffId, s: best.t, e: best.t + dur })
    } else {
      result.set(entry.id, null)
    }
  }

  return result
}

/* ── Status config ────────────────────────────────────────── */
const STATUS_CONFIG: Record<QueueStatus, { label: string; className: string }> = {
  esperando:   { label: 'Esperando',   className: 'bg-amber-500/10 text-amber-400 border-amber-500/20' },
  en_atencion: { label: 'En atención', className: 'bg-[var(--ds-accent-bg)] text-[var(--ds-accent)] border-[var(--ds-accent-line)]' },
  completado:  { label: 'Completado',  className: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' },
  cancelado:   { label: 'Cancelado',   className: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20' },
}

const selectClass = 'flex h-9 w-full rounded-xl border border-white/10 bg-[var(--bg-elevated)] text-[var(--text-primary)] px-3 text-sm focus:outline-none focus:border-[var(--ds-accent)] transition-colors [color-scheme:dark]'

/* ── Main view ────────────────────────────────────────────── */
export function QueueView({ entries, services, appointments = [], staff = [], staffSchedules = [], staffServices = [] }: Props) {
  const [showForm, setShowForm] = useState(false)

  const waiting    = entries.filter(e => e.status === 'esperando').sort((a, b) => a.position - b.position)
  const inProgress = entries.filter(e => e.status === 'en_atencion')
  const done       = entries.filter(e => e.status === 'completado' || e.status === 'cancelado')
    .sort((a, b) => b.arrived_at.localeCompare(a.arrived_at)).slice(0, 10)

  // Compute estimated slots for all waiting entries
  const slots = estimateQueueSlots(waiting, services, appointments, staff, staffServices, staffSchedules)

  const todayStr = new Date().toISOString().slice(0, 10)

  return (
    <div className="space-y-6">

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'En espera',   value: waiting.length,    color: 'text-amber-400' },
          { label: 'En atención', value: inProgress.length, color: 'text-[var(--ds-accent)]' },
          { label: 'Completados', value: entries.filter(e => e.status === 'completado').length, color: 'text-emerald-400' },
        ].map(({ label, value, color }) => (
          <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-5 text-center">
            <p className={`text-4xl font-bold ${color}`}>{value}</p>
            <p className="text-xs text-muted-foreground mt-1">{label}</p>
          </div>
        ))}
      </div>

      <div className="flex justify-end">
        {!showForm && (
          <Button onClick={() => setShowForm(true)}
            className="bg-[var(--ds-accent)] hover:bg-[var(--ds-accent-2)] text-[var(--ds-accent-fg)] shadow-[var(--shadow-accent)] gap-2">
            <Plus className="w-4 h-4" /> Agregar a la fila
          </Button>
        )}
      </div>

      {showForm && <QueueForm services={services} onClose={() => setShowForm(false)} />}

      {/* En atención */}
      {inProgress.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-[var(--ds-accent)]" /> En atención
          </h2>
          {inProgress.map(entry => <QueueCard key={entry.id} entry={entry} services={services} todayStr={todayStr} />)}
        </section>
      )}

      {/* En espera */}
      <section className="space-y-3">
        <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest flex items-center gap-2">
          <Users className="w-3.5 h-3.5" /> En espera ({waiting.length})
        </h2>
        {waiting.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center rounded-2xl border border-dashed border-white/10">
            <div className="p-4 rounded-2xl bg-white/5 mb-3">
              <Users className="w-7 h-7 text-muted-foreground" />
            </div>
            <p className="font-medium">La fila está vacía</p>
            <p className="text-sm text-muted-foreground mt-1">Agrega clientes con el botón de arriba</p>
          </div>
        ) : (
          waiting.map(entry => (
            <QueueCard
              key={entry.id}
              entry={entry}
              services={services}
              estimatedSlot={slots.get(entry.id)}
              todayStr={todayStr}
            />
          ))
        )}
      </section>

      {/* Historial */}
      {done.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">Historial reciente</h2>
          {done.map(entry => <QueueCard key={entry.id} entry={entry} services={services} todayStr={todayStr} />)}
        </section>
      )}
    </div>
  )
}

/* ── Queue card ───────────────────────────────────────────── */
const PAY_OPTIONS: { key: PayMethod; label: string; icon: string }[] = [
  { key: 'efectivo',      label: 'Efectivo',      icon: '💵' },
  { key: 'tarjeta',       label: 'Tarjeta',        icon: '💳' },
  { key: 'transferencia', label: 'Transferencia',  icon: '📱' },
]

function QueueCard({
  entry, services, estimatedSlot, todayStr,
}: {
  entry:          QueueEntry
  services:       Service[]
  estimatedSlot?: SlotResult
  todayStr:       string
}) {
  const [isPending, startTransition] = useTransition()
  const [payStep,   setPayStep]      = useState(false)
  const [payMethod, setPayMethod]    = useState<PayMethod | null>(null)

  const service = services.find(s => s.id === entry.service_id)
  const isDone  = entry.status === 'completado' || entry.status === 'cancelado'
  const time    = format(parseISO(entry.arrived_at), 'HH:mm', { locale: es })
  const config  = STATUS_CONFIG[entry.status]
  const price   = Number(service?.price ?? 0)

  function advance() {
    if (entry.status === 'esperando') {
      const slot = estimatedSlot
      const now  = new Date()
      const scheduledAt = slot
        ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), ...slot.time.split(':').map(Number) as [number,number]).toISOString()
        : now.toISOString()

      startTransition(async () => {
        const result = await acceptQueueEntry(entry.id, entry.service_id, slot?.staffId ?? null, scheduledAt)
        if (result?.error) toast.error(result.error)
        else toast.success('Turno aceptado y horario bloqueado en la agenda')
      })
    } else if (entry.status === 'en_atencion') {
      setPayStep(true)
    }
  }

  function confirmPayment() {
    if (!payMethod) return
    startTransition(async () => {
      const result = await completeWithPayment(entry.id, payMethod, price, entry.service_id)
      if (result?.error) toast.error(result.error)
      else { toast.success('Turno completado e ingreso registrado'); setPayStep(false) }
    })
  }

  function cancel() {
    startTransition(async () => {
      const result = await updateQueueStatus(entry.id, 'cancelado')
      if (result?.error) toast.error(result.error)
    })
  }

  function remove() {
    startTransition(async () => {
      const result = await removeFromQueue(entry.id)
      if (result?.error) toast.error(result.error)
    })
  }

  return (
    <div className={`rounded-2xl border bg-white/5 transition-all ${isDone ? 'opacity-50 border-white/10' : payStep ? 'border-[var(--ds-accent-line)] bg-[var(--ds-accent-bg)]' : 'border-white/10 hover:border-[var(--ds-accent-line)]'}`}>
      <div className="flex items-start justify-between gap-3 p-4">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          {!isDone && (
            <div className="flex items-center justify-center w-9 h-9 rounded-full bg-[var(--ds-accent-bg)] border border-[var(--ds-accent-line)] shrink-0 mt-0.5">
              <span className="text-sm font-bold text-[var(--ds-accent)]">#{entry.position}</span>
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <p className="font-medium text-sm">{entry.customer_name}</p>
              <span className={`text-xs px-2 py-0.5 rounded-full border ${config.className}`}>{config.label}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {service?.name ?? 'Sin servicio'} · Llegó a las {time}
            </p>
            {entry.phone && <p className="text-xs text-muted-foreground">{entry.phone}</p>}

            {/* Estimated slot — only for waiting entries */}
            {entry.status === 'esperando' && (
              <div className={`mt-2 inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg font-medium ${
                estimatedSlot
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                  : 'bg-zinc-500/10 text-zinc-400 border border-zinc-500/20'
              }`}>
                <CalendarClock className="w-3 h-3" />
                {estimatedSlot
                  ? `Disponible a las ${estimatedSlot.time}`
                  : 'Sin horario disponible hoy'}
              </div>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          {!isDone && !payStep ? (
            <>
              <Button size="sm" onClick={advance} disabled={isPending}
                className="bg-[var(--ds-accent)] hover:bg-[var(--ds-accent-2)] text-[var(--ds-accent-fg)] text-xs gap-1">
                <CheckCircle2 className="w-3 h-3" />
                {entry.status === 'esperando'
                  ? (estimatedSlot ? `Atender a las ${estimatedSlot.time}` : 'Atender ahora')
                  : 'Completar'}
              </Button>
              <Button size="sm" variant="outline" onClick={cancel} disabled={isPending}
                className="border-white/10 hover:bg-white/5 text-muted-foreground">
                <XCircle className="w-3.5 h-3.5" />
              </Button>
            </>
          ) : isDone ? (
            <button onClick={remove} disabled={isPending}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition-colors">
              <X className="w-3.5 h-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {/* ── Panel de pago ── */}
      {payStep && (
        <div className="px-4 pb-4 pt-0">
          <div className="border-t border-white/10 pt-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Método de pago
              </p>
              {price > 0 && (
                <p className="text-sm font-bold text-[var(--ds-accent)]">
                  ${Number(price).toLocaleString('es-MX')}
                </p>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 mb-3">
              {PAY_OPTIONS.map(opt => (
                <button key={opt.key} type="button"
                  onClick={() => setPayMethod(opt.key)}
                  className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border transition-all cursor-pointer ${
                    payMethod === opt.key
                      ? 'border-[var(--ds-accent)] bg-[var(--ds-accent-bg)] text-[var(--ds-accent)]'
                      : 'border-white/10 hover:border-white/20 text-muted-foreground'
                  }`}
                >
                  <span className="text-lg">{opt.icon}</span>
                  <span className="text-xs font-medium">{opt.label}</span>
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => { setPayStep(false); setPayMethod(null) }}
                className="flex-1 border-white/10 hover:bg-white/5 text-xs">
                Cancelar
              </Button>
              <Button size="sm" onClick={confirmPayment}
                disabled={!payMethod || isPending}
                className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs gap-1">
                <CheckCircle2 className="w-3 h-3" />
                {isPending ? 'Registrando...' : 'Confirmar cobro'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/* ── Queue form ───────────────────────────────────────────── */
function QueueForm({ services, onClose }: { services: Service[]; onClose: () => void }) {
  const [isPending, startTransition] = useTransition()

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    startTransition(async () => {
      const result = await addToQueue(formData)
      if (result?.error) toast.error(result.error)
      else { toast.success('Turno agregado'); onClose() }
    })
  }

  return (
    <div className="rounded-2xl border border-[var(--ds-accent-line)] bg-violet-500/5 p-6">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center justify-between">
          <p className="font-semibold">Agregar a la fila</p>
          <button type="button" onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="customer_name" className="text-xs text-muted-foreground">Nombre *</Label>
            <Input id="customer_name" name="customer_name" placeholder="Nombre del cliente" required autoFocus
              className="bg-white/5 border-white/10 focus:border-[var(--ds-accent)]" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="phone" className="text-xs text-muted-foreground">Teléfono</Label>
            <Input id="phone" name="phone" placeholder="555-0000"
              className="bg-white/5 border-white/10 focus:border-[var(--ds-accent)]" />
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="service_id" className="text-xs text-muted-foreground">Servicio</Label>
            <select id="service_id" name="service_id" className={selectClass}>
              <option value="">Sin especificar</option>
              {services.map(s => <option key={s.id} value={s.id}>{s.name} · {s.duration_minutes} min</option>)}
            </select>
          </div>
        </div>
        <div className="flex gap-2 pt-2 border-t border-white/10">
          <Button type="button" variant="outline" onClick={onClose} disabled={isPending}
            className="flex-1 border-white/10 hover:bg-white/5">Cancelar</Button>
          <Button type="submit" disabled={isPending}
            className="flex-1 bg-[var(--ds-accent)] hover:bg-[var(--ds-accent-2)] text-[var(--ds-accent-fg)] shadow-[var(--shadow-accent)]">
            {isPending ? 'Agregando...' : 'Agregar turno'}
          </Button>
        </div>
      </form>
    </div>
  )
}
