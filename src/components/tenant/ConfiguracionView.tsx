'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Copy, Check, Link2, ToggleLeft, ToggleRight, Save } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

type Tenant = {
  id: string
  name: string
  slug: string | null
  booking_mode: string
  brand_color: string
  phone: string | null
  email: string | null
}

interface Props {
  tenant:     Tenant
  bookingUrl: string | null
}

export function ConfiguracionView({ tenant, bookingUrl }: Props) {
  const router                           = useRouter()
  const [isPending, startTransition]     = useTransition()
  const [copied, setCopied]              = useState(false)
  const [slug, setSlug]                  = useState(tenant.slug ?? '')
  const [bookingMode, setBookingMode]    = useState(tenant.booking_mode)

  const previewUrl = slug
    ? (bookingUrl?.replace(`/${tenant.slug ?? ''}`, `/${slug}`) ?? `.../${slug}`)
    : null

  function handleCopy() {
    if (!bookingUrl) return
    navigator.clipboard.writeText(bookingUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function handleSave() {
    startTransition(async () => {
      const supabase = createClient()
      const { error } = await supabase
        .from('tenants')
        .update({ slug: slug || null, booking_mode: bookingMode as 'auto' | 'manual' })
        .eq('id', tenant.id)

      if (error) {
        if (error.code === '23505') {
          toast.error('Ese slug ya está en uso. Elige otro.')
        } else {
          toast.error('No se pudo guardar la configuración.')
        }
      } else {
        toast.success('Configuración guardada')
        router.refresh()
      }
    })
  }

  return (
    <div className="space-y-6 max-w-2xl">

      {/* Página pública de reservas */}
      <div className="rounded-2xl border border-white/10 bg-white/5 p-6 space-y-5">
        <div>
          <h2 className="font-semibold">Página pública de reservas</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Comparte este link con tus clientes — pueden reservar sin crear una cuenta
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="slug" className="text-xs text-muted-foreground">
            URL personalizada
          </Label>
          <div className="flex items-center gap-2">
            <div className="flex items-center flex-1 rounded-xl border border-white/10 bg-white/5 overflow-hidden">
              <span className="pl-3 pr-1 text-sm text-muted-foreground whitespace-nowrap">reservar/</span>
              <input
                id="slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-'))}
                placeholder="tu-negocio"
                className="flex-1 py-2.5 pr-3 bg-transparent text-sm text-white placeholder:text-zinc-600 focus:outline-none"
              />
            </div>
          </div>
          {previewUrl && (
            <p className="text-xs text-muted-foreground pl-1">{previewUrl}</p>
          )}
        </div>

        {bookingUrl && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-violet-500/5 border border-violet-500/20">
            <Link2 className="w-4 h-4 text-violet-400 shrink-0" />
            <p className="text-sm text-violet-300 truncate flex-1">{bookingUrl}</p>
            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 text-xs text-violet-400 hover:text-violet-300 transition-colors shrink-0"
            >
              {copied ? <><Check className="w-3.5 h-3.5" /> Copiado</> : <><Copy className="w-3.5 h-3.5" /> Copiar</>}
            </button>
          </div>
        )}
      </div>

      {/* Modo de aprobación */}
      <div className="rounded-2xl border border-white/10 bg-white/5 p-6 space-y-5">
        <div>
          <h2 className="font-semibold">Modo de aprobación</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Decide si las reservas públicas se confirman solas o requieren tu aprobación
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          {[
            {
              value: 'auto',
              title: 'Automático',
              desc: 'Las citas se confirman inmediatamente al reservar. Ideal cuando tienes horarios fijos.',
            },
            {
              value: 'manual',
              title: 'Manual',
              desc: 'Cada reserva llega como solicitud pendiente. Tú decides si confirmarla o rechazarla.',
            },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setBookingMode(opt.value)}
              className={`text-left p-4 rounded-xl border transition-all ${
                bookingMode === opt.value
                  ? 'border-violet-500/40 bg-violet-500/10'
                  : 'border-white/10 bg-white/3 hover:bg-white/5'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <p className={`font-medium text-sm ${bookingMode === opt.value ? 'text-violet-300' : ''}`}>
                  {opt.title}
                </p>
                {bookingMode === opt.value
                  ? <ToggleRight className="w-5 h-5 text-violet-400" />
                  : <ToggleLeft className="w-5 h-5 text-muted-foreground" />}
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{opt.desc}</p>
            </button>
          ))}
        </div>

        {bookingMode === 'manual' && (
          <div className="flex items-start gap-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 px-4 py-3">
            <p className="text-xs text-amber-400">
              Las solicitudes pendientes aparecen en <strong>Solicitudes</strong> en el menú lateral con un contador de notificación.
            </p>
          </div>
        )}
      </div>

      <Button
        onClick={handleSave}
        disabled={isPending}
        className="bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-500/20 gap-2"
      >
        <Save className="w-4 h-4" />
        {isPending ? 'Guardando...' : 'Guardar configuración'}
      </Button>
    </div>
  )
}
