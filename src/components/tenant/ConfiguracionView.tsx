'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Copy, Check, Link2, Save } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { ThemeCustomizer } from '@/components/tenant/ThemeCustomizer'

type Tenant = {
  id:           string
  name:         string
  slug:         string | null
  booking_mode: string
  brand_color:  string
  phone:        string | null
  email:        string | null
}

interface Props {
  tenant:     Tenant
  bookingUrl: string | null
}

export function ConfiguracionView({ tenant, bookingUrl }: Props) {
  const router                       = useRouter()
  const [isPending, startTransition] = useTransition()
  const [copied, setCopied]          = useState(false)
  const [slug, setSlug]              = useState(tenant.slug ?? '')
  const [bookingMode, setBookingMode] = useState(tenant.booking_mode)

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
        toast.error(error.code === '23505' ? 'Ese slug ya esta en uso.' : 'No se pudo guardar.')
      } else {
        toast.success('Configuracion guardada')
        router.refresh()
      }
    })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 36 }}>

      {/* â”€â”€ Apariencia â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <section>
        <div style={{ marginBottom: 24 }}>
          <h2 style={{
            fontFamily: 'var(--font-display), Georgia, serif',
            fontSize: 20, fontWeight: 600,
            color: 'var(--text-primary)',
            letterSpacing: '-.015em', marginBottom: 6,
          }}>
            Apariencia
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6 }}>
            Personaliza el tema y el color de acento de tu panel.
            Los cambios se aplican en tiempo real.
          </p>
        </div>
        <ThemeCustomizer />
      </section>

      {/* Divider */}
      <div style={{ height: 1, background: 'var(--border-subtle)' }} />

      {/* â”€â”€ Pagina de reservas â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <section style={{ maxWidth: 560 }}>
        <div style={{ marginBottom: 22 }}>
          <h2 style={{
            fontFamily: 'var(--font-display), Georgia, serif',
            fontSize: 20, fontWeight: 600,
            color: 'var(--text-primary)',
            letterSpacing: '-.015em', marginBottom: 6,
          }}>
            Pagina de reservas
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6 }}>
            Comparte este enlace con tus clientes. Pueden reservar sin crear cuenta.
          </p>
        </div>

        {/* URL field */}
        <div style={{ marginBottom: 16 }}>
          <p style={{
            fontSize: 10, fontWeight: 700, letterSpacing: '.12em',
            textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 8,
          }}>
            URL personalizada
          </p>
          <div style={{
            display: 'flex', alignItems: 'center',
            background: 'var(--bg-surface)',
            borderRadius: 10,
            boxShadow: 'var(--shadow-sm)',
            overflow: 'hidden',
          }}>
            <span style={{
              padding: '0 12px 0 14px',
              fontSize: 13, color: 'var(--text-muted)',
              borderRight: '1px solid var(--border-subtle)',
              height: 44, display: 'flex', alignItems: 'center',
              whiteSpace: 'nowrap', flexShrink: 0,
            }}>
              reservar/
            </span>
            <input
              value={slug}
              onChange={e => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-'))}
              placeholder="tu-negocio"
              style={{
                flex: 1, height: 44, padding: '0 14px',
                background: 'transparent', border: 'none',
                fontSize: 13, color: 'var(--text-primary)', fontFamily: 'inherit',
                outline: 'none',
              }}
            />
          </div>
          {previewUrl && (
            <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8, letterSpacing: '.01em' }}>
              {previewUrl}
            </p>
          )}
        </div>

        {/* URL actual */}
        {bookingUrl && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '12px 14px',
            background: 'var(--accent-subtle)',
            borderRadius: 10,
            boxShadow: 'var(--shadow-sm)',
            marginBottom: 24,
          }}>
            <Link2 style={{ width: 14, height: 14, color: 'var(--accent)', flexShrink: 0 }} />
            <p style={{
              fontSize: 12, color: 'var(--accent)',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1,
              fontFamily: 'var(--font-jetbrains), monospace', letterSpacing: '.01em',
            }}>
              {bookingUrl}
            </p>
            <button
              onClick={handleCopy}
              style={{
                display: 'flex', alignItems: 'center', gap: 5,
                fontSize: 11, fontWeight: 600, color: 'var(--accent)',
                background: 'none', border: 'none', cursor: 'pointer',
                fontFamily: 'inherit', letterSpacing: '.02em', flexShrink: 0,
              }}
            >
              {copied
                ? <><Check style={{ width: 12, height: 12 }} /> Copiado</>
                : <><Copy style={{ width: 12, height: 12 }} /> Copiar</>
              }
            </button>
          </div>
        )}

        {/* Modo de aprobacion */}
        <div style={{ marginBottom: 24 }}>
          <p style={{
            fontSize: 10, fontWeight: 700, letterSpacing: '.12em',
            textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 12,
          }}>
            Modo de aprobacion
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {[
              { value: 'auto',   title: 'Automatico', desc: 'Las citas se confirman al instante.' },
              { value: 'manual', title: 'Manual',      desc: 'Tu apruebas cada solicitud.' },
            ].map(opt => {
              const active = bookingMode === opt.value
              return (
                <button
                  key={opt.value}
                  onClick={() => setBookingMode(opt.value)}
                  style={{
                    textAlign: 'left', padding: '16px',
                    borderRadius: 12, border: 'none', cursor: 'pointer',
                    background: 'var(--bg-surface)',
                    boxShadow: active
                      ? 'var(--shadow-md), 0 0 0 1.5px var(--accent)'
                      : 'var(--shadow-sm)',
                    transition: 'box-shadow .2s',
                    fontFamily: 'inherit',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <p style={{
                      fontSize: 13, fontWeight: 600,
                      color: active ? 'var(--accent)' : 'var(--text-primary)',
                    }}>
                      {opt.title}
                    </p>
                    <div style={{
                      width: 16, height: 16, borderRadius: '50%',
                      background: active ? 'var(--accent)' : 'var(--bg-elevated)',
                      border: active ? 'none' : '1.5px solid var(--border-default)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      flexShrink: 0,
                    }}>
                      {active && <Check style={{ width: 9, height: 9, color: 'var(--accent-fg)' }} />}
                    </div>
                  </div>
                  <p style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    {opt.desc}
                  </p>
                </button>
              )
            })}
          </div>
        </div>

        {/* Save */}
        <button
          onClick={handleSave}
          disabled={isPending}
          style={{
            display: 'flex', alignItems: 'center', gap: 8,
            height: 42, padding: '0 22px',
            borderRadius: 10, border: 'none', cursor: isPending ? 'not-allowed' : 'pointer',
            background: 'var(--accent)', color: 'var(--accent-fg)',
            fontSize: 14, fontWeight: 600, fontFamily: 'inherit',
            boxShadow: 'var(--shadow-accent)',
            opacity: isPending ? .6 : 1,
            transition: 'opacity .15s',
          }}
        >
          <Save style={{ width: 15, height: 15 }} />
          {isPending ? 'Guardando...' : 'Guardar configuracion'}
        </button>
      </section>
    </div>
  )
}

