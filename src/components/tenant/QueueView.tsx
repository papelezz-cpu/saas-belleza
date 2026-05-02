'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Plus, X, Users, Clock, CheckCircle2, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { addToQueue, updateQueueStatus, removeFromQueue } from '@/lib/actions/queue'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import type { Database, QueueStatus } from '@/lib/supabase/types'

type QueueEntry = Database['public']['Tables']['queue_entries']['Row']
type Service    = Pick<Database['public']['Tables']['services']['Row'], 'id' | 'name' | 'duration_minutes'>

const STATUS_CONFIG: Record<QueueStatus, { label: string; className: string }> = {
  esperando:   { label: 'Esperando',   className: 'bg-amber-500/10 text-amber-400 border-amber-500/20' },
  en_atencion: { label: 'En atenciÃ³n', className: 'bg-[var(--ds-accent-bg)] text-[var(--ds-accent)] border-[var(--ds-accent-line)]' },
  completado:  { label: 'Completado',  className: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' },
  cancelado:   { label: 'Cancelado',   className: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20' },
}

const selectClass = 'flex h-9 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm focus:outline-none focus:border-[var(--ds-accent)] transition-colors'

interface Props { entries: QueueEntry[]; services: Service[] }

export function QueueView({ entries, services }: Props) {
  const [showForm, setShowForm] = useState(false)

  const waiting    = entries.filter((e) => e.status === 'esperando').sort((a, b) => a.position - b.position)
  const inProgress = entries.filter((e) => e.status === 'en_atencion')
  const done       = entries.filter((e) => e.status === 'completado' || e.status === 'cancelado')
    .sort((a, b) => b.arrived_at.localeCompare(a.arrived_at)).slice(0, 10)

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'En espera',   value: waiting.length,    color: 'text-amber-400 bg-amber-500/10 border-amber-500/20' },
          { label: 'En atenciÃ³n', value: inProgress.length, color: 'text-[var(--ds-accent)] bg-[var(--ds-accent-bg)] border-[var(--ds-accent-line)]' },
          { label: 'Completados', value: entries.filter((e) => e.status === 'completado').length, color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
        ].map(({ label, value, color }) => (
          <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-5 text-center">
            <p className={`text-4xl font-bold ${color.split(' ')[0]}`}>{value}</p>
            <p className="text-xs text-muted-foreground mt-1">{label}</p>
          </div>
        ))}
      </div>

      <div className="flex justify-end">
        {!showForm && (
          <Button onClick={() => setShowForm(true)} className="bg-[var(--ds-accent)] hover:bg-[var(--ds-accent-2)] text-[var(--ds-accent-fg)] shadow-[var(--shadow-accent)] gap-2">
            <Plus className="w-4 h-4" /> Agregar a la fila
          </Button>
        )}
      </div>

      {showForm && <QueueForm services={services} onClose={() => setShowForm(false)} />}

      {/* En atenciÃ³n */}
      {inProgress.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-[var(--ds-accent)]" /> En atenciÃ³n
          </h2>
          {inProgress.map((entry) => <QueueCard key={entry.id} entry={entry} services={services} />)}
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
            <p className="font-medium">La fila estÃ¡ vacÃ­a</p>
            <p className="text-sm text-muted-foreground mt-1">Agrega clientes con el botÃ³n de arriba</p>
          </div>
        ) : (
          waiting.map((entry) => <QueueCard key={entry.id} entry={entry} services={services} />)
        )}
      </section>

      {/* Historial */}
      {done.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">Historial reciente</h2>
          {done.map((entry) => <QueueCard key={entry.id} entry={entry} services={services} />)}
        </section>
      )}
    </div>
  )
}

function QueueCard({ entry, services }: { entry: QueueEntry; services: Service[] }) {
  const [isPending, startTransition] = useTransition()

  const service = services.find((s) => s.id === entry.service_id)
  const isDone  = entry.status === 'completado' || entry.status === 'cancelado'
  const time    = format(parseISO(entry.arrived_at), 'HH:mm', { locale: es })
  const config  = STATUS_CONFIG[entry.status]

  function advance() {
    const next: QueueStatus = entry.status === 'esperando' ? 'en_atencion' : 'completado'
    startTransition(async () => {
      const result = await updateQueueStatus(entry.id, next)
      if (result?.error) toast.error(result.error)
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
    <div className={`rounded-2xl border border-white/10 bg-white/5 p-4 transition-all ${isDone ? 'opacity-50' : 'hover:border-[var(--ds-accent-line)]'}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {!isDone && (
            <div className="flex items-center justify-center w-9 h-9 rounded-full bg-[var(--ds-accent-bg)] border border-[var(--ds-accent-line)] shrink-0">
              <span className="text-sm font-bold text-[var(--ds-accent)]">#{entry.position}</span>
            </div>
          )}
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <p className="font-medium text-sm">{entry.customer_name}</p>
              <span className={`text-xs px-2 py-0.5 rounded-full border ${config.className}`}>{config.label}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {service?.name ?? 'Sin servicio'} Â· LlegÃ³ a las {time}
            </p>
            {entry.phone && <p className="text-xs text-muted-foreground">{entry.phone}</p>}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isDone ? (
            <>
              <Button size="sm" onClick={advance} disabled={isPending}
                className="bg-[var(--ds-accent)] hover:bg-[var(--ds-accent-2)] text-[var(--ds-accent-fg)] text-xs gap-1">
                <CheckCircle2 className="w-3 h-3" />
                {entry.status === 'esperando' ? 'Atender' : 'Completar'}
              </Button>
              <Button size="sm" variant="outline" onClick={cancel} disabled={isPending}
                className="border-white/10 hover:bg-white/5 text-muted-foreground">
                <XCircle className="w-3.5 h-3.5" />
              </Button>
            </>
          ) : (
            <button onClick={remove} disabled={isPending}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition-colors">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function QueueForm({ services, onClose }: { services: Service[]; onClose: () => void }) {
  const [isPending, startTransition] = useTransition()

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    startTransition(async () => {
      const result = await addToQueue(formData)
      if (result?.error) { toast.error(result.error) }
      else { toast.success('Turno agregado'); onClose() }
    })
  }

  return (
    <div className="rounded-2xl border border-[var(--ds-accent-line)] bg-violet-500/5 p-6">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center justify-between">
          <p className="font-semibold">Agregar a la fila</p>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors">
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
            <Label htmlFor="phone" className="text-xs text-muted-foreground">TelÃ©fono</Label>
            <Input id="phone" name="phone" placeholder="555-0000" className="bg-white/5 border-white/10 focus:border-[var(--ds-accent)]" />
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="service_id" className="text-xs text-muted-foreground">Servicio</Label>
            <select id="service_id" name="service_id" className={selectClass}>
              <option value="">Sin especificar</option>
              {services.map((s) => <option key={s.id} value={s.id}>{s.name} Â· {s.duration_minutes} min</option>)}
            </select>
          </div>
        </div>
        <div className="flex gap-2 pt-2 border-t border-white/10">
          <Button type="button" variant="outline" onClick={onClose} disabled={isPending} className="flex-1 border-white/10 hover:bg-white/5">Cancelar</Button>
          <Button type="submit" disabled={isPending} className="flex-1 bg-[var(--ds-accent)] hover:bg-[var(--ds-accent-2)] text-[var(--ds-accent-fg)] shadow-[var(--shadow-accent)]">
            {isPending ? 'Agregando...' : 'Agregar turno'}
          </Button>
        </div>
      </form>
    </div>
  )
}

