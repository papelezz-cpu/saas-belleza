'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { Bell, Clock, MessageSquare, Mail, CheckCircle2, XCircle, Copy, Settings } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

type ReminderConfig = {
  id: string; tenant_id: string; is_active: boolean
  hours_before: number; channel: string; subject: string; message: string
} | null

type ReminderLog = {
  id: string; appointment_id: string | null; channel: string
  recipient: string; status: string; sent_at: string
}

type Appt = { id: string; scheduled_at: string; customer_id: string | null; service_id: string | null }
type Customer = { id: string; full_name: string; phone: string | null; email: string | null }
type Service  = { id: string; name: string }

interface Props {
  tenantId:  string
  config:    ReminderConfig
  logs:      ReminderLog[]
  upcoming:  Appt[]
  customers: Customer[]
  services:  Service[]
}

const CHANNELS = [
  { value: 'email',    label: 'Email', icon: Mail },
  { value: 'whatsapp', label: 'WhatsApp', icon: MessageSquare },
  { value: 'ambos',    label: 'Ambos', icon: Bell },
]

const DEFAULT_MSG = 'Hola {{nombre}}, te recordamos tu cita de {{servicio}} el {{fecha}} a las {{hora}} en {{negocio}}. Si necesitas cancelar, comunicate con nosotros.'

export function RecordatoriosView({ tenantId, config, logs, upcoming, customers, services }: Props) {
  const [isPending, startTransition] = useTransition()
  const [tab, setTab]      = useState<'config' | 'pendientes' | 'historial'>('pendientes')
  const [editConfig, setEditConfig] = useState(false)
  const router = useRouter()

  // Estado del formulario de config
  const [hoursB,   setHoursB]   = useState(config?.hours_before ?? 24)
  const [channel,  setChannel]  = useState(config?.channel ?? 'email')
  const [subject,  setSubject]  = useState(config?.subject ?? 'Recordatorio de tu cita')
  const [message,  setMessage]  = useState(config?.message ?? DEFAULT_MSG)
  const [isActive, setIsActive] = useState(config?.is_active ?? true)

  /* ── Guardar configuracion ────────────────────────────────── */
  async function saveConfig() {
    startTransition(async () => {
      const sb = createClient()
      const payload = { tenant_id: tenantId, is_active: isActive, hours_before: hoursB, channel, subject, message, updated_at: new Date().toISOString() }
      const { error } = config?.id
        ? await sb.from('reminder_configs').update(payload).eq('id', config.id)
        : await sb.from('reminder_configs').insert(payload)
      if (error) toast.error('No se pudo guardar la configuracion')
      else { toast.success('Configuracion guardada'); setEditConfig(false); router.refresh() }
    })
  }

  /* ── Generar mensaje de WhatsApp para una cita ────────────── */
  function buildWhatsAppMsg(appt: Appt): string {
    const cust = customers.find(c => c.id === appt.customer_id)
    const svc  = services.find(s => s.id === appt.service_id)
    const dt   = parseISO(appt.scheduled_at)
    const msg  = (config?.message ?? DEFAULT_MSG)
      .replace('{{nombre}}',   cust?.full_name ?? 'Cliente')
      .replace('{{servicio}}', svc?.name ?? 'servicio')
      .replace('{{fecha}}',    format(dt, "EEEE d 'de' MMMM", { locale: es }))
      .replace('{{hora}}',     format(dt, 'HH:mm'))
      .replace('{{negocio}}',  'nuestro salon')
    return encodeURIComponent(msg)
  }

  function copyMessage(appt: Appt) {
    const cust = customers.find(c => c.id === appt.customer_id)
    const svc  = services.find(s => s.id === appt.service_id)
    const dt   = parseISO(appt.scheduled_at)
    const msg  = (config?.message ?? DEFAULT_MSG)
      .replace('{{nombre}}',   cust?.full_name ?? 'Cliente')
      .replace('{{servicio}}', svc?.name ?? 'servicio')
      .replace('{{fecha}}',    format(dt, "EEEE d 'de' MMMM", { locale: es }))
      .replace('{{hora}}',     format(dt, 'HH:mm'))
      .replace('{{negocio}}',  'nuestro salon')
    navigator.clipboard.writeText(msg)
    toast.success('Mensaje copiado al portapapeles')
  }

  const TabBtn = ({ id, label }: { id: typeof tab; label: string }) => (
    <button onClick={() => setTab(id)} style={{
      padding: '8px 18px', borderRadius: 8, border: 'none', cursor: 'pointer',
      fontFamily: 'inherit', fontSize: 13, fontWeight: 500,
      background: tab === id ? 'var(--gold)' : 'transparent',
      color: tab === id ? 'var(--gold-fg)' : 'var(--text-muted)',
      transition: 'background .15s, color .15s',
    }}>
      {label}
    </button>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Recordatorios de citas</h1>
          <p className="page-subtitle">Configura y gestiona los recordatorios que se envian a tus clientes antes de su cita</p>
        </div>
        {/* Estado del modulo */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '8px 14px', borderRadius: 10, border: '1px solid var(--border-default)',
          background: 'var(--bg-surface)', boxShadow: 'var(--shadow-sm)',
        }}>
          <div style={{ width: 8, height: 8, borderRadius: '50%', background: isActive ? 'var(--ok)' : 'var(--text-muted)' }} />
          <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>
            {isActive ? 'Recordatorios activos' : 'Recordatorios pausados'}
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 4, padding: 4, background: 'var(--bg-surface)', borderRadius: 10, boxShadow: 'var(--shadow-sm)', width: 'fit-content' }}>
        <TabBtn id="pendientes"  label={`Proximas citas (${upcoming.length})`} />
        <TabBtn id="historial"   label={`Historial (${logs.length})`} />
        <TabBtn id="config"      label="Configuracion" />
      </div>

      {/* ── Tab: Proximas citas ────────────────────────────── */}
      {tab === 'pendientes' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{
            display: 'flex', alignItems: 'flex-start', gap: 12,
            padding: '14px 18px', borderRadius: 12,
            background: 'var(--info-bg)', border: '1px solid var(--info-border)',
          }}>
            <Clock style={{ width: 15, height: 15, color: 'var(--info)', flexShrink: 0, marginTop: 1 }} />
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Citas en las proximas 48 horas que aun no han recibido recordatorio.
              Puedes copiar el mensaje o abrirlo directamente en WhatsApp.
            </p>
          </div>

          {upcoming.length === 0 ? (
            <div className="surface">
              <div className="empty-state" style={{ paddingTop: 40, paddingBottom: 40 }}>
                <Bell className="empty-icon" style={{ width: 36, height: 36 }} />
                <p className="empty-title">Sin citas proximas</p>
                <p className="empty-hint">No hay citas en las proximas 48 horas que necesiten recordatorio</p>
              </div>
            </div>
          ) : (
            <div className="surface" style={{ overflow: 'hidden' }}>
              {upcoming.map((appt, i) => {
                const cust = customers.find(c => c.id === appt.customer_id)
                const svc  = services.find(s => s.id === appt.service_id)
                const dt   = parseISO(appt.scheduled_at)
                const phone = cust?.phone?.replace(/\D/g, '')
                return (
                  <div key={appt.id} style={{
                    display: 'flex', alignItems: 'center', gap: 16,
                    padding: '14px 20px',
                    borderBottom: i < upcoming.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                  }}
                  className="hover-surface">
                    {/* Hora */}
                    <div style={{ textAlign: 'right', flexShrink: 0, width: 52 }}>
                      <p style={{ fontFamily: 'var(--font-mono), monospace', fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
                        {format(dt, 'HH:mm')}
                      </p>
                      <p style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                        {format(dt, 'd MMM', { locale: es })}
                      </p>
                    </div>

                    <div style={{ width: 2, height: 32, background: 'var(--gold-border)', borderRadius: 999, flexShrink: 0 }} />

                    {/* Info */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {cust?.full_name ?? 'Cliente sin nombre'}
                      </p>
                      <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                        {svc?.name ?? 'Servicio'} {cust?.phone && `· ${cust.phone}`}
                      </p>
                    </div>

                    {/* Acciones */}
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      <button onClick={() => copyMessage(appt)}
                        title="Copiar mensaje"
                        className="btn btn-ghost btn-sm" style={{ gap: 5 }}>
                        <Copy style={{ width: 12, height: 12 }} /> Copiar
                      </button>
                      {phone && (
                        <a
                          href={`https://wa.me/52${phone}?text=${buildWhatsAppMsg(appt)}`}
                          target="_blank" rel="noopener noreferrer"
                          className="btn btn-accent btn-sm"
                          style={{ gap: 5, textDecoration: 'none' }}>
                          <MessageSquare style={{ width: 12, height: 12 }} /> WhatsApp
                        </a>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Tab: Historial ────────────────────────────────── */}
      {tab === 'historial' && (
        <div>
          {logs.length === 0 ? (
            <div className="surface">
              <div className="empty-state" style={{ paddingTop: 40, paddingBottom: 40 }}>
                <Bell className="empty-icon" style={{ width: 36, height: 36 }} />
                <p className="empty-title">Sin historial de recordatorios</p>
                <p className="empty-hint">Los recordatorios enviados apareceran aqui</p>
              </div>
            </div>
          ) : (
            <div className="surface" style={{ overflow: 'hidden' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Enviado</th>
                    <th>Destinatario</th>
                    <th>Canal</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map(log => (
                    <tr key={log.id}>
                      <td style={{ fontFamily: 'var(--font-mono), monospace', fontSize: 12 }}>
                        {format(parseISO(log.sent_at), "d MMM · HH:mm", { locale: es })}
                      </td>
                      <td style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{log.recipient}</td>
                      <td>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {log.channel === 'email' ? '📧 Email' : log.channel === 'whatsapp' ? '💬 WhatsApp' : log.channel}
                        </span>
                      </td>
                      <td>
                        <span className={`badge ${log.status === 'enviado' ? 'badge-done' : log.status === 'pendiente' ? 'badge-pending' : 'badge-cancelled'}`}>
                          {log.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Tab: Configuracion ────────────────────────────── */}
      {tab === 'config' && (
        <div className="surface" style={{ padding: '24px 26px', maxWidth: 600 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
            <h2 style={{ fontFamily: 'var(--font-display), Georgia, serif', fontSize: 18, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-.01em' }}>
              Configuracion de recordatorios
            </h2>
            {/* Toggle activo */}
            <button type="button" onClick={() => setIsActive(v => !v)} style={{
              display: 'flex', alignItems: 'center', gap: 7,
              padding: '7px 14px', borderRadius: 8,
              border: 'none', cursor: 'pointer', fontFamily: 'inherit',
              fontSize: 12, fontWeight: 600,
              background: isActive ? 'var(--ok-bg)' : 'var(--bad-bg)',
              color: isActive ? 'var(--ok)' : 'var(--bad)',
              transition: 'background .15s',
            }}>
              <div style={{ width: 7, height: 7, borderRadius: '50%', background: 'currentColor' }} />
              {isActive ? 'Activos' : 'Pausados'}
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Horas antes */}
            <div className="field">
              <label className="field-label">Enviar recordatorio</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <select value={hoursB} onChange={e => setHoursB(Number(e.target.value))}
                  className="field-input" style={{ maxWidth: 160, cursor: 'pointer' }}>
                  {[1, 2, 4, 6, 12, 24, 48].map(h => (
                    <option key={h} value={h}>{h} hora{h !== 1 ? 's' : ''} antes</option>
                  ))}
                </select>
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>de la cita</span>
              </div>
            </div>

            {/* Canal */}
            <div className="field">
              <label className="field-label">Canal de envio</label>
              <div style={{ display: 'flex', gap: 8 }}>
                {CHANNELS.map(ch => (
                  <button key={ch.value} type="button" onClick={() => setChannel(ch.value)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 7,
                      padding: '9px 16px', borderRadius: 9, border: 'none',
                      cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 500,
                      background: channel === ch.value ? 'var(--gold)' : 'var(--bg-elevated)',
                      color: channel === ch.value ? 'var(--gold-fg)' : 'var(--text-secondary)',
                      boxShadow: channel === ch.value ? 'var(--shadow-accent)' : 'none',
                      transition: 'background .15s, color .15s',
                    }}>
                    <ch.icon style={{ width: 13, height: 13 }} />
                    {ch.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Asunto (solo email) */}
            {(channel === 'email' || channel === 'ambos') && (
              <div className="field">
                <label className="field-label">Asunto del email</label>
                <input type="text" value={subject} onChange={e => setSubject(e.target.value)} className="field-input" />
              </div>
            )}

            {/* Plantilla del mensaje */}
            <div className="field">
              <label className="field-label">Plantilla del mensaje</label>
              <textarea
                value={message}
                onChange={e => setMessage(e.target.value)}
                rows={4}
                className="field-input"
                style={{ height: 'auto', padding: '12px 14px', resize: 'vertical', lineHeight: 1.6 }}
              />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                {['{{nombre}}', '{{servicio}}', '{{fecha}}', '{{hora}}', '{{negocio}}'].map(v => (
                  <span key={v} onClick={() => setMessage(m => m + ' ' + v)} style={{
                    fontSize: 10, padding: '3px 8px', borderRadius: 5,
                    background: 'var(--bg-elevated)', color: 'var(--gold)',
                    fontFamily: 'var(--font-mono), monospace', cursor: 'pointer',
                    border: '1px solid var(--gold-border)',
                  }}>
                    {v}
                  </span>
                ))}
              </div>
              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                Haz clic en las variables para insertarlas en el mensaje
              </p>
            </div>

            <button onClick={saveConfig} disabled={isPending} className="btn btn-accent" style={{ alignSelf: 'flex-start' }}>
              {isPending ? 'Guardando...' : 'Guardar configuracion'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
