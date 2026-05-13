'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Copy, Check, Link2, Save, Globe, ExternalLink, Lock, BookOpen, CalendarDays, Users, DollarSign, MessageCircle, BarChart2, CalendarOff, Bell, Monitor } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { ThemeCustomizer } from '@/components/tenant/ThemeCustomizer'
import { PushNotificationsToggle } from '@/components/tenant/PushNotificationsToggle'
import { ClosuresManager } from '@/components/tenant/ClosuresManager'
import type { ModuleKey } from '@/lib/supabase/types'

type Tenant = {
  id:                  string
  name:                string
  slug:                string | null
  booking_mode:        string
  brand_color:         string
  phone:               string | null
  email:               string | null
  public_page_enabled?: boolean
}

interface Closure {
  id:         string
  date_from:  string
  date_to:    string
  label:      string | null
  created_at: string
}

interface Props {
  tenant:        Tenant
  bookingUrl:    string | null
  publicUrl?:    string | null
  activeModules?: ModuleKey[]
  closures?:     Closure[]
}

const MODULE_LABELS: Record<ModuleKey, { label: string; icon: React.ElementType }> = {
  catalogo:      { label: 'Catálogo',      icon: BookOpen     },
  agenda:        { label: 'Agenda',        icon: CalendarDays },
  turnos:        { label: 'Turnos',        icon: Users        },
  ingresos:      { label: 'Ingresos',      icon: DollarSign   },
  whatsapp:      { label: 'WhatsApp',      icon: MessageCircle},
  analytics:     { label: 'Analytics',     icon: BarChart2    },
  ausencias:     { label: 'Ausencias',     icon: CalendarOff  },
  recordatorios: { label: 'Recordatorios', icon: Bell         },
  pantalla:      { label: 'Pantalla TV',   icon: Monitor      },
}

export function ConfiguracionView({ tenant, bookingUrl, publicUrl, activeModules = [], closures = [] }: Props) {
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

  // Landing: solo si el superadmin la habilitó explícitamente.
  const publicEnabled  = tenant.public_page_enabled === true && !!tenant.slug

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 36 }}>

      {/* ── Tu plan (gestionado por superadmin, solo lectura) ─── */}
      <section>
        <div style={{ marginBottom: 22 }}>
          <h2 style={{
            fontFamily: 'var(--font-display), Georgia, serif',
            fontSize: 20, fontWeight: 600,
            color: 'var(--text-primary)',
            letterSpacing: '-.015em', marginBottom: 6,
          }}>
            Tu plan
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Lock style={{ width: 12, height: 12 }} />
            Gestionado por el equipo de la plataforma. Para activar funciones contacta a tu asesor.
          </p>
        </div>

        {/* Landing (gated) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, marginBottom: 14 }}>
          {[
            {
              kind: 'landing' as const,
              active: publicEnabled,
              icon: Globe,
              label: 'Página pública',
              desc: publicEnabled ? 'Landing de tu negocio' : 'Función no disponible en tu plan actual',
              url: publicUrl,
              badge: publicEnabled ? 'ACTIVA' : 'NO DISPONIBLE',
              gated: !publicEnabled,
            },
          ].map(item => {
            const Ic = item.icon
            const dim = item.gated
            return (
              <div key={item.label} style={{
                padding: '16px 18px', borderRadius: 14,
                background: 'var(--bg-surface)',
                boxShadow: 'var(--shadow-sm)',
                display: 'flex', alignItems: 'center', gap: 14,
                opacity: dim ? .6 : 1,
              }}>
                <div style={{
                  width: 38, height: 38, borderRadius: 10, flexShrink: 0,
                  background: item.active ? 'var(--accent-subtle-2)' : 'var(--bg-elevated)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Ic style={{ width: 16, height: 16, color: item.active ? 'var(--accent)' : 'var(--text-muted)' }} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2, flexWrap: 'wrap' }}>
                    <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>{item.label}</p>
                    <span style={{
                      fontSize: 10, fontWeight: 700, letterSpacing: '.06em',
                      padding: '2px 8px', borderRadius: 999,
                      background: item.active ? 'var(--ok-bg)' : 'var(--bg-elevated)',
                      color: item.active ? 'var(--ok)' : 'var(--text-muted)',
                      whiteSpace: 'nowrap',
                    }}>
                      {item.badge}
                    </span>
                  </div>
                  <p style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{item.desc}</p>
                </div>
                {item.active && item.url && (
                  <a href={item.url} target="_blank" rel="noreferrer"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--accent)', textDecoration: 'none', flexShrink: 0 }}>
                    Ver <ExternalLink style={{ width: 11, height: 11 }} />
                  </a>
                )}
              </div>
            )
          })}
        </div>

        {/* Módulos activos */}
        <div style={{
          padding: '16px 18px', borderRadius: 14,
          background: 'var(--bg-surface)',
          boxShadow: 'var(--shadow-sm)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <p style={{
              fontSize: 10, fontWeight: 700, letterSpacing: '.14em',
              textTransform: 'uppercase', color: 'var(--text-muted)',
            }}>
              Módulos habilitados
            </p>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {activeModules.length} de {Object.keys(MODULE_LABELS).length}
            </span>
          </div>
          {activeModules.length === 0 ? (
            <p style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic' }}>
              No tienes módulos habilitados. Contacta al equipo para activarlos.
            </p>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {(Object.keys(MODULE_LABELS) as ModuleKey[]).map(key => {
                const meta = MODULE_LABELS[key]
                const active = activeModules.includes(key)
                if (!active) return null
                const Ic = meta.icon
                return (
                  <span key={key} style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6,
                    padding: '6px 12px', borderRadius: 999,
                    background: 'var(--accent-subtle)',
                    color: 'var(--accent)',
                    fontSize: 12, fontWeight: 500,
                  }}>
                    <Ic style={{ width: 12, height: 12 }} />
                    {meta.label}
                  </span>
                )
              })}
            </div>
          )}
        </div>
      </section>

      {/* Divider */}
      <div style={{ height: 1, background: 'var(--border-subtle)' }} />

      {/* ── Notificaciones ─────────────────────────────────────── */}
      <section>
        <div style={{ marginBottom: 22 }}>
          <h2 style={{
            fontFamily: 'var(--font-display), Georgia, serif',
            fontSize: 20, fontWeight: 600,
            color: 'var(--text-primary)',
            letterSpacing: '-.015em', marginBottom: 6,
          }}>
            Notificaciones
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6 }}>
            Recibe alertas en este dispositivo cuando entre una nueva reserva o solicitud,
            incluso con la app cerrada.
          </p>
        </div>
        <PushNotificationsToggle />
      </section>

      {/* Divider */}
      <div style={{ height: 1, background: 'var(--border-subtle)' }} />

      {/* ── Días de cierre / festivos ──────────────────────────── */}
      <section>
        <div style={{ marginBottom: 22 }}>
          <h2 style={{
            fontFamily: 'var(--font-display), Georgia, serif',
            fontSize: 20, fontWeight: 600,
            color: 'var(--text-primary)',
            letterSpacing: '-.015em', marginBottom: 6,
          }}>
            Días de cierre
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6 }}>
            Marca festivos o vacaciones. Las citas existentes en esos días se
            cancelarán y la página de reservas bloqueará esas fechas para los clientes.
          </p>
        </div>
        <ClosuresManager initialClosures={closures} />
      </section>

      {/* Divider */}
      <div style={{ height: 1, background: 'var(--border-subtle)' }} />

      {/* ── Apariencia ─────────────────────────────────────────── */}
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

