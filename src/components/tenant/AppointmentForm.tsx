'use client'

import { useState, useTransition } from 'react'
import { format } from 'date-fns'
import { X, CalendarDays, User2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createAppointment, createCustomerAndAppointment } from '@/lib/actions/appointments'
import type { Database, StaffRow } from '@/lib/supabase/types'

type Customer = Pick<Database['public']['Tables']['customers']['Row'], 'id' | 'full_name' | 'phone'>
type Service  = Pick<Database['public']['Tables']['services']['Row'],  'id' | 'name' | 'duration_minutes' | 'price'>

interface Props {
  customers:   Customer[]
  services:    Service[]
  staff:       StaffRow[]
  defaultDate: Date
  onClose:     () => void
}

const selectClass = 'flex h-9 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm focus:outline-none focus:border-violet-500 transition-colors'

export function AppointmentForm({ customers, services, staff, defaultDate, onClose }: Props) {
  const [isPending, startTransition]    = useTransition()
  const [isNewCustomer, setIsNewCustomer] = useState(customers.length === 0)
  const [selectedServiceId, setServiceId] = useState('')

  const defaultDateTime = format(defaultDate, "yyyy-MM-dd'T'09:00")

  // Empleados que ofrecen el servicio seleccionado (filtrado por staff_services)
  // Se pasa como prop desde el padre cuando esté disponible
  const activeStaff = staff.filter((s) => s.is_active)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    startTransition(async () => {
      const result = isNewCustomer
        ? await createCustomerAndAppointment(formData)
        : await createAppointment(formData)
      if (result?.error) { toast.error(result.error) }
      else { toast.success('Cita creada'); onClose() }
    })
  }

  return (
    <div className="rounded-2xl border border-violet-500/20 bg-violet-500/5 p-6 animate-slide-in-from-bottom">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CalendarDays className="w-4 h-4 text-violet-400" />
            <p className="font-semibold">Nueva cita</p>
          </div>
          <button type="button" onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toggle cliente */}
        <div className="space-y-3">
          <div className="flex gap-2 p-1 rounded-xl bg-white/5 border border-white/10">
            <button type="button" onClick={() => setIsNewCustomer(false)} disabled={customers.length === 0}
              className={`flex-1 text-xs py-1.5 rounded-lg transition-all ${!isNewCustomer ? 'bg-violet-600 text-white' : 'text-muted-foreground hover:text-foreground disabled:opacity-40'}`}>
              Cliente existente
            </button>
            <button type="button" onClick={() => setIsNewCustomer(true)}
              className={`flex-1 text-xs py-1.5 rounded-lg transition-all ${isNewCustomer ? 'bg-violet-600 text-white' : 'text-muted-foreground hover:text-foreground'}`}>
              Cliente nuevo
            </button>
          </div>

          {!isNewCustomer ? (
            <div className="space-y-1.5">
              <Label htmlFor="customer_id" className="text-xs text-muted-foreground">Cliente</Label>
              <select id="customer_id" name="customer_id" className={selectClass}>
                <option value="">Sin asignar</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="new_customer_name" className="text-xs text-muted-foreground">Nombre *</Label>
                <Input id="new_customer_name" name="new_customer_name" placeholder="Nombre completo"
                  required={isNewCustomer} className="bg-white/5 border-white/10 focus:border-violet-500" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new_customer_phone" className="text-xs text-muted-foreground">Teléfono</Label>
                <Input id="new_customer_phone" name="new_customer_phone" placeholder="555-0000"
                  className="bg-white/5 border-white/10 focus:border-violet-500" />
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          {/* Servicio */}
          <div className="space-y-1.5">
            <Label htmlFor="service_id" className="text-xs text-muted-foreground">Servicio</Label>
            <select id="service_id" name="service_id" className={selectClass}
              value={selectedServiceId} onChange={(e) => setServiceId(e.target.value)}>
              <option value="">Sin especificar</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>{s.name} · {s.duration_minutes}min</option>
              ))}
            </select>
          </div>

          {/* Empleado */}
          <div className="space-y-1.5">
            <Label htmlFor="staff_id" className="text-xs text-muted-foreground">
              <User2 className="w-3 h-3 inline mr-1" /> Empleado
            </Label>
            <select id="staff_id" name="staff_id" className={selectClass}>
              <option value="">Sin asignar</option>
              {activeStaff.map((s) => (
                <option key={s.id} value={s.id}>{s.full_name}</option>
              ))}
            </select>
          </div>

          {/* Fecha y hora */}
          <div className="col-span-2 space-y-1.5">
            <Label htmlFor="scheduled_at" className="text-xs text-muted-foreground">Fecha y hora *</Label>
            <Input id="scheduled_at" name="scheduled_at" type="datetime-local" defaultValue={defaultDateTime}
              required className="bg-white/5 border-white/10 focus:border-violet-500" />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="notes" className="text-xs text-muted-foreground">Notas</Label>
          <Input id="notes" name="notes" placeholder="Notas opcionales..."
            className="bg-white/5 border-white/10 focus:border-violet-500" />
        </div>

        <div className="flex gap-2 pt-2 border-t border-white/10">
          <Button type="button" variant="outline" onClick={onClose} disabled={isPending}
            className="flex-1 border-white/10 hover:bg-white/5">Cancelar</Button>
          <Button type="submit" disabled={isPending}
            className="flex-1 bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-500/20">
            {isPending ? 'Guardando...' : 'Crear cita'}
          </Button>
        </div>
      </form>
    </div>
  )
}
