'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@supabase/supabase-js'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'

type Tenant  = { id: string; name: string; brand_color: string; business_type: string }
type Entry   = { id: string; customer_name: string; phone: string | null; service_id: string | null; position: number; status: string; arrived_at: string }
type Service = { id: string; name: string; duration_minutes: number }

interface Props {
  tenant:         Tenant
  initialEntries: Entry[]
  services:       Service[]
}

function rgb(hex: string): [number, number, number] {
  const m = hex.replace('#', '').match(/^([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i)
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [198, 161, 91]
}
function a(hex: string, alpha: number) { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${alpha})` }
function fg(hex: string) {
  const [r, g, b] = rgb(hex).map(c => { const n = c / 255; return n <= .04 ? n / 12.92 : Math.pow((n + .055) / 1.055, 2.4) })
  return .2126 * r + .7152 * g + .0722 * b > .35 ? '#0a0a0a' : '#ffffff'
}

export function QueueDisplay({ tenant, initialEntries, services }: Props) {
  const [entries, setEntries] = useState<Entry[]>(initialEntries)
  const [now, setNow]         = useState(new Date())

  const ac  = tenant.brand_color || '#C6A15B'
  const fgc = fg(ac)

  /* ── Reloj ── */
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  /* ── Supabase Realtime ── */
  useEffect(() => {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    )

    const today = new Date().toISOString().slice(0, 10)

    async function fetchQueue() {
      const { data } = await supabase
        .from('queue_entries')
        .select('id, customer_name, phone, service_id, position, status, arrived_at')
        .eq('tenant_id', tenant.id)
        .gte('arrived_at', today)
        .in('status', ['esperando', 'en_atencion'])
        .order('position')
      if (data) setEntries(data)
    }

    const channel = supabase
      .channel(`queue-display-${tenant.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'queue_entries',
        filter: `tenant_id=eq.${tenant.id}`,
      }, () => { fetchQueue() })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [tenant.id])

  const attending = entries.filter(e => e.status === 'en_atencion')
  const waiting   = entries.filter(e => e.status === 'esperando').sort((a, b) => a.position - b.position)

  const timeStr = format(now, 'HH:mm:ss', { locale: es })
  const dateStr = format(now, "EEEE d 'de' MMMM yyyy", { locale: es })

  return (
    <div style={{
      minHeight: '100dvh', background: '#0A0A0A',
      display: 'flex', flexDirection: 'column',
      fontFamily: '"Inter", -apple-system, system-ui, sans-serif',
      WebkitFontSmoothing: 'antialiased',
      overflow: 'hidden',
    }}>

      {/* ── Header ── */}
      <header style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '28px 48px 24px',
        borderBottom: `2px solid ${a(ac, .25)}`,
        background: `linear-gradient(180deg, ${a(ac, .08)} 0%, transparent 100%)`,
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <div style={{
            width: 14, height: 14, borderRadius: '50%',
            background: ac, boxShadow: `0 0 16px ${a(ac, .7)}`,
            animation: 'pulse 2s ease-in-out infinite',
          }} />
          <div>
            <h1 style={{
              fontSize: 'clamp(22px, 3vw, 38px)', fontWeight: 800,
              color: '#FFFFFF', letterSpacing: '-.02em', lineHeight: 1,
            }}>
              {tenant.name}
            </h1>
            <p style={{ fontSize: 'clamp(11px, 1.2vw, 14px)', color: a(ac, .7), marginTop: 4, textTransform: 'uppercase', letterSpacing: '.1em' }}>
              {tenant.business_type}
            </p>
          </div>
        </div>

        <div style={{ textAlign: 'right' }}>
          <p style={{
            fontSize: 'clamp(32px, 5vw, 64px)', fontWeight: 800,
            color: '#FFFFFF', letterSpacing: '-.03em', lineHeight: 1,
            fontVariantNumeric: 'tabular-nums',
          }}>
            {timeStr}
          </p>
          <p style={{ fontSize: 'clamp(11px, 1.2vw, 14px)', color: 'rgba(255,255,255,.4)', marginTop: 4, textTransform: 'capitalize' }}>
            {dateStr}
          </p>
        </div>
      </header>

      {/* ── Body ── */}
      <div style={{ flex: 1, display: 'flex', gap: 0, overflow: 'hidden' }}>

        {/* ── En atención (izquierda 55%) ── */}
        <div style={{
          flex: '0 0 55%', padding: '40px 48px',
          borderRight: `1px solid rgba(255,255,255,.06)`,
          display: 'flex', flexDirection: 'column',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 28 }}>
            <div style={{
              width: 6, height: 32, borderRadius: 3, background: ac,
              boxShadow: `0 0 12px ${a(ac, .5)}`,
            }} />
            <p style={{
              fontSize: 'clamp(12px, 1.4vw, 16px)', fontWeight: 700,
              letterSpacing: '.18em', textTransform: 'uppercase',
              color: ac,
            }}>
              En atención ahora
            </p>
          </div>

          {attending.length === 0 ? (
            <div style={{
              flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexDirection: 'column', gap: 16,
            }}>
              <div style={{
                width: 72, height: 72, borderRadius: '50%',
                border: `2px solid rgba(255,255,255,.08)`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <span style={{ fontSize: 28, opacity: .3 }}>✦</span>
              </div>
              <p style={{ fontSize: 'clamp(14px, 1.6vw, 20px)', color: 'rgba(255,255,255,.2)' }}>
                Sin clientes en atención
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {attending.map((entry, i) => {
                const svc = services.find(s => s.id === entry.service_id)
                return (
                  <div key={entry.id} style={{
                    background: `linear-gradient(135deg, ${a(ac, .12)} 0%, ${a(ac, .04)} 100%)`,
                    border: `1.5px solid ${a(ac, .3)}`,
                    borderRadius: 20,
                    padding: 'clamp(20px, 3vw, 32px)',
                    position: 'relative', overflow: 'hidden',
                    animation: 'slideIn .4s ease-out',
                  }}>
                    <div style={{
                      position: 'absolute', top: -30, right: -30,
                      width: 120, height: 120, borderRadius: '50%',
                      background: `radial-gradient(circle, ${a(ac, .15)} 0%, transparent 70%)`,
                      pointerEvents: 'none',
                    }} />

                    <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                      <div style={{
                        width: 'clamp(48px, 6vw, 72px)', height: 'clamp(48px, 6vw, 72px)',
                        borderRadius: '50%', flexShrink: 0,
                        background: ac,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        boxShadow: `0 8px 24px ${a(ac, .4)}`,
                      }}>
                        <span style={{
                          fontSize: 'clamp(18px, 2.5vw, 32px)', fontWeight: 900,
                          color: fgc,
                        }}>
                          {entry.customer_name[0].toUpperCase()}
                        </span>
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{
                          fontSize: 'clamp(18px, 2.8vw, 40px)', fontWeight: 800,
                          color: '#FFFFFF', letterSpacing: '-.02em', lineHeight: 1.1,
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        }}>
                          {entry.customer_name}
                        </p>
                        {svc && (
                          <p style={{
                            fontSize: 'clamp(13px, 1.6vw, 20px)',
                            color: a(ac, .8), marginTop: 4, fontWeight: 500,
                          }}>
                            {svc.name}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* ── En espera (derecha 45%) ── */}
        <div style={{
          flex: '0 0 45%', padding: '40px 40px 40px 36px',
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{
                width: 6, height: 28, borderRadius: 3,
                background: 'rgba(255,255,255,.15)',
              }} />
              <p style={{
                fontSize: 'clamp(12px, 1.4vw, 16px)', fontWeight: 700,
                letterSpacing: '.18em', textTransform: 'uppercase',
                color: 'rgba(255,255,255,.4)',
              }}>
                En espera
              </p>
            </div>
            {waiting.length > 0 && (
              <div style={{
                padding: '4px 14px', borderRadius: 999,
                background: 'rgba(255,255,255,.06)',
                border: '1px solid rgba(255,255,255,.1)',
              }}>
                <span style={{ fontSize: 'clamp(12px, 1.4vw, 16px)', fontWeight: 700, color: 'rgba(255,255,255,.5)' }}>
                  {waiting.length} {waiting.length === 1 ? 'persona' : 'personas'}
                </span>
              </div>
            )}
          </div>

          {waiting.length === 0 ? (
            <div style={{
              flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexDirection: 'column', gap: 12,
            }}>
              <p style={{ fontSize: 'clamp(14px, 1.6vw, 20px)', color: 'rgba(255,255,255,.15)' }}>
                La fila está vacía
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto' }}>
              {waiting.map((entry, i) => {
                const svc     = services.find(s => s.id === entry.service_id)
                const isNext  = i === 0
                const arrived = new Date(entry.arrived_at)
                const arrTime = format(arrived, 'HH:mm')
                return (
                  <div key={entry.id} style={{
                    display: 'flex', alignItems: 'center', gap: 16,
                    padding: 'clamp(12px, 1.5vw, 20px) clamp(14px, 1.8vw, 22px)',
                    borderRadius: 14,
                    background: isNext ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.03)',
                    border: `1px solid ${isNext ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.05)'}`,
                    transition: 'all .3s ease',
                    animation: 'slideIn .4s ease-out',
                  }}>
                    <div style={{
                      width: 'clamp(32px, 4vw, 48px)', height: 'clamp(32px, 4vw, 48px)',
                      borderRadius: '50%', flexShrink: 0,
                      background: isNext ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.06)',
                      border: `1.5px solid ${isNext ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.08)'}`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <span style={{
                        fontSize: 'clamp(12px, 1.5vw, 18px)', fontWeight: 800,
                        color: isNext ? '#FFFFFF' : 'rgba(255,255,255,.4)',
                      }}>
                        {entry.position}
                      </span>
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{
                        fontSize: 'clamp(14px, 1.8vw, 22px)', fontWeight: isNext ? 700 : 500,
                        color: isNext ? '#FFFFFF' : 'rgba(255,255,255,.6)',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        lineHeight: 1.2,
                      }}>
                        {entry.customer_name}
                      </p>
                      {svc && (
                        <p style={{
                          fontSize: 'clamp(11px, 1.2vw, 14px)',
                          color: 'rgba(255,255,255,.3)',
                          marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        }}>
                          {svc.name}
                        </p>
                      )}
                    </div>

                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <p style={{
                        fontSize: 'clamp(12px, 1.3vw, 16px)',
                        color: 'rgba(255,255,255,.25)',
                        fontVariantNumeric: 'tabular-nums',
                      }}>
                        {arrTime}
                      </p>
                      {isNext && (
                        <p style={{
                          fontSize: 'clamp(10px, 1vw, 12px)',
                          color: a(ac, .7), fontWeight: 700, marginTop: 2,
                          textTransform: 'uppercase', letterSpacing: '.08em',
                        }}>
                          Siguiente
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Footer ── */}
      <footer style={{
        padding: '16px 48px',
        borderTop: `1px solid rgba(255,255,255,.04)`,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{
            width: 7, height: 7, borderRadius: '50%',
            background: '#22C55E',
            boxShadow: '0 0 8px rgba(34,197,94,.6)',
          }} />
          <span style={{ fontSize: 11, color: 'rgba(255,255,255,.25)', letterSpacing: '.06em' }}>
            EN VIVO
          </span>
        </div>
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,.15)' }}>
          {attending.length} en atención · {waiting.length} en espera
        </span>
      </footer>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: .6; transform: scale(.85); }
        }
        @keyframes slideIn {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 0; }
      `}</style>
    </div>
  )
}
