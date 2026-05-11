'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Clock, ArrowRight, Loader2, Coffee } from 'lucide-react'
import Link from 'next/link'
import { updateAppointmentStatus } from '@/lib/actions/appointments'

export interface HeroAppt {
  id: string
  customerName: string
  serviceName: string
  servicePrice: number
  staffName: string | null
  startTime: string
  endTime: string
  status: string
}

interface Props {
  appt: HeroAppt | null
  isNext: boolean
}

export function CurrentAppointmentHero({ appt, isNext }: Props) {
  const [isPending, start] = useTransition()
  const router = useRouter()

  function handleComplete() {
    if (!appt) return
    start(async () => {
      await updateAppointmentStatus(appt.id, 'completada')
      router.refresh()
    })
  }

  if (!appt) {
    return (
      <div className="surface" style={{ padding: '22px 24px', display: 'flex', alignItems: 'center', gap: 14, marginBottom: 20 }}>
        <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'var(--ok-subtle, rgba(16,185,129,.1))', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Coffee style={{ width: 18, height: 18, color: 'var(--ok)' }} />
        </div>
        <div>
          <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>Sin citas activas por ahora</p>
          <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>El resto del día está libre.</p>
        </div>
      </div>
    )
  }

  const isCompleted = appt.status === 'completada'

  return (
    <div style={{
      background: '#0D0D0D', borderRadius: 18,
      padding: '26px 28px 22px', marginBottom: 20,
      position: 'relative', overflow: 'hidden',
    }}>
      {/* Glow ambiental con color de marca */}
      <div style={{
        position: 'absolute', top: -70, right: -70, width: 220, height: 220, borderRadius: '50%',
        background: 'radial-gradient(circle, var(--accent-glow, rgba(198,161,91,.2)) 0%, transparent 70%)',
        pointerEvents: 'none',
      }} />

      {/* Label + hora */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, position: 'relative' }}>
        <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: 6 }}>
          {isCompleted ? (
            <span style={{ color: 'var(--ok)' }}>✓ Completada</span>
          ) : isNext ? (
            <span style={{ color: 'rgba(255,255,255,.4)' }}>Próxima cita</span>
          ) : (
            <>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--accent)', boxShadow: '0 0 8px var(--accent)', display: 'inline-block' }} />
              <span style={{ color: 'var(--accent)' }}>En curso</span>
            </>
          )}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <Clock style={{ width: 11, height: 11, color: 'rgba(255,255,255,.3)' }} />
          <span style={{ fontSize: 12, color: 'rgba(255,255,255,.4)', fontFamily: 'var(--font-jetbrains, monospace)' }}>
            {appt.startTime} — {appt.endTime}
          </span>
        </div>
      </div>

      {/* Nombre del cliente */}
      <p style={{
        fontSize: 30, fontWeight: 700, color: '#FFFFFF',
        letterSpacing: '-.04em', lineHeight: 1.05, marginBottom: 5,
        fontFamily: 'var(--font-display, Georgia, serif)', position: 'relative',
      }}>
        {appt.customerName}
      </p>

      {/* Servicio + empleado + precio */}
      <p style={{ fontSize: 13, color: 'rgba(255,255,255,.42)', marginBottom: 22, position: 'relative' }}>
        {appt.serviceName}
        {appt.staffName && <span> · {appt.staffName}</span>}
        {appt.servicePrice > 0 && (
          <span style={{ color: 'var(--accent)', marginLeft: 10, fontWeight: 600 }}>
            ${appt.servicePrice.toLocaleString('es-MX')}
          </span>
        )}
      </p>

      {/* Acciones */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', position: 'relative' }}>
        {!isCompleted && (
          <button onClick={handleComplete} disabled={isPending}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 7, height: 38, padding: '0 18px', borderRadius: 11, background: 'var(--accent)', border: 'none', fontSize: 13, fontWeight: 700, cursor: isPending ? 'not-allowed' : 'pointer', fontFamily: 'inherit', color: '#000', opacity: isPending ? .65 : 1, transition: 'opacity .15s', flexShrink: 0 }}>
            {isPending
              ? <Loader2 style={{ width: 13, height: 13, animation: 'spin-hero .8s linear infinite' }} />
              : <CheckCircle2 style={{ width: 13, height: 13 }} />
            }
            {isPending ? 'Guardando...' : 'Completar'}
          </button>
        )}
        <Link href="/dashboard/agenda" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 38, padding: '0 14px', borderRadius: 11, background: 'rgba(255,255,255,.07)', fontSize: 13, fontWeight: 500, color: 'rgba(255,255,255,.55)', textDecoration: 'none' }}>
          Ver agenda <ArrowRight style={{ width: 12, height: 12 }} />
        </Link>
      </div>

      <style>{`@keyframes spin-hero { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
