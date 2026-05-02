'use client'

import { useState } from 'react'
import { format, startOfMonth, startOfWeek, addDays, isSameMonth, isToday, addMonths, subMonths } from 'date-fns'
import { es } from 'date-fns/locale'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useRouter } from 'next/navigation'

interface Props {
  monthLabel:   string
  apptsByDate:  Record<string, { status: string }[]>
  statusColors: Record<string, string>
}

const DAYS_SHORT = ['lu', 'ma', 'mi', 'ju', 'vi', 'sá', 'do']

export function MiniCalendar({ apptsByDate, statusColors }: Props) {
  const router   = useRouter()
  const [current, setCurrent] = useState(startOfMonth(new Date()))

  const calStart = startOfWeek(current, { weekStartsOn: 1 })
  const calDays  = Array.from({ length: 42 }, (_, i) => addDays(calStart, i))

  return (
    <div className="ds-card" style={{ padding: 16 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <p style={{ fontFamily: 'var(--font-fraunces)', fontSize: 14, fontWeight: 600, textTransform: 'capitalize' }}>
          {format(current, 'MMMM yyyy', { locale: es })}
        </p>
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            onClick={() => setCurrent(subMonths(current, 1))}
            style={{ width: 26, height: 26, borderRadius: 6, display: 'grid', placeItems: 'center', border: 'none', background: 'transparent', color: 'var(--fg-muted)', cursor: 'pointer' }}
          >
            <ChevronLeft size={12} />
          </button>
          <button
            onClick={() => setCurrent(addMonths(current, 1))}
            style={{ width: 26, height: 26, borderRadius: 6, display: 'grid', placeItems: 'center', border: 'none', background: 'transparent', color: 'var(--fg-muted)', cursor: 'pointer' }}
          >
            <ChevronRight size={12} />
          </button>
        </div>
      </div>

      {/* Day headers */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 2, marginBottom: 4 }}>
        {DAYS_SHORT.map(d => (
          <div key={d} style={{ textAlign: 'center', fontSize: 10, color: 'var(--fg-muted)', padding: '4px 0', textTransform: 'uppercase', letterSpacing: '.06em' }}>
            {d}
          </div>
        ))}
      </div>

      {/* Day grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 2 }}>
        {calDays.map((day) => {
          const key      = day.toISOString().slice(0, 10)
          const inMonth  = isSameMonth(day, current)
          const isToday_ = isToday(day)
          const dayAppts = apptsByDate[key] ?? []
          const has      = dayAppts.length > 0

          return (
            <button
              key={key}
              onClick={() => inMonth && router.push('/dashboard/agenda')}
              disabled={!inMonth}
              style={{
                aspectRatio: '1',
                borderRadius: 6,
                border: 'none',
                fontSize: 12,
                fontFamily: 'var(--font-jetbrains)',
                cursor: inMonth ? 'pointer' : 'default',
                opacity: inMonth ? 1 : 0.2,
                background: isToday_
                  ? 'var(--ds-accent)'
                  : has
                    ? 'var(--ds-accent-bg)'
                    : 'transparent',
                color: isToday_
                  ? 'var(--ds-accent-fg)'
                  : has
                    ? 'var(--fg)'
                    : 'var(--fg-2)',
                fontWeight: isToday_ ? 600 : 400,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 2,
                padding: '4px 0',
                transition: 'background .12s',
              }}
            >
              <span>{format(day, 'd')}</span>
              {has && !isToday_ && (
                <span style={{
                  width: 4, height: 4, borderRadius: 999,
                  background: statusColors[dayAppts[0].status] ?? 'var(--ds-accent)',
                  flexShrink: 0,
                }} />
              )}
            </button>
          )
        })}
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', gap: 12, marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--line-soft)' }}>
        {[
          { color: 'var(--warn)',       label: 'Pendiente' },
          { color: 'var(--ds-accent)',  label: 'Confirmada' },
          { color: 'var(--ok)',         label: 'Completada' },
        ].map(({ color, label }) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 6, height: 6, borderRadius: 999, background: color }} />
            <span className="t-meta" style={{ fontSize: 10 }}>{label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
