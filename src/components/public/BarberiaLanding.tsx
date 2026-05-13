import Link from 'next/link'
import { MapPin, Phone } from 'lucide-react'
import type { CSSProperties } from 'react'
import { InstagramIcon, FacebookIcon, TikTokIcon, WhatsAppIcon } from './social-icons'

interface Service {
  id: string
  name: string
  description: string | null
  duration_minutes: number
  price: number
}

interface StaffMember {
  id: string
  full_name: string
  speciality: string | null
}

interface ScheduleSlot {
  day_of_week: number
  start_time: string
  end_time: string
}

interface Props {
  tenant: {
    id: string
    name: string
    brand_color: string
    business_type: string
    description: string | null
    slug: string | null
    address: string | null
    phone: string | null
    hero_image_url: string | null
    instagram_url: string | null
    tiktok_url: string | null
    facebook_url: string | null
    whatsapp_number: string | null
  }
  services: Service[]
  staff: StaffMember[]
  schedulesByStaff: Record<string, ScheduleSlot[]>
}

const DEFAULT_HERO =
  'https://images.unsplash.com/photo-1517832606299-7ae9b720a186?q=80&w=1200&auto=format&fit=crop'

function formatPrice(n: number) {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency', currency: 'MXN', maximumFractionDigits: 0,
  }).format(n)
}

function cleanWhatsapp(raw: string) {
  return raw.replace(/\D/g, '')
}

export function BarberiaLanding({ tenant, services }: Props) {
  const accent = tenant.brand_color || '#C6A15B'
  const slug = tenant.slug ?? ''
  const heroImage = tenant.hero_image_url || DEFAULT_HERO
  const reservarHref = `/${slug}/reservar`

  const featuredServices = services.slice(0, 3)
  const hasMoreServices = services.length > 3

  const socials = [
    tenant.instagram_url && {
      key: 'instagram', label: 'Instagram', href: tenant.instagram_url, Icon: InstagramIcon,
    },
    tenant.tiktok_url && {
      key: 'tiktok', label: 'TikTok', href: tenant.tiktok_url, Icon: TikTokIcon,
    },
    tenant.facebook_url && {
      key: 'facebook', label: 'Facebook', href: tenant.facebook_url, Icon: FacebookIcon,
    },
    tenant.whatsapp_number && {
      key: 'whatsapp', label: 'WhatsApp',
      href: `https://wa.me/${cleanWhatsapp(tenant.whatsapp_number)}`,
      Icon: WhatsAppIcon,
    },
  ].filter(Boolean) as { key: string; label: string; href: string; Icon: typeof InstagramIcon }[]

  const rootStyle = { '--accent': accent } as CSSProperties

  return (
    <div
      style={rootStyle}
      className="min-h-screen bg-black text-white overflow-x-hidden"
    >
      {/* ── Hero ────────────────────────────────────────────── */}
      <section className="relative min-h-screen flex items-center justify-center px-6 py-16">
        <div className="absolute inset-0 bg-gradient-to-b from-black via-zinc-900 to-black opacity-95" />
        <div
          className="absolute top-0 left-0 w-72 h-72 blur-3xl rounded-full"
          style={{ background: `${accent}1A` }}
        />
        <div
          className="absolute bottom-0 right-0 w-80 h-80 blur-3xl rounded-full"
          style={{ background: `${accent}1A` }}
        />

        <div className="relative z-10 max-w-7xl w-full grid lg:grid-cols-2 gap-14 items-center">
          <div className="space-y-8">
            <div
              className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm tracking-widest uppercase"
              style={{
                border: `1px solid ${accent}66`,
                color: accent,
              }}
            >
              Barbería Premium
            </div>

            <div className="space-y-5">
              <h1 className="text-5xl md:text-7xl font-black leading-tight tracking-tight">
                Estilo que
                <span className="block" style={{ color: accent }}>
                  impone presencia
                </span>
              </h1>

              <p className="text-zinc-300 text-lg md:text-xl max-w-xl leading-relaxed">
                {tenant.description?.trim()
                  ? tenant.description
                  : 'Cortes precisos, experiencia exclusiva y atención diseñada para hombres que cuidan cada detalle.'}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              <Link
                href={reservarHref}
                className="font-bold px-8 py-4 rounded-2xl text-lg transition-all duration-300 text-center"
                style={{
                  background: accent,
                  color: '#0A0A0A',
                  boxShadow: `0 12px 40px ${accent}33`,
                }}
              >
                Reservar Ahora
              </Link>
            </div>

            {(tenant.address || tenant.phone) && (
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-4 text-zinc-400 text-sm">
                {tenant.address && (
                  <span className="inline-flex items-center gap-2">
                    <MapPin className="w-4 h-4" style={{ color: accent }} />
                    {tenant.address}
                  </span>
                )}
                {tenant.phone && (
                  <span className="inline-flex items-center gap-2">
                    <Phone className="w-4 h-4" style={{ color: accent }} />
                    {tenant.phone}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="relative flex justify-center">
            <div
              className="absolute inset-0 blur-3xl rounded-full"
              style={{ background: `${accent}1A` }}
            />

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={heroImage}
              alt={tenant.name}
              className="relative z-10 rounded-[32px] object-cover h-[560px] md:h-[720px] w-full max-w-[520px] shadow-2xl"
              style={{ border: `1px solid ${accent}33` }}
            />

            <div className="absolute -bottom-6 -left-6 bg-zinc-900/90 backdrop-blur-xl border border-zinc-700 rounded-3xl p-5 shadow-2xl z-20 max-w-[260px]">
              <p
                className="uppercase text-xs tracking-[0.3em] mb-2"
                style={{ color: accent }}
              >
                Elegancia
              </p>
              <h3 className="text-2xl font-bold">Cada detalle importa</h3>
            </div>
          </div>
        </div>
      </section>

      {/* ── Servicios ───────────────────────────────────────── */}
      {featuredServices.length > 0 && (
        <section className="px-6 py-24 border-t border-zinc-900">
          <div className="max-w-7xl mx-auto">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-8 mb-16">
              <div>
                <p
                  className="uppercase tracking-[0.3em] text-sm mb-4"
                  style={{ color: accent }}
                >
                  Servicios
                </p>
                <h2 className="text-4xl md:text-5xl font-black leading-tight">
                  Imagen impecable.
                  <span className="block text-zinc-400">Siempre.</span>
                </h2>
              </div>

              <p className="text-zinc-400 max-w-lg text-lg">
                Un espacio creado para quienes buscan presencia, estilo y comodidad
                en un solo lugar.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {featuredServices.map((svc) => (
                <Link
                  key={svc.id}
                  href={`${reservarHref}?service=${svc.id}`}
                  className="group bg-zinc-900/70 border border-zinc-800 rounded-[28px] p-8 transition-all duration-300 hover:-translate-y-1 flex flex-col"
                  style={
                    {
                      '--hover-border': `${accent}66`,
                    } as CSSProperties
                  }
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = `${accent}66`
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = ''
                  }}
                >
                  <div
                    className="w-14 h-14 rounded-2xl flex items-center justify-center mb-6"
                    style={{
                      background: `${accent}1A`,
                      border: `1px solid ${accent}33`,
                    }}
                  >
                    <div
                      className="w-6 h-6 rounded-full"
                      style={{ background: accent }}
                    />
                  </div>

                  <h3
                    className="text-2xl font-bold mb-4 transition-colors group-hover:text-[var(--accent)]"
                  >
                    {svc.name}
                  </h3>

                  {svc.description && (
                    <p className="text-zinc-400 leading-relaxed mb-6">
                      {svc.description}
                    </p>
                  )}

                  <div className="mt-auto flex items-center justify-between pt-4 border-t border-zinc-800">
                    <span className="text-zinc-500 text-sm">
                      {svc.duration_minutes} min
                    </span>
                    <span
                      className="text-lg font-bold"
                      style={{ color: accent }}
                    >
                      {formatPrice(svc.price)}
                    </span>
                  </div>
                </Link>
              ))}
            </div>

            {hasMoreServices && (
              <div className="mt-10 text-center">
                <Link
                  href={reservarHref}
                  className="inline-flex items-center gap-2 text-sm tracking-[0.2em] uppercase font-semibold"
                  style={{ color: accent }}
                >
                  Ver todos los servicios →
                </Link>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── Redes sociales ──────────────────────────────────── */}
      {socials.length > 0 && (
        <section className="px-6 py-24 border-t border-zinc-900">
          <div className="max-w-7xl mx-auto text-center space-y-10">
            <div className="space-y-5">
              <p
                className="uppercase tracking-[0.3em] text-sm"
                style={{ color: accent }}
              >
                Síguenos
              </p>

              <h2 className="text-4xl md:text-5xl font-black">
                El estilo también vive
                <span className="block text-zinc-400">en nuestras redes</span>
              </h2>
            </div>

            <div className="flex flex-wrap justify-center gap-5">
              {socials.map(({ key, label, href, Icon }) => (
                <a
                  key={key}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-8 py-4 rounded-2xl border border-zinc-800 bg-zinc-900 transition-all duration-300 text-lg inline-flex items-center gap-3"
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = accent
                    e.currentTarget.style.color = accent
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = ''
                    e.currentTarget.style.color = ''
                  }}
                >
                  <Icon className="w-5 h-5" />
                  {label}
                </a>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── Footer ──────────────────────────────────────────── */}
      <footer className="px-6 py-10 border-t border-zinc-900 text-center text-zinc-500 text-sm">
        <p>
          {tenant.name} © {new Date().getFullYear()} · Elegancia, precisión y presencia.
        </p>
      </footer>
    </div>
  )
}
