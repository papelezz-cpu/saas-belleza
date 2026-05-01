'use client'

import { useState } from 'react'
import { format, startOfMonth, endOfMonth, startOfWeek, addDays, isSameMonth, isToday, addMonths, subMonths } from 'date-fns'
import { es } from 'date-fns/locale'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useRouter } from 'next/navigation'

interface Props {
  monthLabel:    string
  apptsByDate:   Record<string, { status: string }[]>
  statusColors:  Record<string, string>
}

export function MiniCalendar({ monthLabel, apptsByDate, statusColors }: Props) {
  const router = useRouter()
  const [current, setCurrent] = useState(startOfMonth(new Date()))

  const calStart = startOfWeek(current, { weekStartsOn: 1 })
  const calDays  = Array.from({ length: 42 }, (_, i) => addDays(calStart, i))

  function handleDayClick(day: Date) {
    // Navega a la agenda con el día seleccionado
    router.push('/dashboard/agenda')
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 overflow-hidden">
      {/* Cabecera */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/8">
        <button onClick={() => setCurrent(subMonths(current, 1))}
          className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors">
          <ChevronLeft className="w-4 h-4" />
        </button>
        <h2 className="text-sm font-semibold capitalize">
          {format(current, 'MMMM yyyy', { locale: es })}
        </h2>
        <button onClick={() => setCurrent(addMonths(current, 1))}
          className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/10 transition-colors">
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Encabezados de días */}
      <div className="grid grid-cols-7 border-b border-white/8">
        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => (
          <div key={d} className="text-center text-xs text-muted-foreground py-2.5 font-semibold">{d}</div>
        ))}
      </div>

      {/* Cuadrícula de días */}
      <div className="grid grid-cols-7 p-3 gap-1">
        {calDays.map((day) => {
          const key        = day.toISOString().slice(0, 10)
          const inMonth    = isSameMonth(day, current)
          const today      = isToday(day)
          const dayAppts   = apptsByDate[key] ?? []
          const hasAppts   = dayAppts.length > 0

          // Colores únicos de los estados del día (máx 3 puntos)
          const dots = [...new Set(dayAppts.map((a) => a.status))].slice(0, 3)

          return (
            <button
              key={key}
              onClick={handleDayClick.bind(null, day)}
              disabled={!inMonth}
              className={`flex flex-col items-center justify-start pt-1.5 pb-2 rounded-xl h-14 transition-all duration-150 ${
                !inMonth
                  ? 'opacity-20 cursor-default'
                  : today
                    ? 'bg-violet-600 text-white shadow-lg shadow-violet-500/30 hover:bg-violet-500'
                    : hasAppts
                      ? 'hover:bg-white/10 text-foreground'
                      : 'hover:bg-white/8 text-muted-foreground'
              }`}
            >
              <span className={`text-sm font-bold leading-none ${
                today ? 'text-white' : ''
              }`}>
                {format(day, 'd')}
              </span>

              {/* Puntos de estado */}
              {hasAppts && (
                <div className="flex gap-0.5 mt-1.5">
                  {dots.map((status, i) => (
                    <span
                      key={i}
                      className={`w-1.5 h-1.5 rounded-full ${
                        today ? 'bg-white/70' : (statusColors[status] ?? 'bg-zinc-500')
                      }`}
                    />
                  ))}
                </div>
              )}

              {/* Número de citas */}
              {dayAppts.length > 0 && !today && (
                <span className="text-xs text-violet-400 font-semibold mt-0.5 leading-none">
                  {dayAppts.length}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* Leyenda */}
      <div className="flex items-center gap-4 px-5 py-3 border-t border-white/8">
        {[
          { color: 'bg-amber-400',   label: 'Pendiente' },
          { color: 'bg-violet-400',  label: 'Confirmada' },
          { color: 'bg-emerald-400', label: 'Completada' },
        ].map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${color}`} />
            <span className="text-xs text-muted-foreground">{label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
