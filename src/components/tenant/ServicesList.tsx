'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { createService, updateService, toggleServiceStatus, deleteService } from '@/lib/actions/services'
import { Plus, Pencil, Trash2, Clock, DollarSign, X, Check, BookOpen, MoreHorizontal } from 'lucide-react'
import type { Database } from '@/lib/supabase/types'
import { cn } from '@/lib/utils'

type Service = Database['public']['Tables']['services']['Row']

const DURATION_OPTIONS = [
  { value: 15, label: '15 min' }, { value: 30, label: '30 min' },
  { value: 45, label: '45 min' }, { value: 60, label: '1 hora' },
  { value: 90, label: '1h 30min' }, { value: 120, label: '2 horas' },
]

export function ServicesList({ services }: { services: Service[] }) {
  const [showForm, setShowForm]   = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const active   = services.filter(s => s.is_active)
  const inactive = services.filter(s => !s.is_active)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Catálogo de servicios</h1>
          <p className="page-subtitle">{services.length} servicio{services.length !== 1 ? 's' : ''} registrado{services.length !== 1 ? 's' : ''}</p>
        </div>
        {!showForm && !editingId && (
          <button onClick={() => setShowForm(true)} className="btn-primary">
            <Plus className="w-4 h-4" /> Nuevo servicio
          </button>
        )}
      </div>

      {/* KPIs */}
      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <div className="kpi-card">
          <p className="kpi-label">Total servicios</p>
          <p className="kpi-value">{services.length}</p>
        </div>
        <div className="kpi-card">
          <p className="kpi-label">Activos</p>
          <p className="kpi-value text-emerald-400">{active.length}</p>
        </div>
        <div className="kpi-card">
          <p className="kpi-label">Inactivos</p>
          <p className="kpi-value text-[#71717a]">{inactive.length}</p>
        </div>
      </div>

      {/* Form */}
      {showForm && <ServiceForm mode="create" onClose={() => setShowForm(false)} />}

      {/* Empty */}
      {services.length === 0 && !showForm && (
        <div className="ui-card">
          <div className="empty-state">
            <BookOpen className="empty-icon w-10 h-10" />
            <p className="empty-title">Sin servicios registrados</p>
            <p className="empty-hint">Agrega tu primer servicio para comenzar</p>
            <button onClick={() => setShowForm(true)} className="btn-primary mt-4">
              <Plus className="w-4 h-4" /> Agregar servicio
            </button>
          </div>
        </div>
      )}

      {/* Grid */}
      {services.length > 0 && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {services.map((svc, i) =>
            editingId === svc.id ? (
              <div key={svc.id} className="sm:col-span-2 lg:col-span-3">
                <ServiceForm mode="edit" service={svc} onClose={() => setEditingId(null)} />
              </div>
            ) : (
              <ServiceCard key={svc.id} service={svc} onEdit={() => setEditingId(svc.id)} />
            )
          )}
        </div>
      )}
    </div>
  )
}

function ServiceCard({ service, onEdit }: { service: Service; onEdit: () => void }) {
  const [isPending, startTransition] = useTransition()

  function handleToggle() {
    startTransition(async () => {
      const r = await toggleServiceStatus(service.id, !service.is_active)
      if (r?.error) toast.error(r.error)
    })
  }

  function handleDelete() {
    if (!confirm(`¿Eliminar "${service.name}"?`)) return
    startTransition(async () => {
      const r = await deleteService(service.id)
      if (r?.error) toast.error(r.error)
      else toast.success('Servicio eliminado')
    })
  }

  return (
    <div className={cn('ui-card p-4 flex flex-col gap-3', !service.is_active && 'opacity-50')}>
      {/* Top */}
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-semibold text-white leading-tight">{service.name}</h3>
        <span className={`badge shrink-0 ${service.is_active ? 'badge-active' : 'badge-inactive'}`}>
          {service.is_active ? 'Activo' : 'Inactivo'}
        </span>
      </div>
      {service.description && (
        <p className="text-xs text-[#71717a] line-clamp-2">{service.description}</p>
      )}
      {/* Meta */}
      <div className="flex items-center gap-4 text-xs text-[#71717a]">
        <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {service.duration_minutes} min</span>
        <span className="flex items-center gap-1 text-white font-semibold">
          <DollarSign className="w-3 h-3 text-[#71717a]" />
          {Number(service.price).toLocaleString('es-MX', { minimumFractionDigits: 0 })}
        </span>
      </div>
      {/* Actions */}
      <div className="flex gap-1.5 pt-1 border-t border-[#27272a]">
        <button onClick={onEdit} disabled={isPending} className="btn-ghost btn-sm flex-1 justify-center">
          <Pencil className="w-3 h-3" /> Editar
        </button>
        <button onClick={handleToggle} disabled={isPending} className="btn-ghost btn-sm flex-1 justify-center">
          {service.is_active ? <><X className="w-3 h-3" /> Desactivar</> : <><Check className="w-3 h-3" /> Activar</>}
        </button>
        <button onClick={handleDelete} disabled={isPending} className="btn-icon text-[#52525b] hover:text-red-400">
          <Trash2 className="w-3 h-3" />
        </button>
      </div>
    </div>
  )
}

function ServiceForm({ mode, service, onClose }: { mode: 'create' | 'edit'; service?: Service; onClose: () => void }) {
  const [isPending, startTransition] = useTransition()

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    startTransition(async () => {
      const r = mode === 'create' ? await createService(fd) : await updateService(service!.id, fd)
      if (r?.error) toast.error(r.error)
      else { toast.success(mode === 'create' ? 'Servicio creado' : 'Servicio actualizado'); onClose() }
    })
  }

  return (
    <div className="ui-card p-5">
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm font-semibold text-white">{mode === 'create' ? 'Nuevo servicio' : 'Editar servicio'}</p>
        <button onClick={onClose} className="btn-icon"><X className="w-4 h-4" /></button>
      </div>
      <form onSubmit={handleSubmit} className="grid sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className="ui-label">Nombre *</label>
          <input name="name" placeholder="Corte de cabello" defaultValue={service?.name} required autoFocus className="ui-input" />
        </div>
        <div className="sm:col-span-2">
          <label className="ui-label">Descripción</label>
          <input name="description" placeholder="Descripción opcional" defaultValue={service?.description ?? ''} className="ui-input" />
        </div>
        <div>
          <label className="ui-label">Precio *</label>
          <input name="price" type="number" min="0" step="0.01" placeholder="150.00" defaultValue={service?.price} required className="ui-input" />
        </div>
        <div>
          <label className="ui-label">Duración</label>
          <select name="duration_minutes" defaultValue={service?.duration_minutes ?? 30}
            className="ui-input">
            {DURATION_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2 flex gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-outline flex-1 justify-center">Cancelar</button>
          <button type="submit" disabled={isPending} className="btn-primary flex-1 justify-center">
            {isPending ? 'Guardando...' : mode === 'create' ? 'Crear servicio' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </div>
  )
}
