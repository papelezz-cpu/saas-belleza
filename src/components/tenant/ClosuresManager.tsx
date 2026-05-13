'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { CalendarOff, Plus, X, AlertTriangle, Trash2 } from 'lucide-react'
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

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return date.toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' })
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('es-MX', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

function formatRange(from: string, to: string): string {
  return from === to ? formatDate(from) : `${formatDate(from)} → ${formatDate(to)}`
}

const today = () => new Date().toISOString().slice(0, 10)

export function ClosuresManager({ initialClosures }: Props) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo]     = useState('')
  const [label, setLabel]       = useState('')

  // Modal state
  const [modalOpen, setModalOpen] = useState(false)
  const [affected, setAffected]   = useState<AffectedAppointment[]>([])
  const [previewLoading, setPreviewLoading] = useState(false)

  async function handleAddClick() {
    if (!dateFrom) {
      toast.error('Indica al menos la fecha de inicio.')
      return
    }
    const from = dateFrom
    const to   = dateTo || dateFrom
    if (to < from) {
      toast.error('La fecha final debe ser igual o posterior a la inicial.')
      return
    }

    setPreviewLoading(true)
    const res = await getAffectedAppointments(from, to)
    setPreviewLoading(false)

    if (res.error) {
      toast.error(res.error)
      return
    }

    if (res.data.length === 0) {
      // Sin conflictos, crear directo
      await submitClosure()
      return
    }

    setAffected(res.data)
    setModalOpen(true)
  }

  async function submitClosure() {
    const from = dateFrom
    const to   = dateTo || dateFrom

    startTransition(async () => {
      const fd = new FormData()
      fd.set('date_from', from)
      fd.set('date_to',   to)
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
      setDateFrom('')
      setDateTo('')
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

      {/* ── Form de alta ──────────────────────────────────── */}
      <div style={{
        padding: '18px 20px', borderRadius: 14,
        background: 'var(--bg-surface)', boxShadow: 'var(--shadow-sm)',
      }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr)) auto',
          gap: 12, alignItems: 'end',
        }}>
          <div className="field">
            <label className="field-label" htmlFor="closure_from">Fecha desde *</label>
            <input
              id="closure_from" type="date"
              value={dateFrom} min={today()}
              onChange={e => setDateFrom(e.target.value)}
              className="field-input"
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="closure_to">Fecha hasta</label>
            <input
              id="closure_to" type="date"
              value={dateTo} min={dateFrom || today()}
              onChange={e => setDateTo(e.target.value)}
              className="field-input"
              placeholder="Igual que desde"
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="closure_label">Motivo (opcional)</label>
            <input
              id="closure_label" type="text"
              value={label} onChange={e => setLabel(e.target.value)}
              placeholder="Ej: Navidad, Vacaciones"
              className="field-input"
            />
          </div>
          <button
            type="button"
            onClick={handleAddClick}
            disabled={isPending || previewLoading || !dateFrom}
            style={{
              height: 44, padding: '0 18px', borderRadius: 10, border: 'none',
              cursor: (isPending || previewLoading || !dateFrom) ? 'not-allowed' : 'pointer',
              background: 'var(--accent)', color: 'var(--accent-fg)',
              fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
              opacity: (isPending || previewLoading || !dateFrom) ? .6 : 1,
              display: 'flex', alignItems: 'center', gap: 7,
              whiteSpace: 'nowrap',
            }}
          >
            <Plus style={{ width: 14, height: 14 }} />
            {previewLoading ? 'Verificando…' : isPending ? 'Guardando…' : 'Agregar cierre'}
          </button>
        </div>
        <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 12 }}>
          Si dejas vacía la fecha &ldquo;hasta&rdquo;, se cierra solo el día de inicio.
        </p>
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
                    {affected.length} cita(s) se cancelarán en {formatRange(dateFrom, dateTo || dateFrom)}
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
