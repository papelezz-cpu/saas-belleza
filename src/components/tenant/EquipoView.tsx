'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { createStaff, updateStaff, toggleStaffStatus, deleteStaff } from '@/lib/actions/staff'
import { Plus, Pencil, Trash2, X, Phone, Mail, Check, Users2 } from 'lucide-react'
import type { StaffRow, StaffSchedule, DayOfWeek } from '@/lib/supabase/types'

type Service     = { id: string; name: string; duration_minutes: number; price: number }
type StaffService = { staff_id: string; service_id: string }

/* ── Constantes de días ─────────────────────────────────────────── */
const DAYS: { key: DayOfWeek; short: string; label: string }[] = [
  { key: 1, short: 'Lun', label: 'Lunes' },
  { key: 2, short: 'Mar', label: 'Martes' },
  { key: 3, short: 'Mie', label: 'Miercoles' },
  { key: 4, short: 'Jue', label: 'Jueves' },
  { key: 5, short: 'Vie', label: 'Viernes' },
  { key: 6, short: 'Sab', label: 'Sabado' },
  { key: 0, short: 'Dom', label: 'Domingo' },
]

/* ── Helpers de avatar ──────────────────────────────────────────── */
const PALETTE: [string, string][] = [
  ['#EDE9FE','#5B21B6'], ['#DBEAFE','#1E40AF'], ['#D1FAE5','#065F46'],
  ['#FEF3C7','#92400E'], ['#FCE7F3','#831843'], ['#F1F5F9','#1E293B'],
]
function avatarPal(name: string): [string, string] {
  let h = 0; for (const c of name) h = c.charCodeAt(0) + ((h << 5) - h)
  return PALETTE[Math.abs(h) % PALETTE.length]
}
function ini(name: string) {
  return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase()
}

/* ── Resumen de horario legible ─────────────────────────────────── */
function scheduleSummary(schedules: StaffSchedule[]): string {
  const working = DAYS.filter(d => schedules.find(s => s.day_of_week === d.key && s.is_working))
  if (working.length === 0) return 'Sin dias laborales'
  const times = [...new Set(working.map(d => {
    const s = schedules.find(x => x.day_of_week === d.key)!
    return `${s.start_time}-${s.end_time}`
  }))]
  const dayStr = working.map(d => d.short).join(', ')
  return `${dayStr} · ${times[0]}${times.length > 1 ? ' (variable)' : ''}`
}

/* ── Props del componente principal ─────────────────────────────── */
interface Props {
  staff:         StaffRow[]
  services:      Service[]
  staffServices: StaffService[]
  staffSchedules: StaffSchedule[]
}

export function EquipoView({ staff, services, staffServices, staffSchedules }: Props) {
  const [showForm, setShowForm]   = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  const serviceMap  = staffServices.reduce<Record<string, string[]>>((acc, ss) => {
    if (!acc[ss.staff_id]) acc[ss.staff_id] = []
    acc[ss.staff_id].push(ss.service_id); return acc
  }, {})

  const scheduleMap = staffSchedules.reduce<Record<string, StaffSchedule[]>>((acc, s) => {
    if (!acc[s.staff_id]) acc[s.staff_id] = []
    acc[s.staff_id].push(s); return acc
  }, {})

  const active   = staff.filter(s => s.is_active)
  const inactive = staff.filter(s => !s.is_active)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Equipo</h1>
          <p className="page-subtitle">{staff.length} empleado{staff.length !== 1 ? 's' : ''} registrado{staff.length !== 1 ? 's' : ''}</p>
        </div>
        {!showForm && !editingId && (
          <button onClick={() => setShowForm(true)} className="btn btn-accent">
            <Plus style={{ width: 15, height: 15 }} /> Nuevo empleado
          </button>
        )}
      </div>

      {/* KPIs */}
      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <div className="kpi-card"><p className="kpi-label">Total</p><p className="kpi-value">{staff.length}</p></div>
        <div className="kpi-card"><p className="kpi-label">Activos</p><p className="kpi-value" style={{ color: 'var(--ok)' }}>{active.length}</p></div>
        <div className="kpi-card"><p className="kpi-label">Inactivos</p><p className="kpi-value" style={{ color: 'var(--text-muted)' }}>{inactive.length}</p></div>
      </div>

      {/* Formulario crear */}
      {showForm && (
        <StaffForm services={services} onClose={() => setShowForm(false)} />
      )}

      {/* Empty */}
      {staff.length === 0 && !showForm && (
        <div className="surface">
          <div className="empty-state">
            <Users2 className="empty-icon" style={{ width: 40, height: 40 }} />
            <p className="empty-title">Sin empleados registrados</p>
            <p className="empty-hint">Agrega a tu equipo para gestionar sus agendas y horarios</p>
            <button onClick={() => setShowForm(true)} className="btn btn-accent" style={{ marginTop: 20 }}>
              <Plus style={{ width: 14, height: 14 }} /> Agregar primer empleado
            </button>
          </div>
        </div>
      )}

      {/* Grid de empleados */}
      {staff.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 14 }}>
          {staff.map(member =>
            editingId === member.id ? (
              <div key={member.id} style={{ gridColumn: '1 / -1' }}>
                <StaffForm
                  member={member}
                  services={services}
                  selectedServiceIds={serviceMap[member.id] ?? []}
                  currentSchedules={scheduleMap[member.id] ?? []}
                  onClose={() => setEditingId(null)}
                />
              </div>
            ) : (
              <StaffCard
                key={member.id}
                member={member}
                services={services}
                serviceIds={serviceMap[member.id] ?? []}
                schedules={scheduleMap[member.id] ?? []}
                onEdit={() => setEditingId(member.id)}
              />
            )
          )}
        </div>
      )}
    </div>
  )
}

/* ── Tarjeta de empleado ─────────────────────────────────────────── */
function StaffCard({ member, services, serviceIds, schedules, onEdit }: {
  member:    StaffRow; services: Service[]
  serviceIds: string[]; schedules: StaffSchedule[]; onEdit: () => void
}) {
  const [isPending, startTransition] = useTransition()
  const [bg, fg] = avatarPal(member.full_name)
  const myServices = services.filter(s => serviceIds.includes(s.id))

  function handleToggle() {
    startTransition(async () => {
      const r = await toggleStaffStatus(member.id, !member.is_active)
      if (r?.error) toast.error(r.error)
    })
  }

  function handleDelete() {
    if (!confirm(`Eliminar a "${member.full_name}"?`)) return
    startTransition(async () => {
      const r = await deleteStaff(member.id)
      if (r?.error) toast.error(r.error); else toast.success('Empleado eliminado')
    })
  }

  const workDays   = DAYS.filter(d => schedules.find(s => s.day_of_week === d.key && s.is_working))
  const hasSched   = schedules.length > 0

  return (
    <div className="surface" style={{
      padding: '20px', opacity: member.is_active ? 1 : .55,
      transition: 'opacity .15s',
    }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          <div style={{
            width: 44, height: 44, borderRadius: '50%', flexShrink: 0,
            background: bg, color: fg,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 15, fontWeight: 700,
          }}>
            {ini(member.full_name)}
          </div>
          <div style={{ minWidth: 0 }}>
            <p style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', letterSpacing: '-.01em' }}>
              {member.full_name}
            </p>
            {member.speciality && (
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{member.speciality}</p>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
          <button onClick={onEdit} className="btn-icon btn-icon-sm" title="Editar">
            <Pencil style={{ width: 13, height: 13 }} />
          </button>
          <button onClick={handleDelete} disabled={isPending} className="btn-icon btn-icon-sm"
            style={{ color: 'var(--bad)' }} title="Eliminar">
            <Trash2 style={{ width: 13, height: 13 }} />
          </button>
        </div>
      </div>

      {/* Contacto */}
      {(member.phone || member.email) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 14 }}>
          {member.phone && (
            <a href={`tel:${member.phone}`} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, color: 'var(--text-muted)', textDecoration: 'none' }}>
              <Phone style={{ width: 12, height: 12 }} /> {member.phone}
            </a>
          )}
          {member.email && (
            <p style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, color: 'var(--text-muted)' }}>
              <Mail style={{ width: 12, height: 12 }} /> {member.email}
            </p>
          )}
        </div>
      )}

      {/* Horario */}
      <div style={{ marginBottom: 14, padding: '12px 14px', background: 'var(--bg-elevated)', borderRadius: 10 }}>
        <p style={{ fontSize: 9, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 8 }}>
          Horario laboral
        </p>
        {hasSched ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {DAYS.map(d => {
              const s = schedules.find(x => x.day_of_week === d.key)
              const on = s?.is_working ?? false
              return (
                <div key={d.key} style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
                  padding: '5px 7px', borderRadius: 7,
                  background: on ? 'var(--gold-surface-2)' : 'transparent',
                  border: `1px solid ${on ? 'var(--gold-border)' : 'var(--border-subtle)'}`,
                  opacity: on ? 1 : .35,
                  minWidth: 36,
                }}>
                  <span style={{ fontSize: 9.5, fontWeight: 700, color: on ? 'var(--gold)' : 'var(--text-muted)' }}>
                    {d.short}
                  </span>
                  {on && s && (
                    <span style={{ fontSize: 8.5, color: 'var(--text-muted)', fontFamily: 'var(--font-mono), monospace', whiteSpace: 'nowrap' }}>
                      {s.start_time}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        ) : (
          <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Sin horario configurado</p>
        )}
      </div>

      {/* Servicios */}
      {myServices.length > 0 && (
        <div style={{ marginBottom: 14 }}>
          <p style={{ fontSize: 9, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>
            Servicios
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {myServices.map(s => (
              <span key={s.id} style={{
                fontSize: 11, padding: '3px 9px', borderRadius: 999,
                background: 'var(--bg-elevated)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}>
                {s.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Footer */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
        <span className={`badge ${member.is_active ? 'badge-active' : 'badge-inactive'}`}>
          {member.is_active ? 'Activo' : 'Inactivo'}
        </span>
        <button onClick={handleToggle} disabled={isPending} className="btn btn-ghost btn-sm">
          {member.is_active ? 'Desactivar' : 'Activar'}
        </button>
      </div>
    </div>
  )
}

/* ── Tipo interno para el estado del horario en el form ─────────── */
type DayState = {
  day_of_week: DayOfWeek
  is_working:  boolean
  start_time:  string
  end_time:    string
  has_break:   boolean
  break_start: string
  break_end:   string
}

function buildDefaultSchedule(current: StaffSchedule[]): DayState[] {
  return DAYS.map(d => {
    const existing = current.find(s => s.day_of_week === d.key)
    return {
      day_of_week: d.key,
      is_working:  existing ? existing.is_working : (d.key >= 1 && d.key <= 5),
      start_time:  existing?.start_time ?? '09:00',
      end_time:    existing?.end_time   ?? '18:00',
      has_break:   !!(existing?.break_start && existing?.break_end),
      break_start: existing?.break_start ?? '13:00',
      break_end:   existing?.break_end   ?? '15:00',
    }
  })
}

/* ── Formulario crear / editar ───────────────────────────────────── */
function StaffForm({ member, services, selectedServiceIds = [], currentSchedules = [], onClose }: {
  member?:             StaffRow
  services:            Service[]
  selectedServiceIds?: string[]
  currentSchedules?:   StaffSchedule[]
  onClose:             () => void
}) {
  const [isPending, startTransition] = useTransition()
  const [pickedServices, setPickedServices] = useState<string[]>(selectedServiceIds)
  const [schedule, setSchedule]             = useState<DayState[]>(buildDefaultSchedule(currentSchedules))

  function toggleService(id: string) {
    setPickedServices(prev => prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id])
  }

  function toggleDay(key: DayOfWeek) {
    setSchedule(prev => prev.map(d => d.day_of_week === key ? { ...d, is_working: !d.is_working } : d))
  }

  function updateTime(key: DayOfWeek, field: 'start_time' | 'end_time' | 'break_start' | 'break_end', value: string) {
    setSchedule(prev => prev.map(d => d.day_of_week === key ? { ...d, [field]: value } : d))
  }

  function toggleBreak(key: DayOfWeek) {
    setSchedule(prev => prev.map(d => d.day_of_week === key ? { ...d, has_break: !d.has_break } : d))
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    pickedServices.forEach(id => fd.append('service_ids', id))
    // Serializar incluyendo datos de descanso
    const scheduleData = schedule.map(d => ({
      day_of_week: d.day_of_week,
      is_working:  d.is_working,
      start_time:  d.start_time,
      end_time:    d.end_time,
      break_start: d.has_break ? d.break_start : null,
      break_end:   d.has_break ? d.break_end   : null,
    }))
    fd.set('schedule', JSON.stringify(scheduleData))

    startTransition(async () => {
      const r = member ? await updateStaff(member.id, fd) : await createStaff(fd)
      if (r?.error) toast.error(r.error)
      else { toast.success(member ? 'Empleado actualizado' : 'Empleado creado'); onClose() }
    })
  }

  return (
    <div className="surface" style={{ padding: '24px 26px' }}>
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <p style={{
            fontFamily: 'var(--font-display), Georgia, serif',
            fontSize: 18, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-.01em',
          }}>
            {member ? 'Editar empleado' : 'Nuevo empleado'}
          </p>
          <button type="button" onClick={onClose} className="btn-icon">
            <X style={{ width: 16, height: 16 }} />
          </button>
        </div>

        {/* Datos personales */}
        <div>
          <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 14 }}>
            Datos personales
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 14 }}>
            <div className="field" style={{ gridColumn: '1/-1' }}>
              <label className="field-label">Nombre completo *</label>
              <input name="full_name" placeholder="Ana Gonzalez" defaultValue={member?.full_name}
                required autoFocus className="field-input" />
            </div>
            <div className="field">
              <label className="field-label">Especialidad</label>
              <input name="speciality" placeholder="Colorista, Barbero..." defaultValue={member?.speciality ?? ''}
                className="field-input" />
            </div>
            <div className="field">
              <label className="field-label">Telefono</label>
              <input name="phone" type="tel" placeholder="555-0000" defaultValue={member?.phone ?? ''}
                className="field-input" />
            </div>
            <div className="field" style={{ gridColumn: '1/-1' }}>
              <label className="field-label">Email</label>
              <input name="email" type="email" placeholder="ana@negocio.com" defaultValue={member?.email ?? ''}
                className="field-input" />
            </div>
          </div>
        </div>

        {/* ── Horario de trabajo ─────────────────────────────── */}
        <div>
          <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 14 }}>
            Horario de trabajo
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {schedule.map(day => {
              const meta = DAYS.find(d => d.key === day.day_of_week)!
              return (
                <div key={day.day_of_week} style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '10px 14px',
                  borderRadius: 10,
                  background: day.is_working ? 'var(--gold-surface)' : 'var(--bg-elevated)',
                  border: `1px solid ${day.is_working ? 'var(--gold-border)' : 'var(--border-subtle)'}`,
                  transition: 'background .15s, border-color .15s',
                }}>
                  {/* Toggle día */}
                  <button
                    type="button"
                    onClick={() => toggleDay(day.day_of_week)}
                    style={{
                      width: 42, height: 24, borderRadius: 999,
                      background: day.is_working ? 'var(--gold)' : 'var(--border-default)',
                      border: 'none', cursor: 'pointer', flexShrink: 0,
                      position: 'relative', transition: 'background .2s',
                    }}
                  >
                    <span style={{
                      position: 'absolute',
                      top: 3, left: day.is_working ? 21 : 3,
                      width: 18, height: 18, borderRadius: '50%',
                      background: '#FFFFFF',
                      boxShadow: '0 1px 3px rgba(0,0,0,.2)',
                      transition: 'left .2s',
                    }} />
                  </button>

                  {/* Nombre del día */}
                  <span style={{
                    width: 36, fontSize: 12, fontWeight: 600,
                    color: day.is_working ? 'var(--gold)' : 'var(--text-muted)',
                    flexShrink: 0,
                  }}>
                    {meta.label.slice(0, 3)}
                  </span>

                  {/* Horario */}
                  {day.is_working ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <input
                          type="time" value={day.start_time}
                          onChange={e => updateTime(day.day_of_week, 'start_time', e.target.value)}
                          style={{
                            height: 32, padding: '0 10px', borderRadius: 7, border: 'none',
                            background: 'var(--bg-surface)', color: 'var(--text-primary)',
                            fontSize: 13, fontFamily: 'var(--font-mono), monospace',
                            boxShadow: 'var(--shadow-sm)', outline: 'none',
                          }}
                        />
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>→</span>
                        <input
                          type="time" value={day.end_time}
                          onChange={e => updateTime(day.day_of_week, 'end_time', e.target.value)}
                          style={{
                            height: 32, padding: '0 10px', borderRadius: 7, border: 'none',
                            background: 'var(--bg-surface)', color: 'var(--text-primary)',
                            fontSize: 13, fontFamily: 'var(--font-mono), monospace',
                            boxShadow: 'var(--shadow-sm)', outline: 'none',
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => toggleBreak(day.day_of_week)}
                          style={{
                            height: 28, padding: '0 10px', borderRadius: 7, border: 'none',
                            background: day.has_break ? 'var(--gold-surface)' : 'var(--bg-elevated)',
                            color: day.has_break ? 'var(--gold)' : 'var(--text-muted)',
                            fontSize: 11, fontWeight: 600, cursor: 'pointer',
                            boxShadow: day.has_break ? `0 0 0 1px var(--gold-border)` : 'var(--shadow-sm)',
                            transition: 'all .15s', whiteSpace: 'nowrap', flexShrink: 0,
                          }}
                        >
                          {day.has_break ? '✕ Descanso' : '+ Descanso'}
                        </button>
                      </div>
                      {day.has_break && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingLeft: 2 }}>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)', width: 64, flexShrink: 0 }}>Descanso:</span>
                          <input
                            type="time" value={day.break_start}
                            onChange={e => updateTime(day.day_of_week, 'break_start', e.target.value)}
                            style={{
                              height: 28, padding: '0 10px', borderRadius: 7, border: 'none',
                              background: 'var(--bg-surface)', color: 'var(--text-primary)',
                              fontSize: 13, fontFamily: 'var(--font-mono), monospace',
                              boxShadow: 'var(--shadow-sm)', outline: 'none',
                            }}
                          />
                          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>→</span>
                          <input
                            type="time" value={day.break_end}
                            onChange={e => updateTime(day.day_of_week, 'break_end', e.target.value)}
                            style={{
                              height: 28, padding: '0 10px', borderRadius: 7, border: 'none',
                              background: 'var(--bg-surface)', color: 'var(--text-primary)',
                              fontSize: 13, fontFamily: 'var(--font-mono), monospace',
                              boxShadow: 'var(--shadow-sm)', outline: 'none',
                            }}
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <span style={{ fontSize: 12, color: 'var(--text-faint)', fontStyle: 'italic' }}>Dia de descanso</span>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* Servicios */}
        {services.length > 0 && (
          <div>
            <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 14 }}>
              Servicios que realiza ({pickedServices.length} seleccionados)
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 8 }}>
              {services.map(s => {
                const sel = pickedServices.includes(s.id)
                return (
                  <button key={s.id} type="button" onClick={() => toggleService(s.id)}
                    style={{
                      textAlign: 'left', padding: '12px 14px',
                      borderRadius: 10, border: 'none', cursor: 'pointer',
                      fontFamily: 'inherit',
                      background: 'var(--bg-surface)',
                      boxShadow: sel ? `0 0 0 1.5px var(--gold), var(--shadow-sm)` : 'var(--shadow-sm)',
                      transition: 'box-shadow .15s',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: sel ? 'var(--gold)' : 'var(--text-primary)' }}>
                        {s.name}
                      </span>
                      {sel && <Check style={{ width: 13, height: 13, color: 'var(--gold)', flexShrink: 0 }} />}
                    </div>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {s.duration_minutes} min · ${Number(s.price).toLocaleString('es-MX')}
                    </p>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Acciones */}
        <div style={{ display: 'flex', gap: 10, paddingTop: 8 }}>
          <button type="button" onClick={onClose} className="btn btn-outline" style={{ flex: 1, justifyContent: 'center' }}>
            Cancelar
          </button>
          <button type="submit" disabled={isPending} className="btn btn-accent" style={{ flex: 1, justifyContent: 'center' }}>
            {isPending ? 'Guardando...' : (member ? 'Guardar cambios' : 'Crear empleado')}
          </button>
        </div>
      </form>
    </div>
  )
}
