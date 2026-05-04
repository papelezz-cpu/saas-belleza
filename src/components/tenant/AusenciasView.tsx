'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { format, parseISO, isWithinInterval, isBefore, isAfter, startOfDay } from 'date-fns'
import { es } from 'date-fns/locale'
import { Plus, X, CalendarOff, Trash2, AlertCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

type StaffMember = { id: string; full_name: string; is_active: boolean }
type Absence = {
  id: string; staff_id: string; tenant_id: string
  date_start: string; date_end: string; type: string; reason: string | null
}

const ABSENCE_TYPES = [
  { value: 'vacacion',   label: 'Vacaciones',  color: 'var(--info)' },
  { value: 'permiso',    label: 'Permiso',      color: 'var(--warn)' },
  { value: 'enfermedad', label: 'Enfermedad',   color: 'var(--bad)' },
  { value: 'otro',       label: 'Otro',         color: 'var(--text-muted)' },
]

function typeMeta(type: string) {
  return ABSENCE_TYPES.find(t => t.value === type) ?? ABSENCE_TYPES[3]
}

function isCurrentlyAbsent(abs: Absence): boolean {
  const today = startOfDay(new Date())
  const s = startOfDay(parseISO(abs.date_start))
  const e = startOfDay(parseISO(abs.date_end))
  return !isBefore(e, today) && !isAfter(s, today)
}

interface Props {
  tenantId: string
  staff:    StaffMember[]
  absences: Absence[]
}

export function AusenciasView({ tenantId, staff, absences }: Props) {
  const [showForm, setShowForm]     = useState(false)
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  /* ── Agrupar ausencias por empleado ─────────────────────────── */
  const byStaff = staff.reduce<Record<string, Absence[]>>((acc, s) => {
    acc[s.id] = absences.filter(a => a.staff_id === s.id)
    return acc
  }, {})

  const activeNow = absences.filter(isCurrentlyAbsent)

  function handleDelete(id: string) {
    if (!confirm('Eliminar esta ausencia?')) return
    startTransition(async () => {
      const sb = createClient()
      const { error } = await sb.from('staff_absences').delete().eq('id', id)
      if (error) toast.error('No se pudo eliminar')
      else { toast.success('Ausencia eliminada'); router.refresh() }
    })
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>

      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Ausencias del equipo</h1>
          <p className="page-subtitle">Registra vacaciones, permisos y ausencias. Afecta la disponibilidad en el calendario.</p>
        </div>
        <button onClick={() => setShowForm(true)} className="btn btn-accent">
          <Plus style={{ width: 15, height: 15 }} /> Registrar ausencia
        </button>
      </div>

      {/* Alerta ausentes ahora */}
      {activeNow.length > 0 && (
        <div style={{
          display: 'flex', alignItems: 'flex-start', gap: 12,
          padding: '14px 18px', borderRadius: 12,
          background: 'var(--warn-bg)', border: '1px solid var(--warn-border)',
        }}>
          <AlertCircle style={{ width: 16, height: 16, color: 'var(--warn)', flexShrink: 0, marginTop: 1 }} />
          <div>
            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--warn)', marginBottom: 3 }}>
              {activeNow.length} empleado{activeNow.length !== 1 ? 's' : ''} ausente{activeNow.length !== 1 ? 's' : ''} hoy
            </p>
            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {activeNow.map(a => staff.find(s => s.id === a.staff_id)?.full_name).filter(Boolean).join(', ')}
            </p>
          </div>
        </div>
      )}

      {/* Formulario */}
      {showForm && (
        <AbsenceForm
          tenantId={tenantId}
          staff={staff.filter(s => s.is_active)}
          onClose={() => setShowForm(false)}
        />
      )}

      {/* Lista por empleado */}
      {staff.length === 0 && (
        <div className="surface">
          <div className="empty-state">
            <CalendarOff className="empty-icon" style={{ width: 40, height: 40 }} />
            <p className="empty-title">Sin empleados registrados</p>
            <p className="empty-hint">Agrega empleados en el modulo de Equipo para gestionar sus ausencias</p>
          </div>
        </div>
      )}

      {staff.map(s => {
        const sAbsences = byStaff[s.id] ?? []
        const upcoming  = sAbsences.filter(a => !isBefore(parseISO(a.date_end), new Date()))
        if (sAbsences.length === 0) return null

        return (
          <div key={s.id} className="surface" style={{ overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{
                  width: 32, height: 32, borderRadius: '50%',
                  background: 'var(--gold-surface-2)', color: 'var(--gold)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 12, fontWeight: 700,
                }}>
                  {s.full_name.split(' ').map(n => n[0]).slice(0,2).join('').toUpperCase()}
                </div>
                <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>{s.full_name}</p>
              </div>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                {upcoming.length} ausencia{upcoming.length !== 1 ? 's' : ''} activa{upcoming.length !== 1 ? 's' : ''}
              </span>
            </div>

            <div>
              {sAbsences.map((abs, i) => {
                const meta    = typeMeta(abs.type)
                const now_abs = isCurrentlyAbsent(abs)
                const past    = isBefore(parseISO(abs.date_end), startOfDay(new Date()))
                return (
                  <div key={abs.id} style={{
                    display: 'flex', alignItems: 'center', gap: 16,
                    padding: '13px 20px',
                    borderBottom: i < sAbsences.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                    opacity: past ? .5 : 1,
                    transition: 'background .12s',
                  }}
                  className="hover-surface"
                  >
                    {/* Tipo dot */}
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: meta.color, flexShrink: 0 }} />

                    {/* Fecha */}
                    <div style={{ minWidth: 160 }}>
                      <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', fontFamily: 'var(--font-mono), monospace', letterSpacing: '-.01em' }}>
                        {format(parseISO(abs.date_start), 'd MMM', { locale: es })}
                        {abs.date_start !== abs.date_end && ` → ${format(parseISO(abs.date_end), 'd MMM yyyy', { locale: es })}`}
                        {abs.date_start === abs.date_end && ` de ${format(parseISO(abs.date_start), 'yyyy', { locale: es })}`}
                      </p>
                    </div>

                    {/* Tipo + razón */}
                    <div style={{ flex: 1 }}>
                      <span style={{
                        display: 'inline-block', fontSize: 11, fontWeight: 600, padding: '2px 9px',
                        borderRadius: 999, background: `${meta.color}14`, color: meta.color,
                        marginBottom: abs.reason ? 3 : 0,
                      }}>
                        {meta.label}
                      </span>
                      {abs.reason && <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>{abs.reason}</p>}
                    </div>

                    {/* Estado */}
                    {now_abs && (
                      <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--warn)', background: 'var(--warn-bg)', padding: '3px 8px', borderRadius: 999 }}>
                        HOY
                      </span>
                    )}

                    {/* Eliminar */}
                    <button onClick={() => handleDelete(abs.id)} disabled={isPending} className="btn-icon btn-icon-sm"
                      style={{ color: 'var(--bad)', flexShrink: 0 }}>
                      <Trash2 style={{ width: 13, height: 13 }} />
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}

      {/* Empty si no hay ninguna ausencia registrada */}
      {absences.length === 0 && staff.length > 0 && !showForm && (
        <div className="surface">
          <div className="empty-state">
            <CalendarOff className="empty-icon" style={{ width: 40, height: 40 }} />
            <p className="empty-title">Sin ausencias registradas</p>
            <p className="empty-hint">Registra vacaciones o permisos para que el sistema bloquee esos dias automaticamente</p>
          </div>
        </div>
      )}
    </div>
  )
}

/* ── Formulario de ausencia ──────────────────────────────────── */
function AbsenceForm({ tenantId, staff, onClose }: { tenantId: string; staff: StaffMember[]; onClose: () => void }) {
  const [isPending, startTransition] = useTransition()
  const router = useRouter()
  const today  = format(new Date(), 'yyyy-MM-dd')

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd     = new FormData(e.currentTarget)
    const staffId   = fd.get('staff_id')   as string
    const dateStart = fd.get('date_start') as string
    const dateEnd   = fd.get('date_end')   as string
    const type      = fd.get('type')       as string
    const reason    = (fd.get('reason') as string) || null

    if (!staffId || !dateStart || !dateEnd) return
    if (dateEnd < dateStart) { toast.error('La fecha de fin no puede ser anterior al inicio'); return }

    startTransition(async () => {
      const sb = createClient()
      const { error } = await sb.from('staff_absences').insert({
        tenant_id: tenantId, staff_id: staffId,
        date_start: dateStart, date_end: dateEnd, type, reason,
      })
      if (error) toast.error('No se pudo registrar la ausencia')
      else { toast.success('Ausencia registrada'); router.refresh(); onClose() }
    })
  }

  return (
    <div className="surface" style={{ padding: '22px 24px' }}>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <p style={{ fontFamily: 'var(--font-display), Georgia, serif', fontSize: 18, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-.01em' }}>
            Registrar ausencia
          </p>
          <button type="button" onClick={onClose} className="btn-icon">
            <X style={{ width: 16, height: 16 }} />
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <div className="field" style={{ gridColumn: '1/-1' }}>
            <label className="field-label">Empleado *</label>
            <select name="staff_id" required className="field-input" style={{ cursor: 'pointer' }}>
              <option value="">Seleccionar...</option>
              {staff.map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}
            </select>
          </div>

          <div className="field">
            <label className="field-label">Desde *</label>
            <input type="date" name="date_start" defaultValue={today} min={today} required className="field-input" />
          </div>
          <div className="field">
            <label className="field-label">Hasta *</label>
            <input type="date" name="date_end" defaultValue={today} min={today} required className="field-input" />
          </div>

          <div className="field">
            <label className="field-label">Tipo</label>
            <select name="type" defaultValue="vacacion" className="field-input" style={{ cursor: 'pointer' }}>
              {ABSENCE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="field-label">Motivo <span style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>· opcional</span></label>
            <input type="text" name="reason" placeholder="Descripcion breve" className="field-input" />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" onClick={onClose} className="btn btn-outline" style={{ flex: 1, justifyContent: 'center' }}>Cancelar</button>
          <button type="submit" disabled={isPending} className="btn btn-accent" style={{ flex: 1, justifyContent: 'center' }}>
            {isPending ? 'Guardando...' : 'Registrar ausencia'}
          </button>
        </div>
      </form>
    </div>
  )
}
