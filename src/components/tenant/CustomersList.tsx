'use client'

import { useEffect, useState, useTransition } from 'react'
import { toast } from 'sonner'
import { createCustomer, updateCustomer, deleteCustomer, getCustomerHistory, type CustomerHistoryItem } from '@/lib/actions/customers'
import {
  Plus, X, User, Phone, Mail, Search, Pencil, Trash2,
  Sparkles, Star, Moon, Calendar, Receipt, AlertTriangle, Clock,
} from 'lucide-react'
import { formatDistanceToNow, format } from 'date-fns'
import { es } from 'date-fns/locale'

export type Segment = 'frecuente' | 'nuevo' | 'inactivo' | 'regular'

export interface EnrichedCustomer {
  id:          string
  full_name:   string
  phone:       string | null
  email:       string | null
  notes:       string | null
  created_at:  string
  visits:      number
  last_visit:  string | null
  total_spent: number
  favorite_service: string | null
  segment:     Segment
}

function initials(name: string) {
  return name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()
}

function formatMoney(n: number) {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency', currency: 'MXN', maximumFractionDigits: 0,
  }).format(n)
}

function formatRelative(iso: string | null) {
  if (!iso) return '—'
  return formatDistanceToNow(new Date(iso), { addSuffix: true, locale: es })
}

const SEGMENT_META: Record<Segment, { label: string; icon: React.ElementType; bg: string; color: string }> = {
  frecuente: { label: 'Frecuente', icon: Star,     bg: 'var(--accent-subtle-2, var(--accent-subtle))', color: 'var(--accent)' },
  nuevo:     { label: 'Nuevo',     icon: Sparkles, bg: 'var(--ok-bg, rgba(34,197,94,.12))',           color: 'var(--ok, #22c55e)' },
  inactivo:  { label: 'Inactivo',  icon: Moon,     bg: 'var(--bg-elevated)',                          color: 'var(--text-muted)' },
  regular:   { label: '',          icon: User,     bg: 'transparent',                                 color: 'transparent' },
}

export function CustomersList({ customers }: { customers: EnrichedCustomer[] }) {
  const [search, setSearch]   = useState('')
  const [drawer, setDrawer]   = useState<EnrichedCustomer | null>(null)
  const [form, setForm]       = useState<{ mode: 'create' | 'edit'; customer?: EnrichedCustomer } | null>(null)
  const [deleting, setDeleting] = useState<EnrichedCustomer | null>(null)

  const filtered = customers.filter(c =>
    c.full_name.toLowerCase().includes(search.toLowerCase()) ||
    c.phone?.includes(search) || c.email?.toLowerCase().includes(search.toLowerCase()),
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Clientes</h1>
          <p className="page-subtitle">
            {customers.length} {customers.length === 1 ? 'cliente registrado' : 'clientes registrados'}
          </p>
        </div>
        <button
          onClick={() => setForm({ mode: 'create' })}
          style={primaryBtn}
        >
          <Plus style={{ width: 14, height: 14 }} />
          Nuevo cliente
        </button>
      </div>

      {/* Search */}
      {customers.length > 5 && (
        <div style={{ position: 'relative' }}>
          <Search style={{
            position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)',
            width: 14, height: 14, color: 'var(--text-muted)', pointerEvents: 'none',
          }} />
          <input
            placeholder="Buscar por nombre, teléfono o email…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="field-input"
            style={{ paddingLeft: 38 }}
          />
        </div>
      )}

      {/* Empty state */}
      {customers.length === 0 ? (
        <div style={{
          padding: '60px 24px', borderRadius: 14,
          background: 'var(--bg-surface)', boxShadow: 'var(--shadow-sm)',
          textAlign: 'center',
        }}>
          <div style={{
            width: 56, height: 56, borderRadius: 14, margin: '0 auto 18px',
            background: 'var(--accent-subtle)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <User style={{ width: 22, height: 22, color: 'var(--accent)' }} />
          </div>
          <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>
            Sin clientes registrados
          </p>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 18 }}>
            Agrega clientes para gestionar sus citas, ver historial y métricas.
          </p>
          <button onClick={() => setForm({ mode: 'create' })} style={primaryBtn}>
            <Plus style={{ width: 14, height: 14 }} />
            Agregar primer cliente
          </button>
        </div>
      ) : (
        <div style={{
          borderRadius: 14, overflow: 'hidden',
          background: 'var(--bg-surface)', boxShadow: 'var(--shadow-sm)',
        }}>
          <table className="cust-table">
            <thead>
              <tr>
                <th style={{ width: '34%' }}>Cliente</th>
                <th>Última visita</th>
                <th style={{ textAlign: 'right' }}>Visitas</th>
                <th style={{ textAlign: 'right' }}>Total</th>
                <th>Servicio favorito</th>
                <th style={{ width: 90 }}></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(c => {
                return (
                  <tr key={c.id} onClick={() => setDrawer(c)} className="cust-row">
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                        <Avatar name={c.full_name} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <p style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                              {c.full_name}
                            </p>
                            {c.segment !== 'regular' && <SegmentBadge segment={c.segment} />}
                          </div>
                          <p style={{
                            fontSize: 11.5, color: 'var(--text-muted)',
                            marginTop: 2,
                            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                            maxWidth: 260,
                          }}>
                            {c.phone || c.email || 'Sin contacto'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                        {formatRelative(c.last_visit)}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <span style={{
                        fontSize: 13, fontWeight: 600,
                        color: c.visits > 0 ? 'var(--text-primary)' : 'var(--text-muted)',
                        fontVariantNumeric: 'tabular-nums',
                      }}>
                        {c.visits}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <span style={{
                        fontSize: 13, fontWeight: 600,
                        color: c.total_spent > 0 ? 'var(--accent)' : 'var(--text-muted)',
                        fontVariantNumeric: 'tabular-nums',
                      }}>
                        {c.total_spent > 0 ? formatMoney(c.total_spent) : '—'}
                      </span>
                    </td>
                    <td>
                      <span style={{
                        fontSize: 12, color: 'var(--text-muted)',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        display: 'inline-block', maxWidth: 200,
                      }}>
                        {c.favorite_service || '—'}
                      </span>
                    </td>
                    <td>
                      <div className="cust-actions" onClick={e => e.stopPropagation()}>
                        <button
                          onClick={() => setForm({ mode: 'edit', customer: c })}
                          aria-label="Editar"
                          style={iconBtn}
                        >
                          <Pencil style={{ width: 13, height: 13 }} />
                        </button>
                        <button
                          onClick={() => setDeleting(c)}
                          aria-label="Eliminar"
                          style={iconBtnDanger}
                        >
                          <Trash2 style={{ width: 13, height: 13 }} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '40px 24px', color: 'var(--text-muted)', fontSize: 13 }}>
                    Sin resultados para &ldquo;{search}&rdquo;
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {drawer && (
        <CustomerDrawer
          key={drawer.id}
          customer={drawer}
          onClose={() => setDrawer(null)}
          onEdit={() => { setForm({ mode: 'edit', customer: drawer }); setDrawer(null) }}
          onDelete={() => { setDeleting(drawer); setDrawer(null) }}
        />
      )}

      {form && (
        <CustomerFormModal
          mode={form.mode}
          customer={form.customer}
          onClose={() => setForm(null)}
        />
      )}

      {deleting && (
        <DeleteDialog
          customer={deleting}
          onClose={() => setDeleting(null)}
        />
      )}

      <style>{`
        .cust-table { width: 100%; border-collapse: collapse; font-family: inherit; }
        .cust-table thead th {
          padding: 14px 18px;
          font-size: 10.5px; font-weight: 700; text-transform: uppercase;
          letter-spacing: .08em;
          color: var(--text-muted);
          text-align: left;
          border-bottom: 1px solid var(--border-subtle);
          background: var(--bg-surface);
        }
        .cust-table tbody td {
          padding: 14px 18px;
          border-bottom: 1px solid var(--border-subtle);
          vertical-align: middle;
        }
        .cust-table tbody tr:last-child td { border-bottom: none; }
        .cust-row { cursor: pointer; transition: background .12s; }
        .cust-row:hover { background: var(--bg-elevated); }
        .cust-actions {
          display: flex; gap: 4px; justify-content: flex-end;
          opacity: 0; transition: opacity .15s;
        }
        .cust-row:hover .cust-actions { opacity: 1; }
        @media (max-width: 720px) {
          .cust-actions { opacity: 1; }
        }
      `}</style>
    </div>
  )
}

// ── Avatar ────────────────────────────────────────────────────
function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: size * 0.32,
      flexShrink: 0,
      background: 'var(--accent-subtle-2, var(--accent-subtle))',
      color: 'var(--accent)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontSize: size * 0.36, fontWeight: 700,
      letterSpacing: '.02em',
    }}>
      {initials(name)}
    </div>
  )
}

// ── Segment badge ─────────────────────────────────────────────
function SegmentBadge({ segment }: { segment: Segment }) {
  const meta = SEGMENT_META[segment]
  if (!meta.label) return null
  const Ic = meta.icon
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 4,
      padding: '2px 8px', borderRadius: 999,
      background: meta.bg, color: meta.color,
      fontSize: 9.5, fontWeight: 700, letterSpacing: '.05em',
      textTransform: 'uppercase',
    }}>
      <Ic style={{ width: 9, height: 9 }} />
      {meta.label}
    </span>
  )
}

// ── Drawer detalle ────────────────────────────────────────────
function CustomerDrawer({
  customer, onClose, onEdit, onDelete,
}: {
  customer: EnrichedCustomer
  onClose: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const [history, setHistory] = useState<CustomerHistoryItem[] | null>(null)
  const loading = history === null

  useEffect(() => {
    let cancelled = false
    getCustomerHistory(customer.id).then(res => {
      if (cancelled) return
      setHistory(res.items)
    })
    return () => { cancelled = true }
  }, [customer.id])

  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed', inset: 0, zIndex: 70,
        background: 'rgba(0,0,0,.5)', backdropFilter: 'blur(4px)',
      }}
      onClick={onClose}
    >
      <aside
        onClick={e => e.stopPropagation()}
        style={{
          position: 'absolute', top: 0, right: 0, height: '100%',
          width: '100%', maxWidth: 460,
          background: 'var(--bg-primary)',
          boxShadow: '-20px 0 60px rgba(0,0,0,.4)',
          display: 'flex', flexDirection: 'column',
          animation: 'cust-drawer-in .22s ease-out',
        }}
      >
        {/* Header */}
        <div style={{
          padding: '22px 24px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
            <Avatar name={customer.full_name} size={54} />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                <p style={{ fontSize: 18, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-.01em' }}>
                  {customer.full_name}
                </p>
                {customer.segment !== 'regular' && <SegmentBadge segment={customer.segment} />}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                {customer.phone && (
                  <a href={`tel:${customer.phone}`} style={drawerLink}>
                    <Phone style={{ width: 11, height: 11 }} />
                    {customer.phone}
                  </a>
                )}
                {customer.email && (
                  <a href={`mailto:${customer.email}`} style={drawerLink}>
                    <Mail style={{ width: 11, height: 11 }} />
                    {customer.email}
                  </a>
                )}
                {!customer.phone && !customer.email && (
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Sin contacto</span>
                )}
              </div>
            </div>
          </div>
          <button onClick={onClose} aria-label="Cerrar" style={iconBtn}>
            <X style={{ width: 14, height: 14 }} />
          </button>
        </div>

        {/* Stats */}
        <div style={{
          padding: '18px 24px',
          display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10,
          borderBottom: '1px solid var(--border-subtle)',
        }}>
          <Stat icon={Calendar} label="Visitas" value={String(customer.visits)} />
          <Stat icon={Clock}    label="Última visita" value={formatRelative(customer.last_visit)} />
          <Stat icon={Receipt}  label="Total gastado" value={customer.total_spent > 0 ? formatMoney(customer.total_spent) : '—'} />
          <Stat icon={Star}     label="Servicio favorito" value={customer.favorite_service || '—'} />
        </div>

        {/* Notas */}
        {customer.notes && (
          <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--border-subtle)' }}>
            <p style={{
              fontSize: 10, fontWeight: 700, letterSpacing: '.14em',
              textTransform: 'uppercase', color: 'var(--text-muted)',
              marginBottom: 8,
            }}>
              Notas
            </p>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {customer.notes}
            </p>
          </div>
        )}

        {/* Historial */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px' }}>
          <p style={{
            fontSize: 10, fontWeight: 700, letterSpacing: '.14em',
            textTransform: 'uppercase', color: 'var(--text-muted)',
            marginBottom: 12,
          }}>
            Historial de citas
          </p>

          {loading ? (
            <p style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: '20px 0' }}>
              Cargando…
            </p>
          ) : !history || history.length === 0 ? (
            <p style={{ fontSize: 12, color: 'var(--text-muted)', textAlign: 'center', padding: '24px 0' }}>
              Sin citas registradas
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {history.map((item, i) => (
                <div key={item.id} style={{
                  padding: '12px 0',
                  borderBottom: i < history.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12,
                }}>
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                      {item.service_name || 'Servicio'}
                    </p>
                    <p style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>
                      {format(new Date(item.scheduled_at), "d 'de' MMM yyyy · HH:mm", { locale: es })}
                      {item.staff_name && ` · ${item.staff_name}`}
                    </p>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <StatusPill status={item.status} />
                    {item.amount != null && (
                      <p style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
                        {formatMoney(item.amount)}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div style={{
          padding: '14px 20px',
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex', gap: 8,
        }}>
          <button onClick={onEdit} style={{ ...ghostBtn, flex: 1 }}>
            <Pencil style={{ width: 13, height: 13 }} />
            Editar
          </button>
          <button onClick={onDelete} style={{ ...ghostBtnDanger, flex: 1 }}>
            <Trash2 style={{ width: 13, height: 13 }} />
            Eliminar
          </button>
        </div>
      </aside>

      <style>{`
        @keyframes cust-drawer-in {
          from { transform: translateX(20px); opacity: 0; }
          to   { transform: translateX(0);   opacity: 1; }
        }
      `}</style>
    </div>
  )
}

// ── Stat tile ────────────────────────────────────────────────
function Stat({ icon: Ic, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <div style={{
      padding: '12px 14px', borderRadius: 11,
      background: 'var(--bg-surface)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
        <Ic style={{ width: 11, height: 11, color: 'var(--text-muted)' }} />
        <p style={{
          fontSize: 9.5, fontWeight: 700, letterSpacing: '.12em',
          textTransform: 'uppercase', color: 'var(--text-muted)',
        }}>
          {label}
        </p>
      </div>
      <p style={{
        fontSize: 14, fontWeight: 600, color: 'var(--text-primary)',
        letterSpacing: '-.01em',
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
      }}>
        {value}
      </p>
    </div>
  )
}

function StatusPill({ status }: { status: string }) {
  const map: Record<string, { label: string; bg: string; color: string }> = {
    completada: { label: 'Completada', bg: 'var(--ok-bg, rgba(34,197,94,.12))',   color: 'var(--ok, #22c55e)' },
    confirmada: { label: 'Confirmada', bg: 'var(--accent-subtle)',                color: 'var(--accent)' },
    pendiente:  { label: 'Pendiente',  bg: 'var(--warn-bg, rgba(245,158,11,.12))', color: 'var(--warn, #f59e0b)' },
    cancelada:  { label: 'Cancelada',  bg: 'var(--bad-bg, rgba(239,68,68,.12))',  color: 'var(--bad, #ef4444)' },
  }
  const m = map[status] ?? { label: status, bg: 'var(--bg-elevated)', color: 'var(--text-muted)' }
  return (
    <span style={{
      display: 'inline-block',
      padding: '2px 8px', borderRadius: 999,
      background: m.bg, color: m.color,
      fontSize: 10, fontWeight: 700, letterSpacing: '.05em',
      textTransform: 'uppercase',
    }}>
      {m.label}
    </span>
  )
}

// ── Form modal ───────────────────────────────────────────────
function CustomerFormModal({
  mode, customer, onClose,
}: { mode: 'create' | 'edit'; customer?: EnrichedCustomer; onClose: () => void }) {
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    startTransition(async () => {
      const r = mode === 'create' ? await createCustomer(fd) : await updateCustomer(customer!.id, fd)
      if (r?.error) {
        toast.error(r.error)
      } else {
        toast.success(mode === 'create' ? 'Cliente creado' : 'Cliente actualizado')
        onClose()
      }
    })
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed', inset: 0, zIndex: 80,
        background: 'rgba(0,0,0,.6)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 20,
      }}
      onClick={() => !isPending && onClose()}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: 'var(--bg-surface)',
          borderRadius: 16, maxWidth: 480, width: '100%',
          overflow: 'hidden', boxShadow: '0 30px 80px rgba(0,0,0,.5)',
        }}
      >
        <div style={{
          padding: '20px 24px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>
            {mode === 'create' ? 'Nuevo cliente' : 'Editar cliente'}
          </p>
          <button onClick={onClose} aria-label="Cerrar" style={iconBtn}>
            <X style={{ width: 14, height: 14 }} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '20px 24px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 16 }}>
            <div className="field" style={{ gridColumn: '1 / -1' }}>
              <label className="field-label" htmlFor="full_name">Nombre completo *</label>
              <input id="full_name" name="full_name" required autoFocus
                placeholder="Juan Pérez"
                defaultValue={customer?.full_name}
                className="field-input" />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="phone">Teléfono</label>
              <input id="phone" name="phone" type="tel"
                placeholder="+52 55 1234 5678"
                defaultValue={customer?.phone ?? ''}
                className="field-input" />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="email">Email</label>
              <input id="email" name="email" type="email"
                placeholder="cliente@email.com"
                defaultValue={customer?.email ?? ''}
                className="field-input" />
            </div>
            <div className="field" style={{ gridColumn: '1 / -1' }}>
              <label className="field-label" htmlFor="notes">Notas</label>
              <input id="notes" name="notes"
                placeholder="Alergias, preferencias, etc."
                defaultValue={customer?.notes ?? ''}
                className="field-input" />
            </div>
          </div>
          <div style={{
            display: 'flex', gap: 10, marginTop: 20, justifyContent: 'flex-end',
          }}>
            <button type="button" onClick={onClose} disabled={isPending} style={ghostBtn}>
              Cancelar
            </button>
            <button type="submit" disabled={isPending} style={primaryBtn}>
              {isPending ? 'Guardando…' : mode === 'create' ? 'Crear cliente' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Delete confirm dialog ────────────────────────────────────
function DeleteDialog({ customer, onClose }: { customer: EnrichedCustomer; onClose: () => void }) {
  const [isPending, startTransition] = useTransition()

  function confirm() {
    startTransition(async () => {
      const r = await deleteCustomer(customer.id)
      if (r?.error) {
        toast.error(r.error)
      } else {
        toast.success('Cliente eliminado')
        onClose()
      }
    })
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed', inset: 0, zIndex: 90,
        background: 'rgba(0,0,0,.6)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 20,
      }}
      onClick={() => !isPending && onClose()}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: 'var(--bg-surface)',
          borderRadius: 16, maxWidth: 400, width: '100%',
          padding: '24px 26px', boxShadow: '0 30px 80px rgba(0,0,0,.5)',
        }}
      >
        <div style={{
          width: 44, height: 44, borderRadius: 12,
          background: 'var(--bad-bg, rgba(239,68,68,.12))',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          marginBottom: 16,
        }}>
          <AlertTriangle style={{ width: 20, height: 20, color: 'var(--bad, #ef4444)' }} />
        </div>
        <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>
          Eliminar a {customer.full_name}
        </p>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.5, marginBottom: 20 }}>
          Esta acción no se puede deshacer. El historial de citas asociado quedará sin referencia al cliente.
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button onClick={onClose} disabled={isPending} style={ghostBtn}>
            Cancelar
          </button>
          <button onClick={confirm} disabled={isPending} style={dangerBtn}>
            {isPending ? 'Eliminando…' : 'Eliminar cliente'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Estilos compartidos ──────────────────────────────────────
const primaryBtn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 7,
  height: 38, padding: '0 16px', borderRadius: 10, border: 'none',
  background: 'var(--accent)', color: 'var(--accent-fg)',
  fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
  cursor: 'pointer', whiteSpace: 'nowrap',
}
const ghostBtn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7,
  height: 38, padding: '0 16px', borderRadius: 10,
  border: '1px solid var(--border-default)',
  background: 'transparent', color: 'var(--text-secondary)',
  fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
  cursor: 'pointer', whiteSpace: 'nowrap',
}
const ghostBtnDanger: React.CSSProperties = {
  ...ghostBtn,
  color: 'var(--bad, #ef4444)',
  borderColor: 'var(--bad, #ef4444)',
}
const dangerBtn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 7,
  height: 38, padding: '0 16px', borderRadius: 10, border: 'none',
  background: 'var(--bad, #ef4444)', color: '#fff',
  fontSize: 13, fontWeight: 600, fontFamily: 'inherit',
  cursor: 'pointer', whiteSpace: 'nowrap',
}
const iconBtn: React.CSSProperties = {
  width: 30, height: 30, borderRadius: 9, border: 'none',
  background: 'transparent', color: 'var(--text-muted)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  cursor: 'pointer', fontFamily: 'inherit',
}
const iconBtnDanger: React.CSSProperties = {
  ...iconBtn,
  color: 'var(--text-muted)',
}
const drawerLink: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 5,
  fontSize: 11.5, color: 'var(--text-muted)',
  textDecoration: 'none', fontFamily: 'inherit',
}
