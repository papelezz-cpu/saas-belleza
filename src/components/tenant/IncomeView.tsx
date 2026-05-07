'use client'

import { useState, useTransition } from 'react'
import { format, parseISO, isToday, isThisWeek, isThisMonth } from 'date-fns'
import { es } from 'date-fns/locale'
import { toast } from 'sonner'
import { Plus, Trash2, X, DollarSign, CreditCard, Banknote, Smartphone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createIncomeRecord, deleteIncomeRecord } from '@/lib/actions/income'
import type { Database, PaymentMethod } from '@/lib/supabase/types'

type IncomeRecord = Database['public']['Tables']['income_records']['Row']
type Service      = Pick<Database['public']['Tables']['services']['Row'], 'id' | 'name' | 'price'>
type Customer     = Pick<Database['public']['Tables']['customers']['Row'], 'id' | 'full_name'>

const PAYMENT_LABELS: Record<PaymentMethod, string>             = { efectivo: 'Efectivo', transferencia: 'Transferencia', tarjeta: 'Tarjeta' }
const PAYMENT_ICONS:  Record<PaymentMethod, React.ElementType>  = { efectivo: Banknote, transferencia: Smartphone, tarjeta: CreditCard }
const PAYMENT_COLORS: Record<PaymentMethod, string>             = {
  efectivo:      'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  transferencia: 'text-sky-400 bg-sky-500/10 border-sky-500/20',
  tarjeta:       'text-[var(--ds-accent)] bg-[var(--ds-accent-bg)] border-[var(--ds-accent-line)]',
}

type Period = 'hoy' | 'semana' | 'mes' | 'todo'

const selectClass = 'flex h-9 w-full rounded-xl border border-white/10 bg-[var(--bg-elevated)] text-[var(--text-primary)] px-3 text-sm focus:outline-none focus:border-[var(--ds-accent)] transition-colors [color-scheme:dark]'

interface Props { records: IncomeRecord[]; services: Service[]; customers: Customer[] }

export function IncomeView({ records, services, customers }: Props) {
  const [showForm, setShowForm] = useState(false)
  const [period, setPeriod]     = useState<Period>('hoy')

  const filtered = records.filter((r) => {
    const date = parseISO(r.recorded_at)
    if (period === 'hoy')    return isToday(date)
    if (period === 'semana') return isThisWeek(date, { weekStartsOn: 1 })
    if (period === 'mes')    return isThisMonth(date)
    return true
  })

  const total    = filtered.reduce((sum, r) => sum + Number(r.amount), 0)
  const byMethod = filtered.reduce<Record<string, number>>((acc, r) => {
    acc[r.payment_method] = (acc[r.payment_method] ?? 0) + Number(r.amount)
    return acc
  }, {})

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="col-span-2 sm:col-span-1 rounded-2xl border border-white/10 bg-white/5 p-5">
          <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">Total</p>
          <p className="text-3xl font-bold tabular-nums">${total.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</p>
        </div>
        {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((method) => {
          const Icon   = PAYMENT_ICONS[method]
          const colors = PAYMENT_COLORS[method]
          return (
            <div key={method} className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <div className={`inline-flex items-center gap-1.5 text-xs mb-2 px-2 py-1 rounded-lg border ${colors}`}>
                <Icon className="w-3 h-3" /> {PAYMENT_LABELS[method]}
              </div>
              <p className="text-xl font-bold tabular-nums">
                ${(byMethod[method] ?? 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
              </p>
            </div>
          )
        })}
      </div>

      {/* Controles */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex gap-1.5 p-1 rounded-xl bg-white/5 border border-white/10">
          {(['hoy', 'semana', 'mes', 'todo'] as Period[]).map((p) => (
            <button key={p} onClick={() => setPeriod(p)}
              className={`text-xs px-3 py-1.5 rounded-lg transition-all capitalize ${
                period === p ? 'bg-[var(--ds-accent)] text-[var(--ds-accent-fg)] shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}>
              {p === 'todo' ? 'Todo' : p.charAt(0).toUpperCase() + p.slice(1)}
            </button>
          ))}
        </div>
        {!showForm && (
          <Button onClick={() => setShowForm(true)} className="bg-[var(--ds-accent)] hover:bg-[var(--ds-accent-2)] text-[var(--ds-accent-fg)] shadow-[var(--shadow-accent)] gap-2">
            <Plus className="w-4 h-4" /> Registrar ingreso
          </Button>
        )}
      </div>

      {showForm && <IncomeForm services={services} customers={customers} onClose={() => setShowForm(false)} />}

      {/* Lista */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center rounded-2xl border border-dashed border-white/10">
          <div className="p-4 rounded-2xl bg-white/5 mb-4">
            <DollarSign className="w-8 h-8 text-muted-foreground" />
          </div>
          <p className="font-medium">Sin ingresos registrados</p>
          <p className="text-sm text-muted-foreground mt-1">
            {period !== 'todo' ? 'Prueba cambiar el período de tiempo' : 'Registra tu primer ingreso'}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-white/5 overflow-hidden">
          <div className="px-6 py-3 border-b border-white/10">
            <p className="text-xs text-muted-foreground">{filtered.length} registro{filtered.length !== 1 ? 's' : ''}</p>
          </div>
          <div className="divide-y divide-white/5">
            {[...filtered]
              .sort((a, b) => b.recorded_at.localeCompare(a.recorded_at))
              .map((record) => (
                <IncomeRow key={record.id} record={record} services={services} customers={customers} />
              ))}
          </div>
        </div>
      )}
    </div>
  )
}

function IncomeRow({ record, services, customers }: { record: IncomeRecord; services: Service[]; customers: Customer[] }) {
  const [isPending, startTransition] = useTransition()

  const service  = services.find((s)  => s.id === record.service_id)
  const customer = customers.find((c) => c.id === record.customer_id)
  const method   = record.payment_method as PaymentMethod
  const Icon     = PAYMENT_ICONS[method] ?? Banknote
  const colors   = PAYMENT_COLORS[method] ?? PAYMENT_COLORS.efectivo

  function handleDelete() {
    if (!confirm('¿Eliminar este registro?')) return
    startTransition(async () => {
      const result = await deleteIncomeRecord(record.id)
      if (result?.error) toast.error(result.error)
      else toast.success('Registro eliminado')
    })
  }

  return (
    <div className="flex items-center justify-between px-6 py-4 hover:bg-white/5 transition-colors">
      <div className="flex items-center gap-3">
        <div className={`flex items-center justify-center w-9 h-9 rounded-xl border shrink-0 ${colors}`}>
          <Icon className="w-4 h-4" />
        </div>
        <div>
          <p className="text-sm font-medium">{service?.name ?? 'Sin servicio'}</p>
          <p className="text-xs text-muted-foreground">
            {customer?.full_name ?? 'Sin cliente'} · {format(parseISO(record.recorded_at), "d MMM, HH:mm", { locale: es })}
          </p>
          {record.notes && <p className="text-xs text-muted-foreground mt-0.5">{record.notes}</p>}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <div className="text-right">
          <p className="text-sm font-bold tabular-nums">${Number(record.amount).toLocaleString('es-MX', { minimumFractionDigits: 2 })}</p>
          <span className={`text-xs px-1.5 py-0.5 rounded border ${colors}`}>{PAYMENT_LABELS[method]}</span>
        </div>
        <button onClick={handleDelete} disabled={isPending}
          className="p-1.5 rounded-lg text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition-colors">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  )
}

function IncomeForm({ services, customers, onClose }: { services: Service[]; customers: Customer[]; onClose: () => void }) {
  const [isPending, startTransition] = useTransition()

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    startTransition(async () => {
      const result = await createIncomeRecord(formData)
      if (result?.error) { toast.error(result.error) }
      else { toast.success('Ingreso registrado'); onClose() }
    })
  }

  return (
    <div className="rounded-2xl border border-[var(--ds-accent-line)] bg-violet-500/5 p-6">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center justify-between">
          <p className="font-semibold">Registrar ingreso</p>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="amount" className="text-xs text-muted-foreground">Monto *</Label>
            <Input id="amount" name="amount" type="number" min="0.01" step="0.01" placeholder="0.00" required autoFocus
              className="bg-white/5 border-white/10 focus:border-[var(--ds-accent)]" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="payment_method" className="text-xs text-muted-foreground">Método de pago</Label>
            <select id="payment_method" name="payment_method" className={selectClass}>
              <option value="efectivo">Efectivo</option>
              <option value="transferencia">Transferencia</option>
              <option value="tarjeta">Tarjeta</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="service_id" className="text-xs text-muted-foreground">Servicio</Label>
            <select id="service_id" name="service_id" className={selectClass}>
              <option value="">Sin especificar</option>
              {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="customer_id" className="text-xs text-muted-foreground">Cliente</Label>
            <select id="customer_id" name="customer_id" className={selectClass}>
              <option value="">Sin especificar</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="notes" className="text-xs text-muted-foreground">Notas</Label>
            <Input id="notes" name="notes" placeholder="Notas opcionales..." className="bg-white/5 border-white/10 focus:border-[var(--ds-accent)]" />
          </div>
        </div>
        <div className="flex gap-2 pt-2 border-t border-white/10">
          <Button type="button" variant="outline" onClick={onClose} disabled={isPending} className="flex-1 border-white/10 hover:bg-white/5">Cancelar</Button>
          <Button type="submit" disabled={isPending} className="flex-1 bg-[var(--ds-accent)] hover:bg-[var(--ds-accent-2)] text-[var(--ds-accent-fg)] shadow-[var(--shadow-accent)]">
            {isPending ? 'Guardando...' : 'Registrar'}
          </Button>
        </div>
      </form>
    </div>
  )
}

