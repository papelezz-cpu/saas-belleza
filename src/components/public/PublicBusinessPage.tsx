'use client'

import Link from 'next/link'
import { Clock, Scissors, User2, MapPin, ArrowRight, Star } from 'lucide-react'

const DAY_NAMES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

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
  }
  services: Service[]
  staff: StaffMember[]
  schedulesByStaff: Record<string, ScheduleSlot[]>
}

function formatTime(t: string) {
  const [h, m] = t.split(':').map(Number)
  const ampm = h >= 12 ? 'pm' : 'am'
  const h12  = h % 12 || 12
  return m === 0 ? `${h12}${ampm}` : `${h12}:${m.toString().padStart(2, '0')}${ampm}`
}

// Compute general opening hours across all staff
function buildGeneralHours(schedulesByStaff: Record<string, ScheduleSlot[]>) {
  const all = Object.values(schedulesByStaff).flat()
  const byDay: Record<number, { start: string; end: string }[]> = {}
  all.forEach(s => {
    if (!byDay[s.day_of_week]) byDay[s.day_of_week] = []
    byDay[s.day_of_week].push({ start: s.start_time, end: s.end_time })
  })
  return byDay
}

export function PublicBusinessPage({ tenant, services, staff, schedulesByStaff }: Props) {
  const ac = tenant.brand_color || '#C6A15B'
  const generalHours = buildGeneralHours(schedulesByStaff)
  const workingDays = Object.keys(generalHours).map(Number).sort()

  const S = {
    bg:   '#FAFAFA',
    card: '#FFFFFF',
    text: '#111827',
    sub:  '#6B7280',
    muted:'#9CA3AF',
    border: '#F3F4F6',
  }

  return (
    <div style={{ minHeight: '100vh', background: S.bg, fontFamily: 'var(--font-sans, Inter, sans-serif)' }}>

      {/* ── Hero ── */}
      <div style={{
        background: `linear-gradient(135deg, #0D0D0D 0%, #1a1a1a 100%)`,
        padding: '60px 24px 48px',
        position: 'relative',
        overflow: 'hidden',
      }}>
        {/* Accent glow */}
        <div style={{
          position: 'absolute', top: -60, right: -60,
          width: 240, height: 240, borderRadius: '50%',
          background: `radial-gradient(circle, ${ac}30 0%, transparent 70%)`,
          pointerEvents: 'none',
        }} />

        <div style={{ maxWidth: 680, margin: '0 auto', position: 'relative' }}>
          {/* Business type badge */}
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '4px 12px', borderRadius: 999,
            background: `${ac}18`, border: `1px solid ${ac}30`,
            marginBottom: 20,
          }}>
            <Scissors style={{ width: 11, height: 11, color: ac }} />
            <span style={{ fontSize: 11, fontWeight: 600, color: ac, letterSpacing: '.08em', textTransform: 'uppercase' }}>
              {tenant.business_type}
            </span>
          </div>

          <h1 style={{
            fontSize: 'clamp(28px, 6vw, 48px)',
            fontWeight: 700,
            color: '#FFFFFF',
            lineHeight: 1.15,
            marginBottom: 16,
            fontFamily: 'var(--font-display, serif)',
          }}>
            {tenant.name}
          </h1>

          {tenant.description && (
            <p style={{
              fontSize: 16, color: '#FFFFFFB0', lineHeight: 1.65,
              maxWidth: 520, marginBottom: 32,
            }}>
              {tenant.description}
            </p>
          )}

          {tenant.slug && (
            <Link
              href={`/${tenant.slug}/reservar`}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 10,
                padding: '14px 28px', borderRadius: 12,
                background: ac, color: '#0D0D0D',
                fontSize: 15, fontWeight: 700,
                textDecoration: 'none',
                boxShadow: `0 4px 24px ${ac}40`,
                transition: 'opacity .15s',
              }}
            >
              Reservar cita
              <ArrowRight style={{ width: 16, height: 16 }} />
            </Link>
          )}
        </div>
      </div>

      {/* ── Content ── */}
      <div style={{ maxWidth: 680, margin: '0 auto', padding: '40px 24px 80px' }}>

        {/* ── Services ── */}
        {services.length > 0 && (
          <section style={{ marginBottom: 48 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 24 }}>
              <div style={{
                width: 32, height: 32, borderRadius: 9,
                background: `${ac}15`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <Scissors style={{ width: 14, height: 14, color: ac }} />
              </div>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: S.text }}>Servicios</h2>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {services.map(svc => (
                <div key={svc.id} style={{
                  background: S.card,
                  borderRadius: 14,
                  padding: '18px 20px',
                  boxShadow: '0 1px 4px rgba(0,0,0,.06)',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16,
                }}>
                  <div style={{ flex: 1 }}>
                    <p style={{ fontSize: 15, fontWeight: 600, color: S.text, marginBottom: 4 }}>{svc.name}</p>
                    {svc.description && (
                      <p style={{ fontSize: 13, color: S.sub, lineHeight: 1.5 }}>{svc.description}</p>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8 }}>
                      <Clock style={{ width: 11, height: 11, color: S.muted }} />
                      <span style={{ fontSize: 12, color: S.muted }}>{svc.duration_minutes} min</span>
                    </div>
                  </div>
                  <div style={{
                    fontSize: 18, fontWeight: 700, color: ac,
                    flexShrink: 0,
                    fontFamily: 'var(--font-mono, monospace)',
                  }}>
                    ${Number(svc.price).toLocaleString('es-MX')}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ── Staff ── */}
        {staff.length > 0 && (
          <section style={{ marginBottom: 48 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 24 }}>
              <div style={{
                width: 32, height: 32, borderRadius: 9,
                background: `${ac}15`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <User2 style={{ width: 14, height: 14, color: ac }} />
              </div>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: S.text }}>Equipo</h2>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 10 }}>
              {staff.map(member => {
                const schedules = schedulesByStaff[member.id] ?? []
                const workDays  = schedules.map(s => DAY_NAMES[s.day_of_week]).join(' · ')
                return (
                  <div key={member.id} style={{
                    background: S.card,
                    borderRadius: 14, padding: '20px 16px',
                    boxShadow: '0 1px 4px rgba(0,0,0,.06)',
                    textAlign: 'center',
                  }}>
                    <div style={{
                      width: 48, height: 48, borderRadius: '50%',
                      background: `${ac}18`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      margin: '0 auto 12px',
                    }}>
                      <span style={{ fontSize: 20, fontWeight: 700, color: ac }}>
                        {member.full_name[0].toUpperCase()}
                      </span>
                    </div>
                    <p style={{ fontSize: 14, fontWeight: 600, color: S.text, marginBottom: 4 }}>
                      {member.full_name}
                    </p>
                    {member.speciality && (
                      <p style={{ fontSize: 12, color: S.sub, marginBottom: 6 }}>{member.speciality}</p>
                    )}
                    {workDays && (
                      <p style={{ fontSize: 11, color: S.muted }}>{workDays}</p>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {/* ── Hours ── */}
        {workingDays.length > 0 && (
          <section style={{ marginBottom: 48 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 24 }}>
              <div style={{
                width: 32, height: 32, borderRadius: 9,
                background: `${ac}15`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <Clock style={{ width: 14, height: 14, color: ac }} />
              </div>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: S.text }}>Horario</h2>
            </div>

            <div style={{
              background: S.card,
              borderRadius: 14,
              padding: '4px 0',
              boxShadow: '0 1px 4px rgba(0,0,0,.06)',
            }}>
              {[0,1,2,3,4,5,6].map((dow, idx) => {
                const slots = generalHours[dow]
                const isOpen = !!slots?.length
                const earliest = isOpen ? slots.reduce((a, b) => a.start < b.start ? a : b) : null
                const latest   = isOpen ? slots.reduce((a, b) => a.end > b.end ? a : b) : null
                return (
                  <div key={dow} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '13px 20px',
                    borderBottom: idx < 6 ? `1px solid ${S.border}` : 'none',
                  }}>
                    <span style={{ fontSize: 14, fontWeight: 500, color: isOpen ? S.text : S.muted }}>
                      {DAY_NAMES[dow]}
                    </span>
                    {isOpen && earliest && latest ? (
                      <span style={{
                        fontSize: 13, color: S.sub,
                        fontFamily: 'var(--font-mono, monospace)',
                      }}>
                        {formatTime(earliest.start)} – {formatTime(latest.end)}
                      </span>
                    ) : (
                      <span style={{ fontSize: 13, color: S.muted, fontStyle: 'italic' }}>Cerrado</span>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {/* ── CTA bottom ── */}
        {tenant.slug && (
          <div style={{
            background: '#0D0D0D',
            borderRadius: 18, padding: '32px 28px',
            textAlign: 'center',
            position: 'relative', overflow: 'hidden',
          }}>
            <div style={{
              position: 'absolute', top: -40, left: '50%', transform: 'translateX(-50%)',
              width: 200, height: 200, borderRadius: '50%',
              background: `radial-gradient(circle, ${ac}20 0%, transparent 70%)`,
              pointerEvents: 'none',
            }} />
            <Star style={{ width: 24, height: 24, color: ac, margin: '0 auto 16px' }} />
            <h3 style={{ fontSize: 22, fontWeight: 700, color: '#FFFFFF', marginBottom: 8 }}>
              Reserva tu cita ahora
            </h3>
            <p style={{ fontSize: 14, color: '#FFFFFF80', marginBottom: 24, lineHeight: 1.6 }}>
              Elige el servicio, el profesional y el horario que más te convenga.
            </p>
            <Link
              href={`/${tenant.slug}/reservar`}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 10,
                padding: '14px 32px', borderRadius: 12,
                background: ac, color: '#0D0D0D',
                fontSize: 15, fontWeight: 700,
                textDecoration: 'none',
                boxShadow: `0 4px 24px ${ac}40`,
              }}
            >
              Reservar cita
              <ArrowRight style={{ width: 16, height: 16 }} />
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
