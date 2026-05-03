'use client'

import { useState } from 'react'
import { format, startOfMonth, startOfWeek, addDays, isSameMonth, isToday, addMonths, subMonths } from 'date-fns'
import { es } from 'date-fns/locale'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useRouter } from 'next/navigation'

interface Props {
  apptsByDate: Record<string, { status: string }[]>
  monthLabel?: string
  statusColors?: Record<string, string>
}

const DOT_COLOR: Record<string, string> = {
  pendiente:  'bg-amber-400',
  confirmada: 'bg-violet-400',
  completada: 'bg-emerald-400',
  cancelada:  'bg-zinc-600',
}

export function MiniCalendar({ apptsByDate }: Props) {
  const router   = useRouter()
  const [current, setCurrent] = useState(startOfMonth(new Date()))
  const calStart = startOfWeek(current, { weekStartsOn: 1 })
  const calDays  = Array.from({ length: 42 }, (_, i) => addDays(calStart, i))

  return (
    <div className="ui-card p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <p className="text-sm font-semibold text-white capitalize">
          {format(current, 'MMMM yyyy', { locale: es })}
        </p>
        <div className="flex gap-1">
          <button onClick={() => setCurrent(subMonths(current, 1))} className="btn-icon w-6 h-6 rounded-md">
            <ChevronLeft className="w-3 h-3" />
          </button>
          <button onClick={() => setCurrent(addMonths(current, 1))} className="btn-icon w-6 h-6 rounded-md">
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Days of week */}
      <div className="grid grid-cols-7 mb-1">
        {['Lu','Ma','Mi','Ju','Vi','Sá','Do'].map(d => (
          <div key={d} className="text-center text-[10px] text-[#52525b] font-medium py-1">{d}</div>
        ))}
      </div>

      {/* Days grid */}
      <div className="grid grid-cols-7 gap-0.5">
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
              className={`
                relative flex flex-col items-center justify-center rounded-lg
                aspect-square text-[12px] font-medium transition-colors
                ${!inMonth ? 'opacity-20 cursor-default' : 'cursor-pointer'}
                ${today
                  ? 'bg-violet-600 text-white'
                  : has && inMonth
                    ? 'bg-[#27272a] text-white hover:bg-[#3f3f46]'
                    : inMonth
                      ? 'text-[#71717a] hover:bg-[#27272a] hover:text-white'
                      : ''
                }
              `}
            >
              <span>{format(day, 'd')}</span>
              {has && !today && (
                <span className={`absolute bottom-0.5 w-1 h-1 rounded-full ${DOT_COLOR[topStatus] ?? 'bg-violet-400'}`} />
              )}
            </button>
          )
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-3 mt-3 pt-3 border-t border-[#27272a]">
        {[
          { cls: 'bg-amber-400',  label: 'Pendiente' },
          { cls: 'bg-violet-400', label: 'Confirmada' },
          { cls: 'bg-emerald-400',label: 'Completada' },
        ].map(({ cls, label }) => (
          <div key={label} className="flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${cls}`} />
            <span className="text-[10px] text-[#52525b]">{label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
