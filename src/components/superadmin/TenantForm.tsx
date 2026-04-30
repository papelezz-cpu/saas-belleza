'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createTenant, updateTenant, updateTenantModules } from '@/lib/actions/tenants'
import type { ModuleKey } from '@/lib/supabase/types'
import Link from 'next/link'
import { Check, BookOpen, CalendarDays, Users, DollarSign, MessageCircle } from 'lucide-react'

const BUSINESS_OPTIONS = [
  { value: 'barberia', label: 'Barbería' },
  { value: 'manicure', label: 'Manicure / Pedicure' },
  { value: 'estetica', label: 'Estética' },
  { value: 'salon',    label: 'Salón de belleza' },
  { value: 'otro',     label: 'Otro' },
]

const ALL_MODULES: { key: ModuleKey; label: string; desc: string; icon: React.ElementType }[] = [
  { key: 'catalogo', label: 'Catálogo',  desc: 'Servicios y precios',         icon: BookOpen },
  { key: 'agenda',   label: 'Agenda',    desc: 'Citas con calendario',         icon: CalendarDays },
  { key: 'turnos',   label: 'Turnos',    desc: 'Cola digital en tiempo real',  icon: Users },
  { key: 'ingresos', label: 'Ingresos',  desc: 'Control de cobros',            icon: DollarSign },
  { key: 'whatsapp', label: 'WhatsApp',  desc: 'Recordatorios automáticos',    icon: MessageCircle },
]

const selectClass = 'flex h-9 w-full rounded-xl border border-white/10 bg-white/5 px-3 text-sm focus:outline-none focus:border-violet-500 transition-colors'

interface Props {
  mode: 'create' | 'edit'
  tenantId?: string
  defaultValues?: { name: string; business_type: string; phone: string; email: string; brand_color: string; is_active: boolean }
  activeModules?: ModuleKey[]
}

export function TenantForm({ mode, tenantId, defaultValues, activeModules = [] }: Props) {
  const [isPending, startTransition] = useTransition()
  const [selectedModules, setSelectedModules] = useState<ModuleKey[]>(activeModules)
  const [isActive, setIsActive] = useState(defaultValues?.is_active ?? true)

  function toggleModule(key: ModuleKey) {
    setSelectedModules((prev) => prev.includes(key) ? prev.filter((m) => m !== key) : [...prev, key])
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    formData.set('is_active', String(isActive))
    selectedModules.forEach((m) => formData.append('modules', m))

    startTransition(async () => {
      if (mode === 'create') {
        const result = await createTenant(formData)
        if (result?.error) toast.error(result.error)
      } else {
        const [infoResult, modResult] = await Promise.all([
          updateTenant(tenantId!, formData),
          updateTenantModules(tenantId!, selectedModules),
        ])
        if (infoResult?.error) toast.error(infoResult.error)
        else if (modResult?.error) toast.error(modResult.error)
        else toast.success('Cambios guardados correctamente')
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Info general */}
      <div className="rounded-2xl border border-white/10 bg-white/5 p-6 space-y-4">
        <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-widest">Información del negocio</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="name" className="text-xs text-muted-foreground">Nombre del negocio *</Label>
            <Input id="name" name="name" placeholder="Barbería El Estilo" defaultValue={defaultValues?.name} required
              className="bg-white/5 border-white/10 focus:border-violet-500" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="business_type" className="text-xs text-muted-foreground">Tipo de negocio *</Label>
            <select id="business_type" name="business_type" defaultValue={defaultValues?.business_type ?? ''} required className={selectClass}>
              <option value="" disabled>Seleccionar...</option>
              {BUSINESS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="phone" className="text-xs text-muted-foreground">Teléfono</Label>
            <Input id="phone" name="phone" type="tel" placeholder="+52 55 1234 5678" defaultValue={defaultValues?.phone}
              className="bg-white/5 border-white/10 focus:border-violet-500" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="email" className="text-xs text-muted-foreground">Correo del negocio</Label>
            <Input id="email" name="email" type="email" placeholder="contacto@negocio.com" defaultValue={defaultValues?.email}
              className="bg-white/5 border-white/10 focus:border-violet-500" />
          </div>
        </div>

        <div className="flex items-center gap-6 pt-2">
          <div className="space-y-1.5">
            <Label htmlFor="brand_color" className="text-xs text-muted-foreground">Color de marca</Label>
            <div className="flex items-center gap-2">
              <input id="brand_color" name="brand_color" type="color"
                defaultValue={defaultValues?.brand_color ?? '#7c3aed'}
                className="h-9 w-14 rounded-xl border border-white/10 cursor-pointer p-0.5 bg-transparent" />
              <span className="text-xs text-muted-foreground">Color principal del panel</span>
            </div>
          </div>

          {mode === 'edit' && (
            <div className="space-y-1.5 ml-auto">
              <Label className="text-xs text-muted-foreground">Estado</Label>
              <button type="button" onClick={() => setIsActive((v) => !v)}
                className={`px-4 py-2 rounded-xl text-sm font-medium border transition-all ${
                  isActive
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20'
                    : 'bg-red-500/10 text-red-400 border-red-500/20 hover:bg-red-500/20'
                }`}>
                {isActive ? '● Activo' : '○ Inactivo'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Módulos */}
      <div className="rounded-2xl border border-white/10 bg-white/5 p-6 space-y-4">
        <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-widest">
          Módulos habilitados — {selectedModules.length} / {ALL_MODULES.length}
        </h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ALL_MODULES.map(({ key, label, desc, icon: Icon }) => {
            const active = selectedModules.includes(key)
            return (
              <button key={key} type="button" onClick={() => toggleModule(key)}
                className={`relative text-left p-4 rounded-xl border transition-all ${
                  active ? 'border-violet-500/40 bg-violet-500/10' : 'border-white/10 bg-white/3 hover:border-white/20 hover:bg-white/5'
                }`}>
                <div className="flex items-center justify-between mb-2">
                  <div className={`flex items-center justify-center w-8 h-8 rounded-lg border ${
                    active ? 'bg-violet-500/20 border-violet-500/30 text-violet-400' : 'bg-white/5 border-white/10 text-muted-foreground'
                  }`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  {active && (
                    <div className="flex items-center justify-center w-5 h-5 rounded-full bg-violet-600">
                      <Check className="w-3 h-3 text-white" />
                    </div>
                  )}
                </div>
                <p className={`font-medium text-sm ${active ? 'text-violet-300' : 'text-foreground'}`}>{label}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
              </button>
            )
          })}
        </div>
      </div>

      {/* Acciones */}
      <div className="flex justify-end gap-3">
        <Link href="/superadmin/tenants"
          className={`px-4 py-2 rounded-xl text-sm font-medium border border-white/10 hover:bg-white/5 transition-colors ${isPending ? 'pointer-events-none opacity-50' : ''}`}>
          Cancelar
        </Link>
        <Button type="submit" disabled={isPending}
          className="bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-500/20 px-6">
          {isPending
            ? (mode === 'create' ? 'Creando...' : 'Guardando...')
            : (mode === 'create' ? 'Crear negocio' : 'Guardar cambios')}
        </Button>
      </div>
    </form>
  )
}
