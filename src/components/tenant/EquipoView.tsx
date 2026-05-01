'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createStaff, updateStaff, toggleStaffStatus, deleteStaff } from '@/lib/actions/staff'
import { Plus, Pencil, Trash2, X, Phone, Mail, Users2, Check, Scissors } from 'lucide-react'
import type { StaffRow } from '@/lib/supabase/types'

type Service = { id: string; name: string; duration_minutes: number; price: number }
type StaffService = { staff_id: string; service_id: string }

const AVATAR_COLORS = [
  'bg-violet-500/15 text-violet-400',
  'bg-emerald-500/15 text-emerald-400',
  'bg-sky-500/15 text-sky-400',
  'bg-amber-500/15 text-amber-400',
  'bg-rose-500/15 text-rose-400',
  'bg-teal-500/15 text-teal-400',
]

function avatarColor(name: string) {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash)
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length]
}

function initials(name: string) {
  return name.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase()
}

interface Props {
  staff:        StaffRow[]
  services:     Service[]
  staffServices: StaffService[]
}

export function EquipoView({ staff, services, staffServices }: Props) {
  const [showForm, setShowForm]   = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  const active   = staff.filter((s) => s.is_active)
  const inactive = staff.filter((s) => !s.is_active)

  // Mapa: staff_id → service_id[]
  const serviceMap = staffServices.reduce<Record<string, string[]>>((acc, ss) => {
    if (!acc[ss.staff_id]) acc[ss.staff_id] = []
    acc[ss.staff_id].push(ss.service_id)
    return acc
  }, {})

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total',    value: staff.length,   color: 'text-violet-400 bg-violet-500/10 border-violet-500/20',   icon: Users2 },
          { label: 'Activos',  value: active.length,  color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20', icon: Check },
          { label: 'Inactivos',value: inactive.length, color: 'text-zinc-400 bg-zinc-500/10 border-zinc-500/20',          icon: X },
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

      {/* Acción */}
      <div className="flex justify-end">
        {!showForm && (
          <Button onClick={() => setShowForm(true)}
            className="bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-500/20 gap-2">
            <Plus className="w-4 h-4" /> Nuevo empleado
          </Button>
        )}
      </div>

      {showForm && (
        <StaffForm
          services={services}
          onClose={() => setShowForm(false)}
        />
      )}

      {/* Empty state */}
      {staff.length === 0 && !showForm && (
        <div className="flex flex-col items-center justify-center py-20 text-center rounded-2xl border border-dashed border-white/10">
          <div className="p-4 rounded-2xl bg-white/5 mb-4">
            <Users2 className="w-8 h-8 text-muted-foreground" />
          </div>
          <p className="font-medium">Sin empleados registrados</p>
          <p className="text-sm text-muted-foreground mt-1">Agrega a tu equipo para gestionar sus agendas</p>
          <Button onClick={() => setShowForm(true)} variant="outline"
            className="mt-5 border-violet-500/30 text-violet-400 hover:bg-violet-500/10 gap-2">
            <Plus className="w-4 h-4" /> Agregar primer empleado
          </Button>
        </div>
      )}

      {/* Grid de empleados */}
      {staff.length > 0 && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {staff.map((member, i) =>
            editingId === member.id ? (
              <div key={member.id} className="sm:col-span-2 lg:col-span-3">
                <StaffForm
                  member={member}
                  services={services}
                  selectedServiceIds={serviceMap[member.id] ?? []}
                  onClose={() => setEditingId(null)}
                />
              </div>
            ) : (
              <StaffCard
                key={member.id}
                member={member}
                services={services}
                serviceIds={serviceMap[member.id] ?? []}
                index={i}
                onEdit={() => setEditingId(member.id)}
              />
            )
          )}
        </div>
      )}
    </div>
  )
}

// ─── Tarjeta de empleado ──────────────────────────────────────────────────────

function StaffCard({ member, services, serviceIds, index, onEdit }: {
  member:     StaffRow
  services:   Service[]
  serviceIds: string[]
  index:      number
  onEdit:     () => void
}) {
  const [isPending, startTransition] = useTransition()
  const color    = avatarColor(member.full_name)
  const myServices = services.filter((s) => serviceIds.includes(s.id))

  function handleToggle() {
    startTransition(async () => {
      const result = await toggleStaffStatus(member.id, !member.is_active)
      if (result?.error) toast.error(result.error)
    })
  }

  function handleDelete() {
    if (!confirm(`¿Eliminar a "${member.full_name}"?`)) return
    startTransition(async () => {
      const result = await deleteStaff(member.id)
      if (result?.error) toast.error(result.error)
      else toast.success('Empleado eliminado')
    })
  }

  return (
    <div
      className={`animate-fade-in group rounded-2xl border border-white/10 bg-white/5 hover:border-violet-500/20 transition-all duration-200 p-5 ${!member.is_active ? 'opacity-50' : ''}`}
      style={{ animationDelay: `${index * 40}ms` }}
    >
      <div className="flex items-start justify-between gap-2 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`flex items-center justify-center w-12 h-12 rounded-full text-sm font-bold shrink-0 ${color}`}>
            {initials(member.full_name)}
          </div>
          <div className="min-w-0">
            <p className="font-semibold truncate">{member.full_name}</p>
            {member.speciality && (
              <p className="text-xs text-muted-foreground mt-0.5">{member.speciality}</p>
            )}
            <span className={`text-xs px-2 py-0.5 rounded-full border font-medium mt-1 inline-block ${
              member.is_active
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                : 'bg-zinc-500/10 text-zinc-400 border-zinc-500/20'
            }`}>
              {member.is_active ? 'Activo' : 'Inactivo'}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
          <button onClick={onEdit} disabled={isPending}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-violet-400 hover:bg-violet-500/10 transition-colors">
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button onClick={handleDelete} disabled={isPending}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition-colors">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Datos de contacto */}
      <div className="space-y-1.5 mb-4">
        {member.phone && (
          <a href={`tel:${member.phone}`} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <Phone className="w-3.5 h-3.5 shrink-0" /> {member.phone}
          </a>
        )}
        {member.email && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Mail className="w-3.5 h-3.5 shrink-0" /> <span className="truncate">{member.email}</span>
          </div>
        )}
      </div>

      {/* Servicios */}
      {myServices.length > 0 ? (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground uppercase tracking-widest mb-2">Servicios</p>
          <div className="flex flex-wrap gap-1.5">
            {myServices.map((s) => (
              <span key={s.id} className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-muted-foreground">
                <Scissors className="w-3 h-3" /> {s.name}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Sin servicios asignados</p>
      )}

      {/* Toggle activo */}
      <button onClick={handleToggle} disabled={isPending}
        className="w-full mt-4 py-1.5 rounded-lg border border-white/10 text-xs text-muted-foreground hover:bg-white/5 transition-colors">
        {member.is_active ? 'Desactivar' : 'Activar'}
      </button>
    </div>
  )
}

// ─── Formulario crear / editar ────────────────────────────────────────────────

function StaffForm({ member, services, selectedServiceIds = [], onClose }: {
  member?:            StaffRow
  services:           Service[]
  selectedServiceIds?: string[]
  onClose:            () => void
}) {
  const [isPending, startTransition] = useTransition()
  const [pickedServices, setPickedServices] = useState<string[]>(selectedServiceIds)

  function toggleService(id: string) {
    setPickedServices((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    )
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    pickedServices.forEach((id) => formData.append('service_ids', id))

    startTransition(async () => {
      const result = member
        ? await updateStaff(member.id, formData)
        : await createStaff(formData)

      if (result?.error) { toast.error(result.error) }
      else { toast.success(member ? 'Empleado actualizado' : 'Empleado creado'); onClose() }
    })
  }

  return (
    <div className="rounded-2xl border border-violet-500/20 bg-violet-500/5 p-6">
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="flex items-center justify-between">
          <p className="font-semibold">{member ? 'Editar empleado' : 'Nuevo empleado'}</p>
          <button type="button" onClick={onClose}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Datos básicos */}
        <div className="grid sm:grid-cols-2 gap-4">
          {[
            { id: 'full_name',  label: 'Nombre completo *', placeholder: 'Ana González',      required: true,  defaultValue: member?.full_name  },
            { id: 'speciality', label: 'Especialidad',       placeholder: 'Colorista, Barbero…', required: false, defaultValue: member?.speciality ?? '' },
            { id: 'phone',      label: 'Teléfono',           placeholder: '555-0000',           required: false, defaultValue: member?.phone ?? '' },
            { id: 'email',      label: 'Email',              placeholder: 'ana@negocio.com',    required: false, defaultValue: member?.email ?? '' },
          ].map(({ id, label, placeholder, required, defaultValue }) => (
            <div key={id} className="space-y-1.5">
              <Label htmlFor={id} className="text-xs text-muted-foreground">{label}</Label>
              <Input id={id} name={id} placeholder={placeholder} defaultValue={defaultValue}
                required={required} autoFocus={id === 'full_name'}
                className="bg-white/5 border-white/10 focus:border-violet-500" />
            </div>
          ))}
        </div>

        {/* Servicios */}
        {services.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground uppercase tracking-widest">
              Servicios que realiza ({pickedServices.length} seleccionados)
            </p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {services.map((s) => {
                const selected = pickedServices.includes(s.id)
                return (
                  <button key={s.id} type="button" onClick={() => toggleService(s.id)}
                    className={`text-left p-3 rounded-xl border transition-all text-sm ${
                      selected
                        ? 'border-violet-500/40 bg-violet-500/10 text-violet-300'
                        : 'border-white/10 bg-white/3 text-muted-foreground hover:bg-white/5'
                    }`}>
                    <div className="flex items-center justify-between">
                      <span className="font-medium truncate">{s.name}</span>
                      {selected && <Check className="w-3.5 h-3.5 text-violet-400 shrink-0" />}
                    </div>
                    <p className="text-xs opacity-60 mt-0.5">{s.duration_minutes} min · ${Number(s.price).toLocaleString('es-MX')}</p>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div className="flex gap-2 pt-2 border-t border-white/10">
          <Button type="button" variant="outline" onClick={onClose} disabled={isPending}
            className="flex-1 border-white/10 hover:bg-white/5">Cancelar</Button>
          <Button type="submit" disabled={isPending}
            className="flex-1 bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-500/20">
            {isPending ? 'Guardando...' : (member ? 'Guardar cambios' : 'Crear empleado')}
          </Button>
        </div>
      </form>
    </div>
  )
}
