'use client'

import { useState } from 'react'
import { format, startOfMonth, startOfWeek, addDays, isSameMonth, isToday, addMonths, subMonths } from 'date-fns'
import { es } from 'date-fns/locale'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useRouter } from 'next/navigation'

interface Props {
  apptsByDate:  Record<string, { status: string }[]>
  monthLabel?:  string
  statusColors?: Record<string, string>
}

const STATUS_DOT: Record<string, string> = {
  pendiente:  'var(--warn)',
  confirmada: 'var(--accent)',
  completada: 'var(--ok)',
  cancelada:  'var(--text-faint)',
}

export function MiniCalendar({ apptsByDate }: Props) {
  const router   = useRouter()
  const [current, setCurrent] = useState(startOfMonth(new Date()))
  const calStart = startOfWeek(current, { weekStartsOn: 1 })
  const calDays  = Array.from({ length: 42 }, (_, i) => addDays(calStart, i))

  return (
    <div className="surface" style={{ padding: 16 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <p style={{
          fontFamily: 'var(--font-display), Georgia, serif',
          fontSize: 14, fontWeight: 600, color: 'var(--text-primary)',
          textTransform: 'capitalize', letterSpacing: '-.01em',
        }}>
          {format(current, 'MMMM yyyy', { locale: es })}
        </p>
        <div style={{ display: 'flex', gap: 3 }}>
          <button
            onClick={() => setCurrent(subMonths(current, 1))}
            className="btn-icon"
            style={{ width: 24, height: 24, borderRadius: 6 }}
          >
            <ChevronLeft style={{ width: 12, height: 12 }} />
          </button>
          <button
            onClick={() => setCurrent(addMonths(current, 1))}
            className="btn-icon"
            style={{ width: 24, height: 24, borderRadius: 6 }}
          >
            <ChevronRight style={{ width: 12, height: 12 }} />
          </button>
        </div>
      </div>

      {/* Day headers */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', marginBottom: 4 }}>
        {['Lu','Ma','Mi','Ju','Vi','Sa','Do'].map(d => (
          <div key={d} style={{ textAlign: 'center', fontSize: 9.5, fontWeight: 700, color: 'var(--text-faint)', padding: '3px 0', letterSpacing: '.04em', textTransform: 'uppercase' }}>
            {d}
          </div>
        ))}
      </div>

      {/* Days */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 2 }}>
        {calDays.map(day => {
          const key      = day.toISOString().slice(0, 10)
          const inMonth  = isSameMonth(day, current)
          const today    = isToday(day)
          const dayAppts = apptsByDate[key] ?? []
          const has      = dayAppts.length > 0
          const topStatus = dayAppts[0]?.status

          return (
            <button
              key={key}
              onClick={() => inMonth && router.push('/dashboard/agenda')}
              disabled={!inMonth}
              style={{
                position: 'relative',
                aspectRatio: '1',
                borderRadius: 7,
                border: 'none',
                fontSize: 11.5,
                fontWeight: today ? 700 : has ? 500 : 400,
                fontFamily: 'var(--font-inter), system-ui, sans-serif',
                cursor: inMonth ? 'pointer' : 'default',
                opacity: inMonth ? 1 : 0.18,
                background: today
                  ? 'var(--accent)'
                  : has && inMonth
                    ? 'var(--accent-subtle-2)'
                    : 'transparent',
                color: today
                  ? 'var(--accent-fg)'
                  : has
                    ? 'var(--text-primary)'
                    : 'var(--text-muted)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 2,
                transition: 'background .12s, color .12s',
                padding: '3px 0',
              }}
            >
              <span>{format(day, 'd')}</span>
              {has && !today && (
                <span style={{
                  width: 4, height: 4, borderRadius: '50%',
                  background: STATUS_DOT[topStatus] ?? 'var(--accent)',
                  flexShrink: 0,
                }} />
              )}
            </button>
          )
        })}
      </div>

      {/* Legend */}
      <div style={{
        display: 'flex', flexWrap: 'wrap', gap: 10,
        marginTop: 12, paddingTop: 12,
        borderTop: '1px solid var(--border-subtle)',
      }}>
        {[
          { color: 'var(--warn)',   label: 'Pendiente' },
          { color: 'var(--accent)', label: 'Confirmada' },
          { color: 'var(--ok)',     label: 'Completada' },
        ].map(({ color, label }) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: color, flexShrink: 0 }} />
            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

