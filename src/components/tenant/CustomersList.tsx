'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createCustomer, updateCustomer, deleteCustomer } from '@/lib/actions/customers'
import { Plus, Pencil, Trash2, Phone, Mail, X, Search, Users, StickyNote } from 'lucide-react'
import type { Database } from '@/lib/supabase/types'

type Customer = Database['public']['Tables']['customers']['Row']

const AVATAR_COLORS = [
  'bg-rose-500/15 text-rose-400',
  'bg-orange-500/15 text-orange-400',
  'bg-amber-500/15 text-amber-400',
  'bg-emerald-500/15 text-emerald-400',
  'bg-teal-500/15 text-teal-400',
  'bg-sky-500/15 text-sky-400',
  'bg-violet-500/15 text-[var(--ds-accent)]',
  'bg-pink-500/15 text-pink-400',
]

function avatarColor(name: string) {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash)
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length]
}

function initials(name: string) {
  return name.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase()
}

export function CustomersList({ customers }: { customers: Customer[] }) {
  const [showForm, setShowForm]   = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [search, setSearch]       = useState('')

  const filtered = customers.filter((c) =>
    c.full_name.toLowerCase().includes(search.toLowerCase()) ||
    c.phone?.includes(search) ||
    c.email?.toLowerCase().includes(search.toLowerCase())
  )

  const withPhone = customers.filter((c) => c.phone).length
  const withEmail = customers.filter((c) => c.email).length

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total clientes', value: customers.length, icon: Users,  color: 'text-[var(--ds-accent)] bg-[var(--ds-accent-bg)] border-[var(--ds-accent-line)]' },
          { label: 'Con telÃ©fono',   value: withPhone,        icon: Phone,  color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
          { label: 'Con email',      value: withEmail,        icon: Mail,   color: 'text-sky-400 bg-sky-500/10 border-sky-500/20' },
        ].map(({ label, value, icon: Icon, color }) => (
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

      {/* Barra de acciones */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Buscar clientes..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 bg-white/5 border-white/10 focus:border-[var(--ds-accent)]"
          />
        </div>
        {!showForm && (
          <Button
            onClick={() => setShowForm(true)}
            className="bg-[var(--ds-accent)] hover:bg-[var(--ds-accent-2)] text-[var(--ds-accent-fg)] shadow-[var(--shadow-accent)] transition-all duration-200 gap-2"
          >
            <Plus className="w-4 h-4" /> Nuevo cliente
          </Button>
        )}
      </div>

      {showForm && <CustomerForm mode="create" onClose={() => setShowForm(false)} />}

      {/* Empty state */}
      {filtered.length === 0 && !showForm ? (
        <div className="flex flex-col items-center justify-center py-20 text-center rounded-2xl border border-dashed border-white/10">
          <div className="p-4 rounded-2xl bg-white/5 mb-4">
            <Users className="w-8 h-8 text-muted-foreground" />
          </div>
          <p className="font-medium">{customers.length === 0 ? 'AÃºn no hay clientes' : 'Sin resultados'}</p>
          <p className="text-sm text-muted-foreground mt-1">
            {customers.length === 0 ? 'Agrega tu primer cliente' : 'Intenta con otro nombre o telÃ©fono'}
          </p>
          {customers.length === 0 && (
            <Button
              onClick={() => setShowForm(true)}
              variant="outline"
              className="mt-5 border-[var(--ds-accent-line)] text-[var(--ds-accent)] hover:bg-[var(--ds-accent-bg)] gap-2"
            >
              <Plus className="w-4 h-4" /> Agregar primer cliente
            </Button>
          )}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((customer, i) =>
            editingId === customer.id ? (
              <div key={customer.id} className="sm:col-span-2 lg:col-span-3">
                <CustomerForm mode="edit" customer={customer} onClose={() => setEditingId(null)} />
              </div>
            ) : (
              <CustomerCard
                key={customer.id}
                customer={customer}
                index={i}
                onEdit={() => setEditingId(customer.id)}
              />
            )
          )}
        </div>
      )}
    </div>
  )
}

// â”€â”€â”€ Tarjeta â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function CustomerCard({ customer, index, onEdit }: { customer: Customer; index: number; onEdit: () => void }) {
  const [isPending, startTransition] = useTransition()
  const color = avatarColor(customer.full_name)

  function handleDelete() {
    if (!confirm(`Â¿Eliminar a "${customer.full_name}"? Esta acciÃ³n no se puede deshacer.`)) return
    startTransition(async () => {
      const result = await deleteCustomer(customer.id)
      if (result?.error) toast.error(result.error)
      else toast.success('Cliente eliminado')
    })
  }

  return (
    <div
      className="group animate-fade-in rounded-2xl border border-white/10 bg-white/5 hover:bg-white/8 hover:border-[var(--ds-accent-line)] transition-all duration-200 p-5"
      style={{ animationDelay: `${index * 40}ms` }}
    >
      <div className="flex items-start justify-between gap-2 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`flex items-center justify-center w-11 h-11 rounded-full text-sm font-bold shrink-0 ${color}`}>
            {initials(customer.full_name)}
          </div>
          <div className="min-w-0">
            <p className="font-semibold truncate">{customer.full_name}</p>
            {!customer.phone && !customer.email && (
              <p className="text-xs text-muted-foreground mt-0.5">Sin datos de contacto</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
          <button
            onClick={onEdit}
            disabled={isPending}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-[var(--ds-accent)] hover:bg-[var(--ds-accent-bg)] transition-colors"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleDelete}
            disabled={isPending}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="space-y-1.5">
        {customer.phone && (
          <a href={`tel:${customer.phone}`} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors group/link">
            <div className="flex items-center justify-center w-6 h-6 rounded-md bg-white/5 group-hover/link:bg-emerald-500/10 transition-colors">
              <Phone className="w-3 h-3 group-hover/link:text-emerald-400" />
            </div>
            {customer.phone}
          </a>
        )}
        {customer.email && (
          <a href={`mailto:${customer.email}`} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors group/link">
            <div className="flex items-center justify-center w-6 h-6 rounded-md bg-white/5 group-hover/link:bg-sky-500/10 transition-colors">
              <Mail className="w-3 h-3 group-hover/link:text-sky-400" />
            </div>
            <span className="truncate">{customer.email}</span>
          </a>
        )}
        {customer.notes && (
          <div className="flex items-start gap-2 text-muted-foreground">
            <div className="flex items-center justify-center w-6 h-6 rounded-md bg-white/5 shrink-0 mt-0.5">
              <StickyNote className="w-3 h-3" />
            </div>
            <span className="text-xs line-clamp-2 leading-relaxed">{customer.notes}</span>
          </div>
        )}
      </div>
    </div>
  )
}

// â”€â”€â”€ Formulario â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function CustomerForm({
  mode, customer, onClose,
}: {
  mode: 'create' | 'edit'; customer?: Customer; onClose: () => void
}) {
  const [isPending, startTransition] = useTransition()

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    startTransition(async () => {
      const result = mode === 'create'
        ? await createCustomer(formData)
        : await updateCustomer(customer!.id, formData)
      if (result?.error) { toast.error(result.error) }
      else { toast.success(mode === 'create' ? 'Cliente creado' : 'Cliente actualizado'); onClose() }
    })
  }

  return (
    <div className="rounded-2xl border border-[var(--ds-accent-line)] bg-violet-500/5 p-6">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-semibold">{mode === 'create' ? 'Nuevo cliente' : 'Editar cliente'}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {mode === 'create' ? 'Completa los datos del nuevo cliente' : 'Modifica los datos del cliente'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          {[
            { id: 'full_name', label: 'Nombre completo *', placeholder: 'Ej. MarÃ­a GonzÃ¡lez', type: 'text', required: true, defaultValue: customer?.full_name },
            { id: 'phone',     label: 'TelÃ©fono',          placeholder: 'Ej. 555-0000',        type: 'text', required: false, defaultValue: customer?.phone ?? '' },
            { id: 'email',     label: 'Email',             placeholder: 'Ej. maria@correo.com', type: 'email', required: false, defaultValue: customer?.email ?? '' },
            { id: 'notes',     label: 'Notas',             placeholder: 'Preferencias, alergias...', type: 'text', required: false, defaultValue: customer?.notes ?? '' },
          ].map(({ id, label, placeholder, type, required, defaultValue }) => (
            <div key={id} className="space-y-1.5">
              <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">{label}</Label>
              <Input
                id={id}
                name={id}
                type={type}
                placeholder={placeholder}
                defaultValue={defaultValue}
                required={required}
                autoFocus={id === 'full_name'}
                className="bg-white/5 border-white/10 focus:border-[var(--ds-accent)]"
              />
            </div>
          ))}
        </div>

        <div className="flex gap-2 pt-2 border-t border-white/10">
          <Button type="button" variant="outline" onClick={onClose} disabled={isPending} className="flex-1 border-white/10 hover:bg-white/5">
            Cancelar
          </Button>
          <Button type="submit" disabled={isPending} className="flex-1 bg-[var(--ds-accent)] hover:bg-[var(--ds-accent-2)] text-[var(--ds-accent-fg)] shadow-[var(--shadow-accent)]">
            {isPending ? 'Guardando...' : (mode === 'create' ? 'Crear cliente' : 'Guardar cambios')}
          </Button>
        </div>
      </form>
    </div>
  )
}

