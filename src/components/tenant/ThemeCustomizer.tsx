'use client'

import { useState, useEffect, useRef } from 'react'
import { useTheme } from '@/components/ThemeProvider'
import { THEMES } from '@/lib/themes'
import type { Theme } from '@/lib/themes'
import { Check, Scissors, Home, Calendar, Users, Wallet, Settings } from 'lucide-react'

/* â”€â”€ Paletas de color por tema â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
const ACCENT_PRESETS: Record<Theme, string[]> = {
  barbershop: ['#C6A15B', '#B8966A', '#E8C97E', '#9B7B3F', '#D4956A', '#8FA68F'],
  beauty:     ['#C9968A', '#E8A598', '#B87878', '#D4A5B5', '#C87E7E', '#D4B0A0'],
  tech:       ['#4F46E5', '#7C3AED', '#0EA5E9', '#059669', '#DC2626', '#D97706'],
}

const THEME_META: Record<Theme, { name: string; desc: string; icon: string }> = {
  barbershop: { name: 'Barbershop Luxury', desc: 'Negro profundo y dorado', icon: 'âœ¦' },
  beauty:     { name: 'Beauty Salon',      desc: 'Beige calido y rosa',     icon: 'âœ¿' },
  tech:       { name: 'Tech Minimal',      desc: 'Blanco limpio y indigo',  icon: 'â—ˆ' },
}

/* â”€â”€ Mini preview â€” muestra el design system en tiempo real â”€â”€ */
function LivePreview() {
  return (
    <div style={{
      width: '100%', height: '100%', minHeight: 420,
      display: 'flex', borderRadius: 14, overflow: 'hidden',
      boxShadow: '0 20px 60px rgba(0,0,0,.35)',
      border: '1px solid var(--border-subtle)',
    }}>

      {/* Sidebar */}
      <div style={{
        width: 140, flexShrink: 0,
        background: 'var(--sidebar-bg)',
        borderRight: '1px solid var(--sidebar-border)',
        display: 'flex', flexDirection: 'column',
        padding: '16px 10px',
        gap: 4,
      }}>
        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 4px 14px' }}>
          <div style={{
            width: 22, height: 22, borderRadius: 6, flexShrink: 0,
            background: 'var(--accent-subtle-2)',
            border: '1px solid var(--border-strong)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Scissors style={{ width: 10, height: 10, color: 'var(--accent)' }} />
          </div>
          <div>
            <div style={{ width: 48, height: 7, borderRadius: 3, background: 'var(--sidebar-text-active)', opacity: .8 }} />
            <div style={{ width: 32, height: 5, borderRadius: 3, background: 'var(--accent)', opacity: .5, marginTop: 3 }} />
          </div>
        </div>

        {/* Nav items */}
        {[
          { icon: Home,     label: 'Inicio',   active: false },
          { icon: Calendar, label: 'Agenda',   active: true  },
          { icon: Users,    label: 'Clientes', active: false },
          { icon: Wallet,   label: 'Ingresos', active: false },
          { icon: Settings, label: 'Config',   active: false },
        ].map(({ icon: Icon, label, active }) => (
          <div
            key={label}
            style={{
              position: 'relative',
              display: 'flex', alignItems: 'center', gap: 7,
              padding: '7px 8px',
              borderRadius: 6,
              fontSize: 11,
              fontWeight: active ? 500 : 400,
              color: active ? 'var(--sidebar-text-active)' : 'var(--sidebar-text)',
              letterSpacing: '.01em',
            }}
          >
            {active && (
              <span style={{
                position: 'absolute', left: 0, top: '20%', bottom: '20%',
                width: 2, borderRadius: 999,
                background: 'var(--sidebar-active-accent)',
              }} />
            )}
            <Icon style={{ width: 11, height: 11, color: active ? 'var(--accent)' : 'var(--sidebar-text)', opacity: active ? 1 : .6 }} />
            {label}
          </div>
        ))}
      </div>

      {/* Main content */}
      <div style={{
        flex: 1, background: 'var(--bg-primary)',
        padding: 18, overflow: 'hidden',
        display: 'flex', flexDirection: 'column', gap: 14,
      }}>
        {/* Header */}
        <div style={{
          height: 36, background: 'var(--header-bg)',
          borderRadius: 8, border: '1px solid var(--header-border)',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '0 12px',
          backdropFilter: 'blur(8px)',
        }}>
          <div style={{ fontFamily: 'var(--font-display), Georgia, serif', fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-.01em', opacity: .9 }}>
            Agenda
          </div>
          <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
            {/* Theme dots */}
            <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent)', opacity: .5 }} />
            <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent)', opacity: .7 }} />
            {/* Avatar */}
            <div style={{
              width: 20, height: 20, borderRadius: '50%',
              background: 'var(--accent-subtle-2)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 8, fontWeight: 700, color: 'var(--accent)',
            }}>
              MG
            </div>
          </div>
        </div>

        {/* Greeting */}
        <div>
          <div style={{ width: 80, height: 5, borderRadius: 3, background: 'var(--accent)', opacity: .4, marginBottom: 8 }} />
          <div style={{ fontFamily: 'var(--font-display), Georgia, serif', fontSize: 16, fontWeight: 600, color: 'var(--text-primary)', letterSpacing: '-.02em' }}>
            Buenos dias.
          </div>
        </div>

        {/* KPI cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {[
            { label: 'Citas hoy', value: '12' },
            { label: 'Pendientes', value: '3' },
            { label: 'Ingresos', value: '$4.2k' },
          ].map(({ label, value }) => (
            <div key={label} style={{
              background: 'var(--bg-surface)',
              borderRadius: 10,
              padding: '12px 12px',
              boxShadow: 'var(--shadow-sm)',
            }}>
              <p style={{ fontSize: 8, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 8 }}>
                {label}
              </p>
              <p style={{ fontFamily: 'var(--font-display), Georgia, serif', fontSize: 20, fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '-.02em', lineHeight: 1 }}>
                {value}
              </p>
            </div>
          ))}
        </div>

        {/* Appointment rows */}
        <div style={{
          background: 'var(--bg-surface)',
          borderRadius: 10,
          boxShadow: 'var(--shadow-sm)',
          overflow: 'hidden',
        }}>
          {/* Card header */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '10px 14px',
            borderBottom: '1px solid var(--border-subtle)',
          }}>
            <p style={{ fontFamily: 'var(--font-display), Georgia, serif', fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>
              Agenda de hoy
            </p>
            <p style={{ fontSize: 9, color: 'var(--accent)', fontWeight: 500 }}>Ver agenda</p>
          </div>

          {[
            { time: '09:00', name: 'Carlos M.',  service: 'Corte',          status: 'Confirmada', dot: 'var(--accent)'  },
            { time: '10:30', name: 'Luis R.',    service: 'Barba',           status: 'Pendiente',  dot: 'var(--warn)'   },
            { time: '12:00', name: 'Ana G.',     service: 'Tratamiento',     status: 'Completada', dot: 'var(--ok)'     },
          ].map((row, i) => (
            <div key={i} style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '9px 14px',
              borderBottom: i < 2 ? '1px solid var(--border-subtle)' : 'none',
            }}>
              <p style={{ fontFamily: 'var(--font-jetbrains), monospace', fontSize: 9.5, color: 'var(--text-primary)', width: 36, flexShrink: 0 }}>
                {row.time}
              </p>
              <div style={{ width: 3, height: 3, borderRadius: '50%', background: row.dot, flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontSize: 10.5, fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {row.name}
                </p>
                <p style={{ fontSize: 9, color: 'var(--text-muted)' }}>{row.service}</p>
              </div>
              <div style={{
                fontSize: 9, fontWeight: 600, padding: '2px 7px',
                borderRadius: 999,
                color: row.dot,
                background: `${row.dot}18`,
                flexShrink: 0,
              }}>
                {row.status}
              </div>
            </div>
          ))}
        </div>

        {/* CTA button */}
        <button style={{
          display: 'flex', alignItems: 'center', gap: 6,
          height: 30, padding: '0 14px',
          borderRadius: 7, border: 'none', cursor: 'default',
          background: 'var(--accent)', color: 'var(--accent-fg)',
          fontSize: 11, fontWeight: 600, width: 'fit-content',
          boxShadow: 'var(--shadow-accent)',
          letterSpacing: '.01em',
        }}>
          + Nueva cita
        </button>
      </div>
    </div>
  )
}

/* â”€â”€ Panel principal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
export function ThemeCustomizer() {
  const { theme, accent, setTheme, setAccent, applyAccent } = useTheme()
  const [localTheme,  setLocalTheme]  = useState<Theme>(theme)
  const [localAccent, setLocalAccent] = useState<string | null>(accent)
  const [saved, setSaved] = useState(false)
  const colorInputRef = useRef<HTMLInputElement>(null)

  // Sync with global theme state
  useEffect(() => { setLocalTheme(theme) }, [theme])
  useEffect(() => { setLocalAccent(accent) }, [accent])

  // Preview updates in real time
  function handleThemeChange(t: Theme) {
    setLocalTheme(t)
    setTheme(t)           // applies immediately â†’ live preview updates
    setLocalAccent(null)
    applyAccent(null)     // reset custom accent when theme changes
  }

  function handleAccentChange(hex: string) {
    setLocalAccent(hex)
    applyAccent(hex)      // preview updates in real time
  }

  function handleSave() {
    setAccent(localAccent)   // persist to localStorage
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const presets = ACCENT_PRESETS[localTheme]

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '340px 1fr', gap: 24, alignItems: 'start' }}
      className="theme-customizer-grid">

      {/* â”€â”€ Left: Controls â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

        {/* Theme selector */}
        <div>
          <p style={{
            fontSize: 10, fontWeight: 700, letterSpacing: '.14em',
            textTransform: 'uppercase', color: 'var(--text-muted)',
            marginBottom: 14,
          }}>
            Tema base
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(Object.keys(THEMES) as Theme[]).map(t => {
              const active = localTheme === t
              const meta   = THEME_META[t]
              const colors = THEMES[t].colors
              return (
                <button
                  key={t}
                  onClick={() => handleThemeChange(t)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 14,
                    padding: '14px 16px',
                    borderRadius: 12,
                    border: 'none', cursor: 'pointer',
                    background: active ? 'var(--accent-subtle-2)' : 'var(--bg-surface)',
                    boxShadow: active ? 'var(--shadow-md), 0 0 0 1.5px var(--accent)' : 'var(--shadow-sm)',
                    transition: 'box-shadow .2s, background .2s',
                    textAlign: 'left',
                    fontFamily: 'inherit',
                    position: 'relative',
                  }}
                >
                  {/* Color palette */}
                  <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
                    {colors.map((c, i) => (
                      <div key={i} style={{
                        width: 18, height: 32, borderRadius: 5,
                        background: c,
                        border: '1px solid rgba(128,128,128,.12)',
                        boxShadow: '0 1px 4px rgba(0,0,0,.15)',
                      }} />
                    ))}
                  </div>

                  {/* Labels */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{
                      fontSize: 13, fontWeight: 600,
                      color: 'var(--text-primary)',
                      letterSpacing: '-.01em', marginBottom: 3,
                    }}>
                      {meta.name}
                    </p>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', letterSpacing: '.01em' }}>
                      {meta.desc}
                    </p>
                  </div>

                  {/* Check */}
                  {active && (
                    <div style={{
                      width: 20, height: 20, borderRadius: '50%', flexShrink: 0,
                      background: 'var(--accent)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <Check style={{ width: 11, height: 11, color: 'var(--accent-fg)' }} />
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Accent color */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
              Color de acento
            </p>
            {localAccent && (
              <button
                onClick={() => handleAccentChange(presets[0])}
                style={{
                  fontSize: 10, color: 'var(--text-muted)', background: 'none',
                  border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                  letterSpacing: '.05em',
                }}
              >
                Restablecer
              </button>
            )}
          </div>

          {/* Preset swatches */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
            {presets.map(hex => {
              const isSelected = (localAccent ?? presets[0]) === hex
              return (
                <button
                  key={hex}
                  onClick={() => handleAccentChange(hex)}
                  title={hex}
                  style={{
                    width: 36, height: 36, borderRadius: 10, flexShrink: 0,
                    background: hex, border: 'none', cursor: 'pointer',
                    transition: 'transform .15s, box-shadow .15s',
                    boxShadow: isSelected
                      ? `0 0 0 2px var(--bg-surface), 0 0 0 4px ${hex}, 0 4px 12px ${hex}44`
                      : '0 2px 6px rgba(0,0,0,.2)',
                    transform: isSelected ? 'scale(1.08)' : 'scale(1)',
                  }}
                />
              )
            })}

            {/* Custom color picker */}
            <div style={{ position: 'relative' }}>
              <button
                onClick={() => colorInputRef.current?.click()}
                title="Color personalizado"
                style={{
                  width: 36, height: 36, borderRadius: 10,
                  border: '2px dashed var(--border-strong)',
                  background: localAccent && !presets.includes(localAccent) ? localAccent : 'transparent',
                  cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 16, color: 'var(--text-muted)',
                  transition: 'border-color .15s',
                  boxShadow: localAccent && !presets.includes(localAccent)
                    ? `0 0 0 2px var(--bg-surface), 0 0 0 4px ${localAccent}`
                    : 'none',
                }}
              >
                {(!localAccent || presets.includes(localAccent ?? '')) && 'ï¼‹'}
              </button>
              <input
                ref={colorInputRef}
                type="color"
                defaultValue={localAccent ?? presets[0]}
                onChange={e => handleAccentChange(e.target.value)}
                style={{ position: 'absolute', opacity: 0, width: 0, height: 0, pointerEvents: 'none' }}
              />
            </div>
          </div>

          {/* Selected color display */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '10px 14px',
            background: 'var(--bg-surface)',
            borderRadius: 10,
            boxShadow: 'var(--shadow-sm)',
          }}>
            <div style={{
              width: 24, height: 24, borderRadius: 6, flexShrink: 0,
              background: localAccent ?? presets[0],
              boxShadow: '0 1px 4px rgba(0,0,0,.2)',
            }} />
            <div>
              <p style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-primary)', fontFamily: 'var(--font-jetbrains), monospace', letterSpacing: '.03em' }}>
                {(localAccent ?? presets[0]).toUpperCase()}
              </p>
              <p style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 1 }}>Color de acento activo</p>
            </div>
          </div>
        </div>

        {/* Save button */}
        <button
          onClick={handleSave}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            height: 44, borderRadius: 11, border: 'none',
            background: saved ? 'var(--ok)' : 'var(--accent)',
            color: saved ? '#FFFFFF' : 'var(--accent-fg)',
            fontSize: 14, fontWeight: 600, letterSpacing: '.01em',
            cursor: 'pointer', fontFamily: 'inherit',
            boxShadow: 'var(--shadow-accent)',
            transition: 'background .25s, box-shadow .25s',
          }}
        >
          {saved
            ? <><Check style={{ width: 16, height: 16 }} /> Guardado</>
            : 'Aplicar apariencia'
          }
        </button>
      </div>

      {/* â”€â”€ Right: Live preview â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
            Vista previa en vivo
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--ok)', animation: 'pulse 2s ease infinite' }} />
            <p style={{ fontSize: 10, color: 'var(--text-muted)', letterSpacing: '.05em' }}>En tiempo real</p>
          </div>
        </div>

        {/* Preview container â€” uses real CSS variables, updates instantly */}
        <div style={{
          borderRadius: 16,
          overflow: 'hidden',
          boxShadow: 'var(--shadow-lg)',
        }}>
          <LivePreview />
        </div>

        {/* Note */}
        <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 12, lineHeight: 1.6, letterSpacing: '.01em' }}>
          La vista previa refleja los cambios al instante. Haz clic en "Aplicar apariencia" para guardar.
        </p>
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: .35; }
        }
        @media (max-width: 900px) {
          .theme-customizer-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  )
}

