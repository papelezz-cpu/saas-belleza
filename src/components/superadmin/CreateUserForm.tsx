'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createTenantUser } from '@/lib/actions/tenants'
import { UserPlus, X } from 'lucide-react'

export function CreateUserForm({ tenantId }: { tenantId: string }) {
  const [open, setOpen]           = useState(false)
  const [isPending, startTransition] = useTransition()

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData(e.currentTarget)
    startTransition(async () => {
      const result = await createTenantUser(tenantId, formData)
      if (result?.error) {
        toast.error(result.error)
      } else {
        toast.success('Usuario creado correctamente')
        setOpen(false)
        ;(e.target as HTMLFormElement).reset()
      }
    })
  }

  if (!open) {
    return (
      <button onClick={() => setOpen(true)}
        className="flex items-center justify-center gap-2 w-full py-3 rounded-xl border border-dashed border-white/10 text-sm text-muted-foreground hover:text-foreground hover:border-violet-500/30 hover:bg-violet-500/5 transition-all">
        <UserPlus className="w-4 h-4" /> Agregar usuario
      </button>
    )
  }

  return (
    <div className="rounded-xl border border-violet-500/20 bg-violet-500/5 p-5">
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex items-center justify-between mb-1">
          <p className="text-sm font-semibold">Nuevo usuario</p>
          <button type="button" onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="full_name" className="text-xs text-muted-foreground">Nombre completo</Label>
            <Input id="full_name" name="full_name" placeholder="Ana García"
              className="bg-white/5 border-white/10 focus:border-violet-500" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="user_email" className="text-xs text-muted-foreground">Correo *</Label>
            <Input id="user_email" name="email" type="email" placeholder="ana@negocio.com" required
              className="bg-white/5 border-white/10 focus:border-violet-500" />
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <Label htmlFor="user_password" className="text-xs text-muted-foreground">Contraseña *</Label>
            <Input id="user_password" name="password" type="password" placeholder="Mínimo 6 caracteres" required minLength={6}
              className="bg-white/5 border-white/10 focus:border-violet-500" />
          </div>
        </div>

        <div className="flex gap-2 pt-2 border-t border-white/10">
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)} disabled={isPending}
            className="flex-1 border-white/10 hover:bg-white/5">Cancelar</Button>
          <Button type="submit" size="sm" disabled={isPending}
            className="flex-1 bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-500/20">
            {isPending ? 'Creando...' : 'Crear usuario'}
          </Button>
        </div>
      </form>
    </div>
  )
}
