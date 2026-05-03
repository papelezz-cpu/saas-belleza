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

const DOT: Record<string, string> = {
  pendiente:  'bg-amber-400',
  confirmada: 'bg-violet-500',
  completada: 'bg-emerald-500',
  cancelada:  'bg-gray-300',
}

export function MiniCalendar({ apptsByDate }: Props) {
  const router   = useRouter()
  const [current, setCurrent] = useState(startOfMonth(new Date()))
  const calStart = startOfWeek(current, { weekStartsOn: 1 })
  const calDays  = Array.from({ length: 42 }, (_, i) => addDays(calStart, i))

  return (
    <div className="card p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <p className="text-sm font-semibold text-gray-800 capitalize">
          {format(current, 'MMMM yyyy', { locale: es })}
        </p>
        <div className="flex gap-1">
          <button onClick={() => setCurrent(subMonths(current, 1))}
            className="w-7 h-7 flex items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors">
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => setCurrent(addMonths(current, 1))}
            className="w-7 h-7 flex items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors">
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Day headers */}
      <div className="grid grid-cols-7 mb-1">
        {['Lu','Ma','Mi','Ju','Vi','Sa','Do'].map(d => (
          <div key={d} className="text-center text-[10px] font-bold text-gray-400 py-1">{d}</div>
        ))}
      </div>

      {/* Day grid */}
      <div className="grid grid-cols-7 gap-0.5">
        {calDays.map(day => {
          const key      = day.toISOString().slice(0, 10)
          const inMonth  = isSameMonth(day, current)
          const today    = isToday(day)
          const dayAppts = apptsByDate[key] ?? []
          const has      = dayAppts.length > 0
          const topStatus = dayAppts[0]?.status

          return (
            <button key={key}
              onClick={() => inMonth && router.push('/dashboard/agenda')}
              disabled={!inMonth}
              className={[
                'relative flex flex-col items-center justify-center rounded-lg aspect-square text-[11px] font-medium transition-colors',
                !inMonth   ? 'opacity-20 cursor-default' : 'cursor-pointer',
                today      ? 'bg-violet-600 text-white font-bold'
                : has && inMonth ? 'bg-violet-50 text-violet-700 hover:bg-violet-100'
                : inMonth  ? 'text-gray-600 hover:bg-gray-100'
                : '',
              ].join(' ')}
            >
              <span>{format(day, 'd')}</span>
              {has && !today && (
                <span className={`absolute bottom-0.5 w-1 h-1 rounded-full ${DOT[topStatus] ?? 'bg-violet-400'}`} />
              )}
            </button>
          )
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-3 mt-3 pt-3 border-t border-gray-100">
        {[
          { cls: 'bg-amber-400',  label: 'Pendiente' },
          { cls: 'bg-violet-500', label: 'Confirmada' },
          { cls: 'bg-emerald-500',label: 'Completada' },
        ].map(({ cls, label }) => (
          <div key={label} className="flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${cls}`} />
            <span className="text-[10px] text-gray-400">{label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
