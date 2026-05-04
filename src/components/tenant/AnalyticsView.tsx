'use client'

import { useMemo, useState } from 'react'
import { parseISO, format, startOfMonth, endOfMonth, eachDayOfInterval,
         subMonths, isSameMonth, getHours, isSameDay } from 'date-fns'
import { es } from 'date-fns/locale'
import { TrendingUp, TrendingDown, Users, Scissors, Clock, Star } from 'lucide-react'

type Appt   = { id: string; scheduled_at: string; status: string; service_id: string | null; staff_id: string | null; customer_id: string | null; source: string | null }
type Income = { id: string; amount: number; recorded_at: string; service_id: string | null; customer_id: string | null }
type Svc    = { id: string; name: string; price: number; duration_minutes: number }
type Staff  = { id: string; full_name: string; is_active: boolean }
type Cust   = { id: string; created_at: string }

interface Props {
  appointments:  Appt[]
  incomeRecords: Income[]
  services:      Svc[]
  staff:         Staff[]
  customers:     Cust[]
}

type Period = '7d' | '30d' | '3m' | '12m'

const PERIOD_LABELS: Record<Period, string> = {
  '7d':  'Ultimos 7 dias',
  '30d': 'Ultimos 30 dias',
  '3m':  'Ultimos 3 meses',
  '12m': 'Ultimo año',
}

function pctChange(curr: number, prev: number): number {
  if (prev === 0) return curr > 0 ? 100 : 0
  return Math.round(((curr - prev) / prev) * 100)
}

function fmt(n: number): string {
  return n >= 1000
    ? `$${(n / 1000).toFixed(1)}k`
    : `$${n.toLocaleString('es-MX', { maximumFractionDigits: 0 })}`
}

export function AnalyticsView({ appointments, incomeRecords, services, staff, customers }: Props) {
  const [period, setPeriod] = useState<Period>('30d')
  const now = new Date()

  /* ── Rango de tiempo ─────────────────────────────────────────── */
  const periodDays: Record<Period, number> = { '7d': 7, '30d': 30, '3m': 90, '12m': 365 }
  const days  = periodDays[period]
  const start = new Date(now.getTime() - days * 86400000)
  const prevStart = new Date(start.getTime() - days * 86400000)

  /* ── Filtros ─────────────────────────────────────────────────── */
  const currAppts  = useMemo(() => appointments.filter(a => new Date(a.scheduled_at) >= start), [appointments, start])
  const prevAppts  = useMemo(() => appointments.filter(a => new Date(a.scheduled_at) >= prevStart && new Date(a.scheduled_at) < start), [appointments, prevStart, start])
  const currIncome = useMemo(() => incomeRecords.filter(r => new Date(r.recorded_at) >= start), [incomeRecords, start])
  const prevIncome = useMemo(() => incomeRecords.filter(r => new Date(r.recorded_at) >= prevStart && new Date(r.recorded_at) < start), [incomeRecords, prevStart, start])

  const completedCurr = currAppts.filter(a => a.status === 'completada')
  const completedPrev = prevAppts.filter(a => a.status === 'completada')
  const totalRevCurr  = currIncome.reduce((s, r) => s + Number(r.amount), 0)
  const totalRevPrev  = prevIncome.reduce((s, r) => s + Number(r.amount), 0)
  const avgTicket     = completedCurr.length > 0 ? totalRevCurr / completedCurr.length : 0
  const avgTicketPrev = completedPrev.length > 0 ? totalRevPrev / completedPrev.length : 0

  /* ── Gráfica de ingresos diarios / semanales ─────────────────── */
  const chartBars = useMemo(() => {
    if (days <= 30) {
      // Barras diarias
      const result: { label: string; value: number }[] = []
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(now.getTime() - i * 86400000)
        const total = incomeRecords
          .filter(r => isSameDay(new Date(r.recorded_at), d))
          .reduce((s, r) => s + Number(r.amount), 0)
        result.push({ label: format(d, 'd MMM', { locale: es }), value: total })
      }
      return result
    } else {
      // Barras mensuales
      const months: { label: string; value: number }[] = []
      for (let i = Math.ceil(days / 30) - 1; i >= 0; i--) {
        const d = subMonths(now, i)
        const mStart = startOfMonth(d), mEnd = endOfMonth(d)
        const total = incomeRecords
          .filter(r => { const rd = new Date(r.recorded_at); return rd >= mStart && rd <= mEnd })
          .reduce((s, r) => s + Number(r.amount), 0)
        months.push({ label: format(d, 'MMM yy', { locale: es }), value: total })
      }
      return months
    }
  }, [incomeRecords, days, now])

  const maxBar = Math.max(...chartBars.map(b => b.value), 1)

  /* ── Horas pico ─────────────────────────────────────────────── */
  const hourMap = useMemo(() => {
    const h: Record<number, number> = {}
    currAppts.filter(a => a.status !== 'cancelada').forEach(a => {
      const hr = getHours(new Date(a.scheduled_at))
      h[hr] = (h[hr] ?? 0) + 1
    })
    return h
  }, [currAppts])

  const peakHours = Object.entries(hourMap)
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, 3)
    .map(([h, c]) => ({ hour: `${String(h).padStart(2,'0')}:00`, count: c as number }))

  /* ── Top servicios ───────────────────────────────────────────── */
  const topServices = useMemo(() => {
    const map: Record<string, { count: number; revenue: number }> = {}
    completedCurr.forEach(a => {
      if (!a.service_id) return
      if (!map[a.service_id]) map[a.service_id] = { count: 0, revenue: 0 }
      map[a.service_id].count++
    })
    currIncome.forEach(r => {
      if (!r.service_id) return
      if (!map[r.service_id]) map[r.service_id] = { count: 0, revenue: 0 }
      map[r.service_id].revenue += Number(r.amount)
    })
    return Object.entries(map)
      .map(([id, data]) => ({ svc: services.find(s => s.id === id), ...data }))
      .filter(x => x.svc)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5)
  }, [completedCurr, currIncome, services])

  /* ── Rendimiento de empleados ────────────────────────────────── */
  const staffPerf = useMemo(() => {
    return staff.map(s => {
      const appts    = completedCurr.filter(a => a.staff_id === s.id).length
      const revenue  = currIncome.filter(r => completedCurr.find(a => a.id === r.id && a.staff_id === s.id))
        .reduce((sum, r) => sum + Number(r.amount), 0)
      return { staff: s, appts, revenue }
    }).filter(x => x.appts > 0).sort((a, b) => b.appts - a.appts).slice(0, 5)
  }, [staff, completedCurr, currIncome])

  /* ── Retención de clientes ───────────────────────────────────── */
  const returning = useMemo(() => {
    const custIds = new Set(currAppts.filter(a => a.status === 'completada').map(a => a.customer_id).filter(Boolean))
    const withPrev = [...custIds].filter(id =>
      prevAppts.some(a => a.customer_id === id && a.status === 'completada')
    )
    return custIds.size > 0 ? Math.round((withPrev.length / custIds.size) * 100) : 0
  }, [currAppts, prevAppts])

  /* ── Fuente de citas ─────────────────────────────────────────── */
  const webAppts  = currAppts.filter(a => a.source === 'public').length
  const totalAp   = currAppts.length
  const webPct    = totalAp > 0 ? Math.round((webAppts / totalAp) * 100) : 0

  const Trend = ({ value }: { value: number }) => (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 3,
      fontSize: 11, fontWeight: 600,
      color: value >= 0 ? 'var(--ok)' : 'var(--bad)',
    }}>
      {value >= 0 ? <TrendingUp style={{ width: 11, height: 11 }} /> : <TrendingDown style={{ width: 11, height: 11 }} />}
      {value >= 0 ? '+' : ''}{value}%
    </span>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>

      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Analytics</h1>
          <p className="page-subtitle">Rendimiento y tendencias de tu negocio</p>
        </div>

        {/* Selector de periodo */}
        <div style={{ display: 'flex', gap: 4, padding: 4, background: 'var(--bg-surface)', borderRadius: 10, boxShadow: 'var(--shadow-sm)' }}>
          {(Object.keys(PERIOD_LABELS) as Period[]).map(p => (
            <button key={p} onClick={() => setPeriod(p)}
              style={{
                padding: '6px 14px', borderRadius: 7, border: 'none',
                cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, fontWeight: 500,
                background: period === p ? 'var(--gold)' : 'transparent',
                color: period === p ? 'var(--gold-fg)' : 'var(--text-muted)',
                transition: 'background .15s, color .15s',
              }}>
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* ── KPIs ─────────────────────────────────────────────── */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <p className="kpi-label">Ingresos</p>
          <p className="kpi-value" style={{ fontFamily: 'var(--font-mono), monospace', fontSize: 32 }}>{fmt(totalRevCurr)}</p>
          <p className="kpi-hint"><Trend value={pctChange(totalRevCurr, totalRevPrev)} /> vs periodo anterior</p>
        </div>
        <div className="kpi-card">
          <p className="kpi-label">Citas completadas</p>
          <p className="kpi-value">{completedCurr.length}</p>
          <p className="kpi-hint"><Trend value={pctChange(completedCurr.length, completedPrev.length)} /> vs periodo anterior</p>
        </div>
        <div className="kpi-card">
          <p className="kpi-label">Ticket promedio</p>
          <p className="kpi-value" style={{ fontFamily: 'var(--font-mono), monospace', fontSize: 32 }}>{fmt(avgTicket)}</p>
          <p className="kpi-hint"><Trend value={pctChange(avgTicket, avgTicketPrev)} /> vs periodo anterior</p>
        </div>
        <div className="kpi-card">
          <p className="kpi-label">Retencion</p>
          <p className="kpi-value">{returning}%</p>
          <p className="kpi-hint">Clientes que regresan</p>
        </div>
      </div>

      {/* ── Grafica de ingresos ───────────────────────────────── */}
      <div className="surface" style={{ padding: '22px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <div>
            <h2 style={{ fontFamily: 'var(--font-display), Georgia, serif', fontSize: 17, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-.01em' }}>
              Ingresos por periodo
            </h2>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3 }}>{PERIOD_LABELS[period]}</p>
          </div>
          <p style={{ fontFamily: 'var(--font-mono), monospace', fontSize: 22, fontWeight: 700, color: 'var(--gold)' }}>
            {fmt(totalRevCurr)}
          </p>
        </div>

        {/* Barras */}
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: days <= 30 ? 4 : 8, height: 160 }}>
          {chartBars.map((bar, i) => {
            const pct = maxBar > 0 ? (bar.value / maxBar) * 100 : 0
            const isToday = i === chartBars.length - 1
            return (
              <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, height: '100%', justifyContent: 'flex-end' }}>
                <div style={{
                  width: '100%', borderRadius: '4px 4px 0 0',
                  height: `${Math.max(pct, bar.value > 0 ? 4 : 0)}%`,
                  background: isToday ? 'var(--gold)' : 'var(--gold-surface-2)',
                  border: isToday ? 'none' : '1px solid var(--gold-border)',
                  transition: 'height .4s ease',
                  minHeight: bar.value > 0 ? 3 : 0,
                }} />
                {days <= 30 && (
                  <p style={{ fontSize: 8.5, color: 'var(--text-faint)', textAlign: 'center', whiteSpace: 'nowrap', transform: 'rotate(-45deg)', transformOrigin: 'center', marginTop: 4 }}>
                    {bar.label}
                  </p>
                )}
                {days > 30 && (
                  <p style={{ fontSize: 9.5, color: 'var(--text-muted)', textAlign: 'center', whiteSpace: 'nowrap' }}>
                    {bar.label}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* ── Grid inferior ────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }} className="analytics-grid">

        {/* Top servicios */}
        <div className="surface" style={{ padding: '20px 22px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 18 }}>
            <Scissors style={{ width: 14, height: 14, color: 'var(--gold)' }} />
            <h3 style={{ fontFamily: 'var(--font-display), Georgia, serif', fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>
              Servicios mas solicitados
            </h3>
          </div>
          {topServices.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Sin datos en este periodo</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {topServices.map(({ svc, count, revenue }, i) => {
                const maxRev = topServices[0]?.revenue ?? 1
                return (
                  <div key={svc!.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-faint)', width: 14 }}>{i + 1}</span>
                        <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>{svc!.name}</span>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'var(--font-mono), monospace' }}>{fmt(revenue)}</p>
                        <p style={{ fontSize: 10, color: 'var(--text-muted)' }}>{count} citas</p>
                      </div>
                    </div>
                    <div style={{ height: 3, background: 'var(--bg-elevated)', borderRadius: 999 }}>
                      <div style={{ height: '100%', width: `${(revenue / maxRev) * 100}%`, background: 'var(--gold)', borderRadius: 999, transition: 'width .4s ease' }} />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Rendimiento del equipo */}
        <div className="surface" style={{ padding: '20px 22px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 18 }}>
            <Star style={{ width: 14, height: 14, color: 'var(--gold)' }} />
            <h3 style={{ fontFamily: 'var(--font-display), Georgia, serif', fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>
              Rendimiento del equipo
            </h3>
          </div>
          {staffPerf.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Sin datos en este periodo</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {staffPerf.map(({ staff: s, appts }, i) => {
                const maxAppts = staffPerf[0]?.appts ?? 1
                return (
                  <div key={s.id}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-faint)', width: 14 }}>{i + 1}</span>
                        <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 130 }}>
                          {s.full_name}
                        </span>
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>{appts} citas</span>
                    </div>
                    <div style={{ height: 3, background: 'var(--bg-elevated)', borderRadius: 999 }}>
                      <div style={{ height: '100%', width: `${(appts / maxAppts) * 100}%`, background: 'var(--gold-surface-2)', border: '1px solid var(--gold-border)', borderRadius: 999 }} />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Horas pico */}
        <div className="surface" style={{ padding: '20px 22px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 18 }}>
            <Clock style={{ width: 14, height: 14, color: 'var(--gold)' }} />
            <h3 style={{ fontFamily: 'var(--font-display), Georgia, serif', fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>
              Horas mas concurridas
            </h3>
          </div>
          {peakHours.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Sin datos en este periodo</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {peakHours.map(({ hour, count }, i) => (
                <div key={hour} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-faint)', width: 14 }}>{i + 1}</span>
                  <span style={{ fontFamily: 'var(--font-mono), monospace', fontSize: 15, fontWeight: 700, color: 'var(--gold)', width: 50 }}>{hour}</span>
                  <div style={{ flex: 1, height: 6, background: 'var(--bg-elevated)', borderRadius: 999 }}>
                    <div style={{ height: '100%', width: `${(count / (peakHours[0]?.count ?? 1)) * 100}%`, background: 'var(--gold)', borderRadius: 999 }} />
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)', width: 50, textAlign: 'right' }}>{count} citas</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Fuente de reservas */}
        <div className="surface" style={{ padding: '20px 22px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 18 }}>
            <Users style={{ width: 14, height: 14, color: 'var(--gold)' }} />
            <h3 style={{ fontFamily: 'var(--font-display), Georgia, serif', fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>
              Origen de las citas
            </h3>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {[
              { label: 'Reservas web', value: webAppts, pct: webPct, color: 'var(--info)' },
              { label: 'Agendadas manualmente', value: totalAp - webAppts, pct: 100 - webPct, color: 'var(--gold)' },
            ].map(({ label, value, pct, color }) => (
              <div key={label}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{label}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{value} <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>({pct}%)</span></span>
                </div>
                <div style={{ height: 6, background: 'var(--bg-elevated)', borderRadius: 999 }}>
                  <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 999, opacity: .7 }} />
                </div>
              </div>
            ))}
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
              Total: {totalAp} citas en el periodo
            </p>
          </div>
        </div>
      </div>

      <style>{`
        @media (max-width: 768px) { .analytics-grid { grid-template-columns: 1fr !important; } }
      `}</style>
    </div>
  )
}
