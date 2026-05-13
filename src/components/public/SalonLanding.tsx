import Link from 'next/link'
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

interface TenantImage {
  kind: 'hero' | 'experience'
  position: number
  image_url: string
}

interface Props {
  tenant: {
    id: string
    name: string
    brand_color: string
    business_type: string
    description: string | null
    slug: string | null
    instagram_url: string | null
    tiktok_url: string | null
    facebook_url: string | null
    whatsapp_number: string | null
  }
  services: Service[]
  staff: StaffMember[]
  schedulesByStaff: Record<string, ScheduleSlot[]>
  images: TenantImage[]
}

const DEFAULT_HERO_1 =
  'https://images.unsplash.com/photo-1487412947147-5cebf100ffc2?q=80&w=1200&auto=format&fit=crop'
const DEFAULT_HERO_2 =
  'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?q=80&w=1200&auto=format&fit=crop'
const DEFAULT_EXPERIENCE =
  'https://images.unsplash.com/photo-1562322140-8baeececf3df?q=80&w=1400&auto=format&fit=crop'

const VALUE_PROPS = [
  'Atención personalizada',
  'Ambiente refinado',
  'Resultados elegantes',
]

const EXPERIENCE_BULLETS = [
  'Looks sofisticados y modernos',
  'Atención cálida y profesional',
  'Espacios estéticos y relajantes',
]

function cleanWhatsapp(raw: string) {
  return raw.replace(/\D/g, '')
}

function pickImage(images: TenantImage[], kind: 'hero' | 'experience', position: number, fallback: string) {
  const found = images.find(i => i.kind === kind && i.position === position)
  return found?.image_url || fallback
}

export function SalonLanding({ tenant, services, images }: Props) {
  const accent = tenant.brand_color || '#9F5F74'
  const slug = tenant.slug ?? ''
  const reservarHref = `/${slug}/reservar`

  const heroImg1 = pickImage(images, 'hero', 0, DEFAULT_HERO_1)
  const heroImg2 = pickImage(images, 'hero', 1, DEFAULT_HERO_2)
  const experienceImg = pickImage(images, 'experience', 0, DEFAULT_EXPERIENCE)

  const featuredServices = services.slice(0, 4)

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

  // Secondary accent derived from brand_color (lighter tone for dots / decorative)
  const rootStyle = {
    '--accent': accent,
    '--accent-soft': `color-mix(in srgb, ${accent} 55%, #ffffff)`,
    '--accent-bubble': `color-mix(in srgb, ${accent} 18%, #ffffff)`,
  } as CSSProperties

  return (
    <div
      style={rootStyle}
      className="min-h-screen overflow-x-hidden font-sans relative"
    >
      {/* Background ambient */}
      <div className="fixed inset-0 -z-10 overflow-hidden" style={{ background: '#FFF7F8' }}>
        <div
          className="absolute top-0 left-0 w-[35rem] h-[35rem] blur-3xl rounded-full"
          style={{ background: 'var(--accent-bubble)', opacity: 0.7 }}
        />
        <div
          className="absolute bottom-0 right-0 w-[30rem] h-[30rem] blur-3xl rounded-full"
          style={{ background: 'var(--accent-bubble)', opacity: 0.5 }}
        />
      </div>

      {/* ── Hero ────────────────────────────────────────────── */}
      <section className="px-6 pt-10 pb-20">
        <div className="max-w-7xl mx-auto">
          {/* Top Bar */}
          <div className="flex items-center justify-between mb-12">
            <div
              className="text-2xl font-black tracking-tight uppercase"
              style={{ color: 'var(--accent)' }}
            >
              {tenant.name}
            </div>

            <Link
              href={reservarHref}
              className="text-white px-6 py-3 rounded-full font-medium transition-all duration-300"
              style={{
                background: 'var(--accent)',
                boxShadow: `0 10px 30px ${accent}33`,
              }}
            >
              Reservar
            </Link>
          </div>

          {/* Main Composition */}
          <div className="grid lg:grid-cols-[1.1fr_0.9fr] gap-10 items-center">
            {/* Left Side */}
            <div className="space-y-8">
              <div
                className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-white/70 backdrop-blur-sm border border-white shadow-sm text-sm uppercase tracking-[0.25em]"
                style={{ color: 'var(--accent)' }}
              >
                Salón Premium
              </div>

              <div className="space-y-6">
                <h1 className="text-6xl md:text-8xl leading-[0.95] font-black tracking-tight text-zinc-900">
                  Tu belleza.
                  <span
                    className="block italic font-semibold"
                    style={{ color: 'var(--accent)' }}
                  >
                    Tu poder.
                  </span>
                </h1>

                <p className="text-zinc-600 text-lg md:text-xl max-w-xl leading-relaxed">
                  {tenant.description?.trim()
                    ? tenant.description
                    : 'Diseñado para mujeres auténticas que aman verse sofisticadas, seguras y radiantes.'}
                </p>
              </div>

              {/* Servicios reales como chips */}
              {featuredServices.length > 0 && (
                <div className="flex flex-wrap gap-4 pt-2">
                  {featuredServices.map((svc) => (
                    <Link
                      key={svc.id}
                      href={`${reservarHref}?service=${svc.id}`}
                      className="bg-white/70 backdrop-blur-sm border border-white px-5 py-3 rounded-2xl text-zinc-700 shadow-sm transition-all duration-200 hover:shadow-md"
                      onMouseEnter={(e) => {
                        e.currentTarget.style.borderColor = accent
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.borderColor = ''
                      }}
                    >
                      {svc.name}
                    </Link>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 md:grid-cols-3 gap-5 pt-4 max-w-2xl">
                {VALUE_PROPS.map((text, index) => (
                  <div
                    key={index}
                    className="bg-white/60 border border-white rounded-3xl p-5 backdrop-blur-sm shadow-md"
                  >
                    <div
                      className="w-3 h-3 rounded-full mb-4"
                      style={{ background: 'var(--accent-soft)' }}
                    />
                    <p className="text-sm text-zinc-600 leading-relaxed">{text}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Side Images */}
            <div className="relative h-full min-h-[560px] md:min-h-[760px] flex items-center justify-center">
              <div className="absolute top-0 right-0 md:right-8 w-[220px] md:w-[280px] h-[300px] md:h-[360px] rounded-[40px] overflow-hidden shadow-2xl rotate-6 border-4 border-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={heroImg1}
                  alt={`${tenant.name} - 1`}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="absolute bottom-0 left-0 w-[260px] md:w-[320px] h-[360px] md:h-[420px] rounded-[40px] overflow-hidden shadow-2xl -rotate-6 border-4 border-white z-10">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={heroImg2}
                  alt={`${tenant.name} - 2`}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="absolute top-[42%] left-[10%] md:left-[18%] bg-white/85 backdrop-blur-xl rounded-[32px] p-6 md:p-7 shadow-2xl border border-white z-20 max-w-[260px] md:max-w-[280px]">
                <p
                  className="uppercase tracking-[0.25em] text-xs mb-3"
                  style={{ color: 'var(--accent-soft)' }}
                >
                  Empoderamiento
                </p>

                <h3 className="text-xl md:text-2xl font-bold leading-snug text-zinc-900">
                  Tu esencia merece brillar todos los días.
                </h3>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Experience Section ──────────────────────────────── */}
      <section className="px-6 py-24">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-12 items-center">
          <div className="rounded-[40px] overflow-hidden shadow-2xl border border-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={experienceImg}
              alt={`${tenant.name} - experiencia`}
              className="w-full h-[440px] md:h-[620px] object-cover"
            />
          </div>

          <div className="space-y-8">
            <div>
              <p
                className="uppercase tracking-[0.3em] text-sm mb-4"
                style={{ color: 'var(--accent)' }}
              >
                Beauty Experience
              </p>

              <h2 className="text-5xl md:text-6xl font-black leading-tight text-zinc-900">
                Más que belleza.
                <span className="block" style={{ color: 'var(--accent)' }}>
                  Una experiencia.
                </span>
              </h2>
            </div>

            <p className="text-zinc-600 text-lg leading-relaxed max-w-xl">
              Cada espacio, detalle y tratamiento está pensado para hacerte sentir
              segura, cómoda y espectacular.
            </p>

            <div className="space-y-4">
              {EXPERIENCE_BULLETS.map((item, index) => (
                <div
                  key={index}
                  className="flex items-center gap-4 bg-white/70 border border-white rounded-2xl p-5 shadow-sm"
                >
                  <div
                    className="w-3 h-3 rounded-full flex-shrink-0"
                    style={{ background: 'var(--accent-soft)' }}
                  />
                  <p className="text-zinc-700">{item}</p>
                </div>
              ))}
            </div>

            <div className="pt-2">
              <Link
                href={reservarHref}
                className="inline-flex items-center gap-2 text-white px-7 py-4 rounded-full font-medium transition-all duration-300"
                style={{
                  background: 'var(--accent)',
                  boxShadow: `0 10px 30px ${accent}33`,
                }}
              >
                Reservar ahora →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── Social Section ──────────────────────────────────── */}
      {socials.length > 0 && (
        <section className="px-6 pb-24">
          <div className="max-w-7xl mx-auto bg-white/60 backdrop-blur-xl border border-white rounded-[40px] p-10 md:p-16 shadow-2xl text-center">
            <p
              className="uppercase tracking-[0.3em] text-sm mb-5"
              style={{ color: 'var(--accent)' }}
            >
              Redes Sociales
            </p>

            <h2 className="text-4xl md:text-6xl font-black leading-tight text-zinc-900 mb-6">
              Inspira.
              <span className="block" style={{ color: 'var(--accent)' }}>
                Conecta. Brilla.
              </span>
            </h2>

            <p className="text-zinc-600 text-lg max-w-2xl mx-auto leading-relaxed mb-10">
              Descubre tendencias, transformaciones y momentos únicos en nuestras
              plataformas.
            </p>

            <div className="flex flex-wrap justify-center gap-5">
              {socials.map(({ key, label, href, Icon }) => (
                <a
                  key={key}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-3 px-8 py-4 rounded-full bg-white border border-white shadow-md text-lg text-zinc-900 transition-all duration-300"
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = accent
                    e.currentTarget.style.color = '#FFFFFF'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = ''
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
      <footer className="px-6 py-10 text-center text-zinc-500 text-sm">
        <p>{tenant.name} © {new Date().getFullYear()} · Belleza con esencia.</p>
      </footer>
    </div>
  )
}
