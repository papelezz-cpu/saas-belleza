'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { createCustomer, updateCustomer, deleteCustomer } from '@/lib/actions/customers'
import { Plus, X, User, Phone, Mail, Search, Pencil, Trash2 } from 'lucide-react'
import type { Database } from '@/lib/supabase/types'

type Customer = Database['public']['Tables']['customers']['Row']

const AVATAR_COLORS = ['#7c3aed','#2563eb','#059669','#d97706','#dc2626','#0891b2','#db2777']
function avatarColor(name: string) {
  let h = 0; for (const c of name) h = c.charCodeAt(0) + ((h << 5) - h)
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length]
}
function initials(name: string) {
  return name.split(' ').slice(0,2).map(w=>w[0]).join('').toUpperCase()
}

export function CustomersList({ customers }: { customers: Customer[] }) {
  const [showForm, setShowForm]   = useState(false)
  const [editingId, setEditingId] = useState<string|null>(null)
  const [search, setSearch]       = useState('')

  const filtered = customers.filter(c =>
    c.full_name.toLowerCase().includes(search.toLowerCase()) ||
    c.phone?.includes(search) || c.email?.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">Clientes</h1>
          <p className="page-subtitle">{customers.length} cliente{customers.length!==1?'s':''} registrado{customers.length!==1?'s':''}</p>
        </div>
        {!showForm && !editingId && (
          <button onClick={() => setShowForm(true)} className="btn-primary">
            <Plus className="w-4 h-4" /> Nuevo cliente
          </button>
        )}
      </div>

      {showForm && <CustomerForm mode="create" onClose={() => setShowForm(false)} />}
      {editingId && <CustomerForm mode="edit" customer={customers.find(c=>c.id===editingId)} onClose={() => setEditingId(null)} />}

      {customers.length > 5 && (
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#52525b]" />
          <input placeholder="Buscar por nombre, telefono o email..." value={search} onChange={e=>setSearch(e.target.value)} className="ui-input pl-10" />
        </div>
      )}

      {customers.length === 0 && !showForm && (
        <div className="ui-card">
          <div className="empty-state">
            <User className="empty-icon w-10 h-10" />
            <p className="empty-title">Sin clientes registrados</p>
            <p className="empty-hint">Agrega clientes para gestionar sus citas</p>
            <button onClick={() => setShowForm(true)} className="btn-primary mt-4"><Plus className="w-4 h-4" /> Agregar cliente</button>
          </div>
        </div>
      )}

      {filtered.length > 0 && (
        <div className="ui-card overflow-hidden">
          <table className="ui-table">
            <thead>
              <tr><th>Cliente</th><th>Telefono</th><th>Email</th><th>Notas</th><th className="w-20"/></tr>
            </thead>
            <tbody>
              {filtered.map(c => (
                <tr key={c.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center justify-center w-8 h-8 rounded-full text-white text-xs font-bold shrink-0" style={{background:avatarColor(c.full_name)}}>
                        {initials(c.full_name)}
                      </div>
                      <p className="font-medium text-white text-sm">{c.full_name}</p>
                    </div>
                  </td>
                  <td>{c.phone ? <a href={`tel:${c.phone}`} className="flex items-center gap-1 text-violet-400 hover:text-violet-300 text-xs"><Phone className="w-3 h-3"/>{c.phone}</a> : <span className="text-[#52525b]">-</span>}</td>
                  <td>{c.email ? <a href={`mailto:${c.email}`} className="text-xs text-[#a1a1aa] hover:text-white">{c.email}</a> : <span className="text-[#52525b]">-</span>}</td>
                  <td><p className="text-xs text-[#71717a] truncate max-w-[160px]">{c.notes ?? '-'}</p></td>
                  <td>
                    <div className="flex items-center gap-1">
                      <button onClick={() => setEditingId(c.id)} className="btn-icon"><Pencil className="w-3.5 h-3.5"/></button>
                      <DeleteCustomer id={c.id} name={c.full_name}/>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function DeleteCustomer({ id, name }: { id: string; name: string }) {
  const [, startTransition] = useTransition()
  return (
    <button onClick={() => {
      if (!confirm(`Eliminar a "${name}"?`)) return
      startTransition(async () => {
        const r = await deleteCustomer(id)
        if (r?.error) toast.error(r.error); else toast.success('Cliente eliminado')
      })
    }} className="btn-icon text-[#52525b] hover:text-red-400">
      <Trash2 className="w-3.5 h-3.5"/>
    </button>
  )
}

function CustomerForm({ mode, customer, onClose }: { mode:'create'|'edit'; customer?: Customer; onClose: () => void }) {
  const [isPending, startTransition] = useTransition()
  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    startTransition(async () => {
      const r = mode==='create' ? await createCustomer(fd) : await updateCustomer(customer!.id, fd)
      if (r?.error) toast.error(r.error)
      else { toast.success(mode==='create'?'Cliente creado':'Cliente actualizado'); onClose() }
    })
  }
  return (
    <div className="ui-card p-5">
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm font-semibold text-white">{mode==='create'?'Nuevo cliente':'Editar cliente'}</p>
        <button onClick={onClose} className="btn-icon"><X className="w-4 h-4"/></button>
      </div>
      <form onSubmit={handleSubmit} className="grid sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className="ui-label">Nombre completo *</label>
          <input name="full_name" placeholder="Juan Perez" defaultValue={customer?.full_name} required autoFocus className="ui-input"/>
        </div>
        <div>
          <label className="ui-label">Telefono</label>
          <input name="phone" placeholder="+52 55 1234 5678" defaultValue={customer?.phone??''} className="ui-input"/>
        </div>
        <div>
          <label className="ui-label">Email</label>
          <input name="email" type="email" placeholder="cliente@email.com" defaultValue={customer?.email??''} className="ui-input"/>
        </div>
        <div className="sm:col-span-2">
          <label className="ui-label">Notas</label>
          <input name="notes" placeholder="Alergias, preferencias, etc." defaultValue={customer?.notes??''} className="ui-input"/>
        </div>
        <div className="sm:col-span-2 flex gap-2 pt-2">
          <button type="button" onClick={onClose} className="btn-outline flex-1 justify-center">Cancelar</button>
          <button type="submit" disabled={isPending} className="btn-primary flex-1 justify-center">
            {isPending ? 'Guardando...' : mode==='create'?'Crear cliente':'Guardar cambios'}
          </button>
        </div>
      </form>
    </div>
  )
}
