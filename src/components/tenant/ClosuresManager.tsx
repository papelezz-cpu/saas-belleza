'use client'

import { useMemo, useState, useTransition } from 'react'
import { toast } from 'sonner'
import {
  CalendarOff, Plus, X, AlertTriangle, Trash2,
  ChevronLeft, ChevronRight,
} from 'lucide-react'
import {
  addMonths, subMonths, startOfMonth, endOfMonth,
  startOfWeek, endOfWeek, eachDayOfInterval,
  format, isSameMonth, isSameDay, isToday, isBefore,
  startOfDay,
} from 'date-fns'
import { es } from 'date-fns/locale'
import {
  getAffectedAppointments,
  createClosure,
  deleteClosure,
  type AffectedAppointment,
} from '@/lib/actions/closures'
import { useRouter } from 'next/navigation'

interface Closure {
  id:         string
  date_from:  string  // "YYYY-MM-DD"
  date_to:    string
  label:      string | null
  created_at: string
}

interface Props {
  initialClosures: Closure[]
}

function toKey(d: Date): string {
  return format(d, 'yyyy-MM-dd')
}
function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('es-MX', {
    day: '2-digit', month: 'short', year: 'numeric',
  })
}
function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-MX', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}
function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
}
function formatRange(from: string, to: string): string {
  return from === to ? formatDate(from) : `${formatDate(from)} → ${formatDate(to)}`
}

const DOW = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']

export function ClosuresManager({ initialClosures }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const [rangeStart, setRangeStart] = useState<Date | null>(null)
  const [rangeEnd,   setRangeEnd]   = useState<Date | null>(null)
  const [hoverDate,  setHoverDate]  = useState<Date | null>(null)
  const [label, setLabel] = useState('')

  // Modal state
  const [modalOpen, setModalOpen] = useState(false)
  const [affected, setAffected]   = useState<AffectedAppointment[]>([])
  const [previewLoading, setPreviewLoading] = useState(false)

  // Días del mes visible (matriz de 6 semanas)
  const calendarDays = useMemo(() => {
    const from = startOfWeek(startOfMonth(month), { weekStartsOn: 0 })
    const to   = endOfWeek(endOfMonth(month), { weekStartsOn: 0 })
    return eachDayOfInterval({ start: from, end: to })
  }, [month])

  // Set de fechas cerradas (existentes) para lookup rápido
  const closedKeysByClosure = useMemo(() => {
    const map = new Map<string, Closure>()
    for (const c of initialClosures) {
      const [yf, mf, df] = c.date_from.split('-').map(Number)
      const [yt, mt, dt] = c.date_to.split('-').map(Number)
      const start = new Date(yf, mf - 1, df)
      const end   = new Date(yt, mt - 1, dt)
      const days  = eachDayOfInterval({ start, end })
      for (const d of days) map.set(toKey(d), c)
    }
    return map
  }, [initialClosures])

  const today0 = startOfDay(new Date())

  function isDisabled(d: Date): boolean {
    if (isBefore(d, today0)) return true
    if (closedKeysByClosure.has(toKey(d))) return true
    return false
  }

  function handleDayClick(d: Date) {
    if (isDisabled(d)) return

    if (!rangeStart || (rangeStart && rangeEnd)) {
      // Sin selección o ambos elegidos → reiniciar con esta fecha
      setRangeStart(d)
      setRangeEnd(null)
      return
    }

    // Hay rangeStart pero no rangeEnd → setear el otro extremo
    if (isBefore(d, rangeStart)) {
      // El segundo click es anterior; reiniciar como nuevo inicio
      setRangeStart(d)
      setRangeEnd(null)
    } else {
      setRangeEnd(d)
    }
  }

  function clearRange() {
    setRangeStart(null)
    setRangeEnd(null)
    setHoverDate(null)
  }

  const previewEnd = rangeEnd ?? (rangeStart && hoverDate && !isBefore(hoverDate, rangeStart) ? hoverDate : rangeStart)

  function isInRangePreview(d: Date): boolean {
    if (!rangeStart) return false
    const start = rangeStart
    const end = previewEnd ?? rangeStart
    return !isBefore(d, start) && !isBefore(end, d)
  }

  function isRangeEdge(d: Date): 'start' | 'end' | null {
    if (!rangeStart) return null
    if (isSameDay(d, rangeStart)) return 'start'
    if (rangeEnd && isSameDay(d, rangeEnd)) return 'end'
    return null
  }

  const dateFromStr = rangeStart ? toKey(rangeStart) : ''
  const dateToStr   = rangeEnd ? toKey(rangeEnd) : dateFromStr
  const canSubmit   = !!rangeStart

  async function handleAddClick() {
    if (!canSubmit) {
      toast.error('Selecciona al menos un día en el calendario.')
      return
    }

    setPreviewLoading(true)
    const res = await getAffectedAppointments(dateFromStr, dateToStr)
    setPreviewLoading(false)

    if (res.error) {
      toast.error(res.error)
      return
    }

    if (res.data.length === 0) {
      await submitClosure()
      return
    }

    setAffected(res.data)
    setModalOpen(true)
  }

  async function submitClosure() {
    startTransition(async () => {
      const fd = new FormData()
      fd.set('date_from', dateFromStr)
      fd.set('date_to',   dateToStr)
      fd.set('label',     label)

      const res = await createClosure(fd)
      if (res?.error) {
        toast.error(res.error)
        return
      }
      const cancelled = res?.cancelled ?? 0
      toast.success(
        cancelled > 0
          ? `Cierre registrado. ${cancelled} cita(s) cancelada(s).`
          : 'Cierre registrado.',
      )
      clearRange()
      setLabel('')
      setModalOpen(false)
      setAffected([])
      router.refresh()
    })
  }

  function handleDelete(id: string) {
    startTransition(async () => {
      const res = await deleteClosure(id)
      if (res?.error) {
        toast.error(res.error)
        return
      }
      toast.success('Cierre eliminado.')
      router.refresh()
    })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

      {/* ── Calendario + form ────────────────────────────── */}
      <div style={{
        padding: '20px 22px', borderRadius: 14,
        background: 'var(--bg-surface)', boxShadow: 'var(--shadow-sm)',
      }}>
        {/* Header con mes + nav */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          marginBottom: 14,
        }}>
          <button
            type="button"
            onClick={() => setMonth(m => subMonths(m, 1))}
            disabled={isSameMonth(month, today0)}
            aria-label="Mes anterior"
            style={navBtn(isSameMonth(month, today0))}
          >
            <ChevronLeft style={{ width: 14, height: 14 }} />
          </button>
          <p style={{
            fontSize: 14, fontWeight: 600,
            textTransform: 'capitalize',
            color: 'var(--text-primary)',
            letterSpacing: '-.01em',
          }}>
            {format(month, 'MMMM yyyy', { locale: es })}
          </p>
          <button
            type="button"
            onClick={() => setMonth(m => addMonths(m, 1))}
            aria-label="Mes siguiente"
            style={navBtn(false)}
          >
            <ChevronRight style={{ width: 14, height: 14 }} />
          </button>
        </div>

        {/* Day-of-week header */}
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)',
          gap: 4, marginBottom: 8,
        }}>
          {DOW.map(d => (
            <div key={d} style={{
              fontSize: 10, fontWeight: 600,
              textTransform: 'uppercase', letterSpacing: '.06em',
              color: 'var(--text-muted)', textAlign: 'center',
            }}>
              {d}
            </div>
          ))}
        </div>

        {/* Grid de días */}
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)',
          gap: 4,
        }}>
          {calendarDays.map((d) => {
            const inMonth   = isSameMonth(d, month)
            const past      = isBefore(d, today0)
            const todayFlag = isToday(d)
            const closedExisting = closedKeysByClosure.get(toKey(d))
            const inRange   = isInRangePreview(d)
            const edge      = isRangeEdge(d)
            const disabled  = past || !!closedExisting

            return (
              <button
                key={d.toISOString()}
                type="button"
                disabled={disabled}
                onClick={() => handleDayClick(d)}
                onMouseEnter={() => !disabled && setHoverDate(d)}
                onMouseLeave={() => setHoverDate(null)}
                title={closedExisting ? (closedExisting.label || 'Cierre programado') : undefined}
                style={dayCellStyle({
                  inMonth, past, todayFlag,
                  closedExisting: !!closedExisting,
                  inRange, edge, disabled,
                })}
              >
                {format(d, 'd')}
              </button>
            )
          })}
        </div>

        {/* Leyenda + selección actual + label + submit */}
        <div style={{ marginTop: 16 }}>
          <div style={{
            display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14,
            fontSize: 11, color: 'var(--text-muted)',
            marginBottom: 14,
          }}>
            <span style={legendItem}>
              <span style={{ width: 12, height: 12, borderRadius: 4, background: 'var(--accent)' }} />
              Selección
            </span>
            <span style={legendItem}>
              <span style={{
                width: 12, height: 12, borderRadius: 4,
                background: 'repeating-linear-gradient(135deg, var(--bg-elevated) 0 4px, var(--bg-surface) 4px 8px)',
              }} />
              Cierre existente
            </span>
            <span style={legendItem}>
              <span style={{ width: 12, height: 12, borderRadius: 4, background: 'var(--bg-elevated)', opacity: .5 }} />
              Pasado
            </span>
          </div>

          <div style={{
            padding: '12px 14px',
            background: rangeStart ? 'var(--accent-subtle)' : 'var(--bg-elevated)',
            borderRadius: 10, marginBottom: 14,
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
            minHeight: 44,
          }}>
            <p style={{
              fontSize: 13, fontWeight: 500,
              color: rangeStart ? 'var(--accent)' : 'var(--text-muted)',
            }}>
              {rangeStart
                ? (rangeEnd
                    ? `Del ${format(rangeStart, "d 'de' MMM", { locale: es })} al ${format(rangeEnd, "d 'de' MMM yyyy", { locale: es })}`
                    : `Día ${format(rangeStart, "d 'de' MMMM yyyy", { locale: es })}`)
                : 'Toca un día para empezar. Toca otro para cerrar un rango.'}
            </p>
            {rangeStart && (
              <button
                type="button"
                onClick={clearRange}
                style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  fontSize: 11, color: 'var(--accent)', fontWeight: 600,
                  fontFamily: 'inherit',
                }}
              >
                Limpiar
              </button>
            )}
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr) auto',
            gap: 10, alignItems: 'end',
          }}>
            <div className="field">
              <label className="field-label" htmlFor="closure_label">Motivo (opcional)</label>
              <input
                id="closure_label" type="text"
                value={label} onChange={e => setLabel(e.target.value)}
                placeholder="Ej: Navidad, Vacaciones, Inventario"
                className="field-input"
              />
            </div>
            <button
              type="button"
              onClick={handleAddClick}
              disabled={isPending || previewLoading || !canSubmit}
              style={{
                height: 44, padding: '0 18px', borderRadius: 10, border: 'none',
                cursor: (isPending || previewLoading || !canSubmit) ? 'not-allowed' : 'pointer',
                background: 'var(--accent)', color: 'var(--accent-fg)',
                fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
                opacity: (isPending || previewLoading || !canSubmit) ? .5 : 1,
                display: 'flex', alignItems: 'center', gap: 7,
                whiteSpace: 'nowrap',
              }}
            >
              <Plus style={{ width: 14, height: 14 }} />
              {previewLoading ? 'Verificando…' : isPending ? 'Guardando…' : 'Agregar cierre'}
            </button>
          </div>
        </div>
      </div>

      {/* ── Lista de cierres ──────────────────────────────── */}
      {initialClosures.length > 0 ? (
        <div style={{
          padding: '16px 20px', borderRadius: 14,
          background: 'var(--bg-surface)', boxShadow: 'var(--shadow-sm)',
        }}>
          <p style={{
            fontSize: 10, fontWeight: 700, letterSpacing: '.14em',
            textTransform: 'uppercase', color: 'var(--text-muted)',
            marginBottom: 12,
          }}>
            Cierres programados — {initialClosures.length}
          </p>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {initialClosures.map((c, i) => (
              <div key={c.id} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '12px 0',
                borderBottom: i < initialClosures.length - 1 ? '1px solid var(--border-subtle)' : 'none',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                  <div style={{
                    width: 36, height: 36, borderRadius: 9,
                    background: 'var(--accent-subtle)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    <CalendarOff style={{ width: 15, height: 15, color: 'var(--accent)' }} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <p style={{
                      fontSize: 13.5, fontWeight: 600,
                      color: 'var(--text-primary)',
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                      {c.label || 'Cierre'}
                    </p>
                    <p style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                      {formatRange(c.date_from, c.date_to)}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => handleDelete(c.id)}
                  disabled={isPending}
                  aria-label="Eliminar cierre"
                  style={{
                    width: 32, height: 32, borderRadius: 9, border: 'none',
                    cursor: isPending ? 'not-allowed' : 'pointer',
                    background: 'transparent', color: 'var(--text-muted)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Trash2 style={{ width: 14, height: 14 }} />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div style={{
          padding: '20px 22px', borderRadius: 14,
          background: 'var(--bg-surface)', boxShadow: 'var(--shadow-sm)',
          textAlign: 'center',
        }}>
          <p style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
            No tienes cierres programados.
          </p>
        </div>
      )}

      {/* ── Modal de confirmación ─────────────────────────── */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed', inset: 0, zIndex: 60,
            background: 'rgba(0,0,0,.62)', backdropFilter: 'blur(6px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: 20,
          }}
          onClick={() => !isPending && setModalOpen(false)}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: 'var(--bg-surface)',
              borderRadius: 16, maxWidth: 560, width: '100%',
              maxHeight: '85vh', display: 'flex', flexDirection: 'column',
              boxShadow: 'var(--shadow-lg, 0 30px 80px rgba(0,0,0,.5))',
              overflow: 'hidden',
            }}
          >
            {/* Header */}
            <div style={{
              padding: '20px 24px',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{
                  width: 38, height: 38, borderRadius: 10,
                  background: 'var(--bad-bg, rgba(239,68,68,.12))',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0,
                }}>
                  <AlertTriangle style={{ width: 18, height: 18, color: 'var(--bad, #ef4444)' }} />
                </div>
                <div>
                  <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>
                    Citas afectadas por el cierre
                  </p>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                    {affected.length} cita(s) se cancelarán en {formatRange(dateFromStr, dateToStr)}
                  </p>
                </div>
              </div>
              <button
                onClick={() => !isPending && setModalOpen(false)}
                aria-label="Cerrar"
                style={{
                  width: 32, height: 32, borderRadius: 9, border: 'none',
                  background: 'transparent', cursor: 'pointer',
                  color: 'var(--text-muted)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
              >
                <X style={{ width: 16, height: 16 }} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '8px 24px', overflowY: 'auto', flex: 1 }}>
              {affected.map((appt, i) => (
                <div key={appt.id} style={{
                  padding: '14px 0',
                  borderBottom: i < affected.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                  display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14,
                }}>
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                      {appt.customer_name || 'Cliente sin nombre'}
                    </p>
                    <p style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>
                      {[appt.service_name, appt.staff_name].filter(Boolean).join(' · ') || 'Servicio'}
                    </p>
                    {appt.customer_email && (
                      <p style={{ fontSize: 11, color: 'var(--text-faint, var(--text-muted))', marginTop: 2 }}>
                        {appt.customer_email}
                      </p>
                    )}
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <p style={{
                      fontSize: 11.5, fontWeight: 600,
                      color: 'var(--accent)',
                      whiteSpace: 'nowrap',
                    }}>
                      {formatDateTime(appt.scheduled_at)}
                    </p>
                    <p style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2, fontFamily: 'var(--font-mono), monospace' }}>
                      {formatTime(appt.scheduled_at)}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Footer */}
            <div style={{
              padding: '16px 24px',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex', justifyContent: 'flex-end', gap: 10,
            }}>
              <button
                onClick={() => setModalOpen(false)}
                disabled={isPending}
                style={{
                  height: 40, padding: '0 18px', borderRadius: 10,
                  border: '1px solid var(--border-default)',
                  background: 'transparent', color: 'var(--text-secondary)',
                  fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
                  cursor: isPending ? 'not-allowed' : 'pointer',
                  opacity: isPending ? .5 : 1,
                }}
              >
                Cancelar
              </button>
              <button
                onClick={submitClosure}
                disabled={isPending}
                style={{
                  height: 40, padding: '0 18px', borderRadius: 10, border: 'none',
                  background: 'var(--bad, #ef4444)', color: '#fff',
                  fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
                  cursor: isPending ? 'not-allowed' : 'pointer',
                  opacity: isPending ? .6 : 1,
                  display: 'flex', alignItems: 'center', gap: 7,
                }}
              >
                <CalendarOff style={{ width: 14, height: 14 }} />
                {isPending ? 'Procesando…' : `Cerrar y cancelar ${affected.length} cita(s)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Helpers de estilos para el calendario ──────────────────────
function navBtn(disabled: boolean): React.CSSProperties {
  return {
    width: 32, height: 32, borderRadius: 9,
    background: 'var(--bg-elevated)', border: 'none',
    color: 'var(--text-secondary)',
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? .3 : 1,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontFamily: 'inherit',
  }
}

interface CellArgs {
  inMonth: boolean
  past: boolean
  todayFlag: boolean
  closedExisting: boolean
  inRange: boolean
  edge: 'start' | 'end' | null
  disabled: boolean
}

function dayCellStyle(a: CellArgs): React.CSSProperties {
  const base: React.CSSProperties = {
    aspectRatio: '1 / 1',
    minHeight: 36,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 13, fontFamily: 'inherit', fontWeight: 500,
    border: 'none', borderRadius: 9, cursor: 'pointer',
    background: 'var(--bg-elevated)',
    color: 'var(--text-primary)',
    transition: 'background .12s, color .12s, transform .08s',
  }

  if (!a.inMonth) {
    base.color = 'var(--text-faint, var(--text-muted))'
    base.opacity = .35
  }

  if (a.past) {
    base.color = 'var(--text-muted)'
    base.opacity = .35
    base.cursor = 'not-allowed'
    base.background = 'transparent'
  }

  if (a.closedExisting) {
    base.background = 'repeating-linear-gradient(135deg, var(--bg-elevated) 0 6px, var(--bg-surface) 6px 12px)'
    base.color = 'var(--text-muted)'
    base.textDecoration = 'line-through'
    base.cursor = 'not-allowed'
    base.opacity = .65
  }

  if (a.todayFlag && !a.edge && !a.closedExisting) {
    base.boxShadow = 'inset 0 0 0 1.5px var(--accent)'
    base.color = 'var(--accent)'
    base.fontWeight = 600
  }

  if (a.inRange && !a.disabled) {
    base.background = 'var(--accent-subtle-2, var(--accent-subtle))'
    base.color = 'var(--accent)'
  }

  if (a.edge && !a.disabled) {
    base.background = 'var(--accent)'
    base.color = 'var(--accent-fg)'
    base.fontWeight = 700
    base.boxShadow = 'none'
  }

  return base
}

const legendItem: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6,
  fontSize: 11, color: 'var(--text-muted)',
}
