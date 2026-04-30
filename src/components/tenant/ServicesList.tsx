'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createService, updateService, toggleServiceStatus, deleteService } from '@/lib/actions/services'
import { Plus, Pencil, Trash2, Clock, DollarSign, X, Check, BookOpen } from 'lucide-react'
import type { Database } from '@/lib/supabase/types'

type Service = Database['public']['Tables']['services']['Row']

const DURATION_OPTIONS = [
  { value: 15, label: '15 min' }, { value: 30, label: '30 min' },
  { value: 45, label: '45 min' }, { value: 60, label: '1 hora' },
  { value: 90, label: '1h 30min' }, { value: 120, label: '2 horas' },
]

const selectClass = 'flex h-9 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm focus:outline-none focus:border-violet-500 transition-colors'

export function ServicesList({ services }: { services: Service[] }) {
  const [showForm, setShowForm]   = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  const active   = services.filter((s) => s.is_active)
  const inactive = services.filter((s) => !s.is_active)

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total servicios', value: services.length,  color: 'text-violet-400 bg-violet-500/10 border-violet-500/20', icon: BookOpen },
          { label: 'Activos',         value: active.length,    color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20', icon: Check },
          { label: 'Inactivos',       value: inactive.length,  color: 'text-zinc-400 bg-zinc-500/10 border-zinc-500/20', icon: X },
        ].map(({ label, value, color, icon: Icon }) => (
          <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <div className="flex items-center gap-3">
              <div className={`flex items-center justify-center w-9 h-9 rounded-xl border ${color}`}>
                <Icon className="w-4 h-4" />
              </div>
              <div>
                <p className="text-2xl font-bold">{value}</p>
                <p className="text-xs text-muted-foreground">{label}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex justify-end">
        {!showForm && (
          <Button onClick={() => setShowForm(true)} className="bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-500/20 gap-2">
            <Plus className="w-4 h-4" /> Nuevo servicio
          </Button>
        )}
      </div>

      {showForm && <ServiceForm mode="create" onClose={() => setShowForm(false)} />}

      {services.length === 0 && !showForm ? (
        <div className="flex flex-col items-center justify-center py-20 text-center rounded-2xl border border-dashed border-white/10">
          <div className="p-4 rounded-2xl bg-white/5 mb-4">
            <DollarSign className="w-8 h-8 text-muted-foreground" />
          </div>
          <p className="font-medium">Sin servicios registrados</p>
          <p className="text-sm text-muted-foreground mt-1">Agrega tu primer servicio</p>
          <Button onClick={() => setShowForm(true)} variant="outline" className="mt-5 border-violet-500/30 text-violet-400 hover:bg-violet-500/10 gap-2">
            <Plus className="w-4 h-4" /> Agregar servicio
          </Button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {services.map((service, i) =>
            editingId === service.id ? (
              <div key={service.id} className="sm:col-span-2 lg:col-span-3">
                <ServiceForm mode="edit" service={service} onClose={() => setEditingId(null)} />
              </div>
            ) : (
              <ServiceCard key={service.id} service={service} index={i} onEdit={() => setEditingId(service.id)} />
            )
          )}
        </div>
      )}
    </div>
  )
}

function ServiceCard({ service, index, onEdit }: { service: Service; index: number; onEdit: () => void }) {
  const [isPending, startTransition] = useTransition()

  function handleToggle() {
    startTransition(async () => {
      const result = await toggleServiceStatus(service.id, !service.is_active)
      if (result?.error) toast.error(result.error)
    })
  }

  function handleDelete() {
    if (!confirm(`¿Eliminar "${service.name}"? Esta acción no se puede deshacer.`)) return
    startTransition(async () => {
      const result = await deleteService(service.id)
      if (result?.error) toast.error(result.error)
      else toast.success('Servicio eliminado')
    })
  }

  return (
    <div
      className={`animate-fade-in group rounded-2xl border border-white/10 bg-white/5 hover:border-violet-500/20 transition-all duration-200 p-5 ${!service.is_active ? 'opacity-50' : ''}`}
      style={{ animationDelay: `${index * 40}ms` }}
    >
      <div className="flex items-start justify-between gap-2 mb-3">
        <h3 className="font-semibold text-sm leading-tight pr-2">{service.name}</h3>
        <span className={`text-xs px-2 py-0.5 rounded-full border font-medium shrink-0 ${
          service.is_active
            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
            : 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20'
        }`}>
          {service.is_active ? 'Activo' : 'Inactivo'}
        </span>
      </div>

      {service.description && (
        <p className="text-xs text-muted-foreground mb-3 line-clamp-2">{service.description}</p>
      )}

      <div className="flex items-center gap-4 text-sm text-muted-foreground mb-4">
        <span className="flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" /> {service.duration_minutes} min
        </span>
        <span className="flex items-center gap-1.5 font-semibold text-foreground">
          <DollarSign className="w-3.5 h-3.5 text-muted-foreground" />
          {Number(service.price).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
        </span>
      </div>

      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={onEdit} disabled={isPending}
          className="flex-1 text-xs border-white/10 hover:bg-white/5 gap-1">
          <Pencil className="w-3 h-3" /> Editar
        </Button>
        <Button variant="outline" size="sm" onClick={handleToggle} disabled={isPending}
          className="flex-1 text-xs border-white/10 hover:bg-white/5 gap-1">
          {service.is_active ? <><X className="w-3 h-3" /> Desactivar</> : <><Check className="w-3 h-3" /> Activar</>}
        </Button>
        <Button variant="outline" size="sm" onClick={handleDelete} disabled={isPending}
          className="border-white/10 hover:bg-red-500/10 hover:border-red-500/20 hover:text-red-400">
          <Trash2 className="w-3 h-3" />
        </Button>
      </div>
    </div>
  )
}

function ServiceForm({ mode, service, onClose }: { mode: 'create' | 'edit'; service?: Service; onClose: () => void }) {
  const [isPending, startTransition] = useTransition()

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    startTransition(async () => {
      const result = mode === 'create' ? await createService(formData) : await updateService(service!.id, formData)
      if (result?.error) { toast.error(result.error) }
      else { toast.success(mode === 'create' ? 'Servicio creado' : 'Servicio actualizado'); onClose() }
    })
  }

  return (
    <div className="rounded-2xl border border-violet-500/20 bg-violet-500/5 p-6">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center justify-between">
          <p className="font-semibold">{mode === 'create' ? 'Nuevo servicio' : 'Editar servicio'}</p>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="name" className="text-xs text-muted-foreground">Nombre *</Label>
            <Input id="name" name="name" placeholder="Corte de cabello" defaultValue={service?.name} required autoFocus
              className="bg-white/5 border-white/10 focus:border-violet-500" />
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="description" className="text-xs text-muted-foreground">Descripción</Label>
            <Input id="description" name="description" placeholder="Descripción opcional" defaultValue={service?.description ?? ''}
              className="bg-white/5 border-white/10 focus:border-violet-500" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="price" className="text-xs text-muted-foreground">Precio *</Label>
            <Input id="price" name="price" type="number" min="0" step="0.01" placeholder="150.00" defaultValue={service?.price} required
              className="bg-white/5 border-white/10 focus:border-violet-500" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="duration_minutes" className="text-xs text-muted-foreground">Duración</Label>
            <select id="duration_minutes" name="duration_minutes" defaultValue={service?.duration_minutes ?? 30} className={selectClass}>
              {DURATION_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        </div>

        <div className="flex gap-2 pt-2 border-t border-white/10">
          <Button type="button" variant="outline" onClick={onClose} disabled={isPending} className="flex-1 border-white/10 hover:bg-white/5">Cancelar</Button>
          <Button type="submit" disabled={isPending} className="flex-1 bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-500/20">
            {isPending ? 'Guardando...' : (mode === 'create' ? 'Crear' : 'Guardar')}
          </Button>
        </div>
      </form>
    </div>
  )
}
