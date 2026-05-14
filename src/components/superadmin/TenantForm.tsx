'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { createTenant, updateTenant, updateTenantModules } from '@/lib/actions/tenants'
import type { ModuleKey } from '@/lib/supabase/types'
import Link from 'next/link'
import { Check, BookOpen, CalendarDays, Users, DollarSign, MessageCircle, BarChart2, CalendarOff, Bell, Globe, ExternalLink, Monitor, Image as ImageIcon } from 'lucide-react'
import { InstagramIcon, FacebookIcon, TikTokIcon } from '@/components/public/social-icons'

const BUSINESS_OPTIONS = [
  { value: 'barberia', label: 'Barberia' },
  { value: 'salon',    label: 'Salon de belleza' },
  { value: 'clinica',  label: 'Clínica' },
]

const ALL_MODULES: { key: ModuleKey; label: string; desc: string; icon: React.ElementType }[] = [
  { key: 'catalogo', label: 'Catalogo',  desc: 'Servicios y precios',        icon: BookOpen },
  { key: 'agenda',        label: 'Agenda',         desc: 'Citas con calendario',         icon: CalendarDays },
  { key: 'turnos',        label: 'Turnos',         desc: 'Cola digital en tiempo real',  icon: Users },
  { key: 'ingresos',      label: 'Ingresos',       desc: 'Control de cobros',            icon: DollarSign },
  { key: 'whatsapp',      label: 'WhatsApp',       desc: 'Recordatorios por WhatsApp',   icon: MessageCircle },
  { key: 'analytics',     label: 'Analytics',      desc: 'Reportes y tendencias',        icon: BarChart2 },
  { key: 'ausencias',     label: 'Ausencias',      desc: 'Vacaciones y permisos',        icon: CalendarOff },
  { key: 'recordatorios', label: 'Recordatorios',  desc: 'Recordatorios de citas',       icon: Bell },
  { key: 'pantalla',      label: 'Pantalla TV',    desc: 'Display de turnos para TV',    icon: Monitor },
]

interface Props {
  mode: 'create' | 'edit'
  tenantId?: string
  defaultValues?: {
    name: string; business_type: string; phone: string
    email: string; brand_color: string; is_active: boolean
    slug?: string | null; description?: string | null; public_page_enabled?: boolean
    address?: string | null
    hero_image_url?: string | null
    instagram_url?: string | null
    tiktok_url?: string | null
    facebook_url?: string | null
    whatsapp_number?: string | null
    salon_hero_1?: string | null
    salon_hero_2?: string | null
    salon_experience?: string | null
  }
  activeModules?: ModuleKey[]
}

export function TenantForm({ mode, tenantId, defaultValues, activeModules = [] }: Props) {
  const [isPending, startTransition] = useTransition()
  const [selectedModules, setSelectedModules] = useState<ModuleKey[]>(activeModules)
  const [isActive, setIsActive] = useState(defaultValues?.is_active ?? true)
  const [publicEnabled, setPublicEnabled] = useState(defaultValues?.public_page_enabled ?? false)
  const [slug, setSlug] = useState(defaultValues?.slug ?? '')

  function toggleModule(key: ModuleKey) {
    setSelectedModules(prev => prev.includes(key) ? prev.filter(m => m !== key) : [...prev, key])
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    fd.set('is_active', String(isActive))
    fd.set('public_page_enabled', String(publicEnabled))
    selectedModules.forEach(m => fd.append('modules', m))

    startTransition(async () => {
      if (mode === 'create') {
        const r = await createTenant(fd)
        if (r?.error) toast.error(r.error)
        else toast.success('Negocio creado correctamente')
      } else {
        const [r1, r2] = await Promise.all([
          updateTenant(tenantId!, fd),
          updateTenantModules(tenantId!, selectedModules),
        ])
        if (r1?.error) toast.error(r1.error)
        else if (r2?.error) toast.error(r2.error)
        else toast.success('Cambios guardados correctamente')
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* ── Informacion del negocio ───────────────────────── */}
      <div className="surface" style={{ padding: '24px 26px' }}>
        <p style={{
          fontSize: 10, fontWeight: 700, letterSpacing: '.14em',
          textTransform: 'uppercase', color: 'var(--text-muted)',
          marginBottom: 20,
        }}>
          Informacion del negocio
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 16 }}>
          <div className="field" style={{ gridColumn: '1 / -1' }}>
            <label htmlFor="name" className="field-label">Nombre del negocio *</label>
            <input id="name" name="name" placeholder="Barberia El Estilo"
              defaultValue={defaultValues?.name} required className="field-input" />
          </div>

          <div className="field">
            <label htmlFor="business_type" className="field-label">Tipo de negocio *</label>
            <select id="business_type" name="business_type"
              defaultValue={defaultValues?.business_type ?? ''}
              required className="field-input"
              style={{ cursor: 'pointer' }}>
              <option value="" disabled>Seleccionar...</option>
              {BUSINESS_OPTIONS.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="phone" className="field-label">Telefono</label>
            <input id="phone" name="phone" type="tel"
              placeholder="+52 55 1234 5678"
              defaultValue={defaultValues?.phone} className="field-input" />
          </div>

          <div className="field" style={{ gridColumn: '1 / -1' }}>
            <label htmlFor="email" className="field-label">Correo del negocio</label>
            <input id="email" name="email" type="email"
              placeholder="contacto@negocio.com"
              defaultValue={defaultValues?.email} className="field-input" />
          </div>

          <div className="field" style={{ gridColumn: '1 / -1' }}>
            <label htmlFor="address" className="field-label">Direccion</label>
            <input id="address" name="address" type="text"
              placeholder="Calle, numero, colonia, ciudad"
              defaultValue={defaultValues?.address ?? ''} className="field-input" />
          </div>

          {/* Brand color + Estado */}
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 20, gridColumn: '1 / -1', flexWrap: 'wrap' }}>
            <div className="field">
              <label htmlFor="brand_color" className="field-label">Color de marca</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <input
                  id="brand_color" name="brand_color" type="color"
                  defaultValue={defaultValues?.brand_color ?? '#C6A15B'}
                  style={{
                    width: 48, height: 44, borderRadius: 9,
                    border: '1px solid var(--border-default)',
                    cursor: 'pointer', padding: 3,
                    background: 'var(--bg-surface)',
                    boxShadow: 'var(--shadow-sm)',
                  }}
                />
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  Color de acento del panel del tenant
                </span>
              </div>
            </div>

            {mode === 'edit' && (
              <div className="field">
                <label className="field-label">Estado</label>
                <button
                  type="button"
                  onClick={() => setIsActive(v => !v)}
                  style={{
                    height: 44, padding: '0 18px',
                    borderRadius: 9, border: 'none', cursor: 'pointer',
                    fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
                    background: isActive ? 'var(--ok-bg)' : 'var(--bad-bg)',
                    color: isActive ? 'var(--ok)' : 'var(--bad)',
                    transition: 'background .15s, color .15s',
                    display: 'flex', alignItems: 'center', gap: 7,
                  }}
                >
                  <span style={{ fontSize: 7 }}>●</span>
                  {isActive ? 'Activo' : 'Inactivo'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Pagina publica ───────────────────────────────── */}
      {mode === 'edit' && (
        <div className="surface" style={{ padding: '24px 26px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Globe style={{ width: 15, height: 15, color: 'var(--text-muted)' }} />
              <p style={{
                fontSize: 10, fontWeight: 700, letterSpacing: '.14em',
                textTransform: 'uppercase', color: 'var(--text-muted)',
              }}>
                Pagina publica del negocio
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPublicEnabled(v => !v)}
              disabled={!slug.trim()}
              style={{
                height: 36, padding: '0 16px',
                borderRadius: 9, border: 'none', cursor: slug.trim() ? 'pointer' : 'not-allowed',
                fontSize: 12, fontWeight: 600, fontFamily: 'inherit',
                background: publicEnabled ? 'var(--ok-bg)' : 'var(--bg-elevated)',
                color: publicEnabled ? 'var(--ok)' : 'var(--text-muted)',
                opacity: slug.trim() ? 1 : .5,
                transition: 'background .15s, color .15s',
                display: 'flex', alignItems: 'center', gap: 7,
              }}
            >
              <span style={{ fontSize: 7 }}>●</span>
              {publicEnabled ? 'Habilitada' : 'Deshabilitada'}
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
            <div className="field" style={{ gridColumn: '1 / -1' }}>
              <label className="field-label">URL del negocio (slug) *</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 0 }}>
                <span style={{
                  height: 44, padding: '0 12px', display: 'flex', alignItems: 'center',
                  background: 'var(--bg-elevated)', borderRadius: '9px 0 0 9px',
                  fontSize: 13, color: 'var(--text-muted)',
                  border: '1px solid var(--border-default)', borderRight: 'none',
                  whiteSpace: 'nowrap',
                }}>
                  /
                </span>
                <input
                  name="slug"
                  placeholder="barberia-el-estilo"
                  value={slug}
                  onChange={e => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-'))}
                  className="field-input"
                  style={{ borderRadius: '0 9px 9px 0', flex: 1 }}
                />
              </div>
              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                Solo letras, numeros y guiones. Necesario para habilitar la pagina publica.
              </p>
            </div>

            <div className="field" style={{ gridColumn: '1 / -1' }}>
              <label className="field-label">Descripcion del negocio</label>
              <textarea
                name="description"
                rows={3}
                placeholder="Breve descripcion del negocio que aparecera en la pagina publica..."
                defaultValue={defaultValues?.description ?? ''}
                className="field-input"
                style={{ resize: 'vertical', paddingTop: 10, paddingBottom: 10 }}
              />
            </div>
          </div>

          {publicEnabled && slug.trim() ? (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px',
              borderRadius: 10, background: 'var(--ok-bg)',
            }}>
              <ExternalLink style={{ width: 13, height: 13, color: 'var(--ok)', flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <p style={{ fontSize: 12, color: 'var(--ok)', fontWeight: 600 }}>Pagina publica activa</p>
                <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>/{slug}</p>
              </div>
              <a
                href={`/${slug}`}
                target="_blank"
                rel="noreferrer"
                style={{ fontSize: 11, color: 'var(--ok)', textDecoration: 'none', fontWeight: 600 }}
              >
                Ver →
              </a>
            </div>
          ) : !slug.trim() ? (
            <p style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic' }}>
              Ingresa un slug para habilitar la pagina publica.
            </p>
          ) : null}
        </div>
      )}

      {/* ── Identidad visual y redes ──────────────────────── */}
      {mode === 'edit' && (
        <div className="surface" style={{ padding: '24px 26px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
            <ImageIcon style={{ width: 15, height: 15, color: 'var(--text-muted)' }} />
            <p style={{
              fontSize: 10, fontWeight: 700, letterSpacing: '.14em',
              textTransform: 'uppercase', color: 'var(--text-muted)',
            }}>
              Identidad visual y redes
            </p>
          </div>

          {/* Imágenes editoriales */}
          <div style={{ marginBottom: 18 }}>
            <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 10 }}>
              Imágenes de la landing
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 16 }}>
              {/* Barbería usa una sola imagen editorial */}
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label htmlFor="hero_image_url" className="field-label">
                  Imagen principal del hero — Barbería
                </label>
                <input
                  id="hero_image_url" name="hero_image_url" type="url"
                  placeholder="https://… (foto editorial)"
                  defaultValue={defaultValues?.hero_image_url ?? ''}
                  className="field-input"
                />
                <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                  Aplica solo a barberías. Vacío → imagen genérica.
                </p>
              </div>

              {/* Salón usa tres imágenes (hero 1, hero 2 rotadas + experience) */}
              <div className="field">
                <label htmlFor="salon_hero_1" className="field-label">
                  Hero 1 — Salón
                </label>
                <input
                  id="salon_hero_1" name="salon_hero_1" type="url"
                  placeholder="https://…"
                  defaultValue={defaultValues?.salon_hero_1 ?? ''}
                  className="field-input"
                />
              </div>

              <div className="field">
                <label htmlFor="salon_hero_2" className="field-label">
                  Hero 2 — Salón
                </label>
                <input
                  id="salon_hero_2" name="salon_hero_2" type="url"
                  placeholder="https://…"
                  defaultValue={defaultValues?.salon_hero_2 ?? ''}
                  className="field-input"
                />
              </div>

              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label htmlFor="salon_experience" className="field-label">
                  Imagen experiencia — Salón
                </label>
                <input
                  id="salon_experience" name="salon_experience" type="url"
                  placeholder="https://…"
                  defaultValue={defaultValues?.salon_experience ?? ''}
                  className="field-input"
                />
                <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                  Las 3 imágenes aplican solo a salón de belleza. Vacías → imágenes genéricas.
                </p>
              </div>
            </div>
          </div>

          {/* Redes sociales */}
          <div>
            <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 10 }}>
              Redes sociales
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 16 }}>
              <div className="field">
                <label htmlFor="instagram_url" className="field-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <InstagramIcon style={{ width: 13, height: 13 }} />
                  Instagram
                </label>
                <input
                  id="instagram_url" name="instagram_url" type="url"
                  placeholder="https://instagram.com/usuario"
                  defaultValue={defaultValues?.instagram_url ?? ''}
                  className="field-input"
                />
              </div>

              <div className="field">
                <label htmlFor="tiktok_url" className="field-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <TikTokIcon style={{ width: 13, height: 13 }} />
                  TikTok
                </label>
                <input
                  id="tiktok_url" name="tiktok_url" type="url"
                  placeholder="https://tiktok.com/@usuario"
                  defaultValue={defaultValues?.tiktok_url ?? ''}
                  className="field-input"
                />
              </div>

              <div className="field">
                <label htmlFor="facebook_url" className="field-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <FacebookIcon style={{ width: 13, height: 13 }} />
                  Facebook
                </label>
                <input
                  id="facebook_url" name="facebook_url" type="url"
                  placeholder="https://facebook.com/pagina"
                  defaultValue={defaultValues?.facebook_url ?? ''}
                  className="field-input"
                />
              </div>

              <div className="field">
                <label htmlFor="whatsapp_number" className="field-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <MessageCircle style={{ width: 13, height: 13 }} />
                  WhatsApp
                </label>
                <input
                  id="whatsapp_number" name="whatsapp_number" type="tel"
                  placeholder="+52 55 1234 5678"
                  defaultValue={defaultValues?.whatsapp_number ?? ''}
                  className="field-input"
                />
              </div>
            </div>

            <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 14 }}>
              Las redes que dejes vacías no aparecerán en la página pública.
            </p>
          </div>
        </div>
      )}

      {/* ── Modulos habilitados ───────────────────────────── */}
      <div className="surface" style={{ padding: '24px 26px' }}>
        <p style={{
          fontSize: 10, fontWeight: 700, letterSpacing: '.14em',
          textTransform: 'uppercase', color: 'var(--text-muted)',
          marginBottom: 20,
        }}>
          Modulos habilitados — {selectedModules.length} / {ALL_MODULES.length}
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
          {ALL_MODULES.map(({ key, label, desc, icon: Icon }) => {
            const active = selectedModules.includes(key)
            return (
              <button
                key={key} type="button" onClick={() => toggleModule(key)}
                style={{
                  textAlign: 'left', padding: '16px',
                  borderRadius: 12, border: 'none', cursor: 'pointer',
                  fontFamily: 'inherit',
                  background: 'var(--bg-surface)',
                  boxShadow: active
                    ? `0 0 0 1.5px var(--gold), var(--shadow-md)`
                    : 'var(--shadow-sm)',
                  transition: 'box-shadow .15s',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: 8,
                    background: active ? 'var(--gold-surface-2)' : 'var(--bg-elevated)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <Icon style={{ width: 15, height: 15, color: active ? 'var(--gold)' : 'var(--text-muted)' }} />
                  </div>
                  {active && (
                    <div style={{
                      width: 20, height: 20, borderRadius: '50%',
                      background: 'var(--gold)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <Check style={{ width: 11, height: 11, color: 'var(--gold-fg)' }} />
                    </div>
                  )}
                </div>
                <p style={{ fontSize: 13, fontWeight: 600, color: active ? 'var(--text-primary)' : 'var(--text-secondary)', marginBottom: 3 }}>
                  {label}
                </p>
                <p style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.4 }}>{desc}</p>
              </button>
            )
          })}
        </div>
      </div>

      {/* ── Acciones ─────────────────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <Link
          href="/superadmin/tenants"
          className="btn btn-outline"
          style={{ opacity: isPending ? .5 : 1, pointerEvents: isPending ? 'none' : 'auto' }}
        >
          Cancelar
        </Link>
        <button
          type="submit"
          disabled={isPending}
          className="btn btn-accent"
        >
          {isPending
            ? (mode === 'create' ? 'Creando...' : 'Guardando...')
            : (mode === 'create' ? 'Crear negocio' : 'Guardar cambios')
          }
        </button>
      </div>
    </form>
  )
}
