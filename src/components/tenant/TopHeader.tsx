'use client'

import { usePathname } from 'next/navigation'
import { Bell } from 'lucide-react'
import { useTheme } from '@/components/ThemeProvider'
import { THEMES } from '@/lib/themes'
import type { Theme } from '@/lib/themes'

const ROUTE_LABELS: Record<string, string> = {
  '/dashboard':               'Inicio',
  '/dashboard/agenda':        'Agenda',
  '/dashboard/catalogo':      'Catalogo',
  '/dashboard/clientes':      'Clientes',
  '/dashboard/ingresos':      'Ingresos',
  '/dashboard/turnos':        'Turnos',
  '/dashboard/whatsapp':      'WhatsApp',
  '/dashboard/equipo':        'Equipo',
  '/dashboard/configuracion': 'Configuracion',
}

interface Props {
  fullName:     string | null
  userEmail:    string
  pendingCount: number
}

export function TopHeader({ fullName, userEmail, pendingCount }: Props) {
  const pathname = usePathname()
  const { theme, setTheme } = useTheme()

  const title  = ROUTE_LABELS[pathname] ?? 'Panel'
  const avatar = (fullName ?? userEmail).split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase()
  const ac     = theme === 'barbershop' ? '#C6A15B' : theme === 'beauty' ? '#C9968A' : '#4F46E5'

  return (
    <header style={{
      height: 58,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '0 32px',
      background: 'var(--header-bg)',
      borderBottom: '1px solid var(--header-border)',
      backdropFilter: 'blur(16px)',
      flexShrink: 0,
      gap: 20,
    }}>
      {/* Page title */}
      <h1 style={{
        fontFamily: 'var(--font-display), Georgia, serif',
        fontSize: 18,
        fontWeight: 600,
        color: 'var(--text-primary)',
        letterSpacing: '-.02em',
        whiteSpace: 'nowrap',
        opacity: .9,
      }}>
        {title}
      </h1>

      {/* Right actions */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>

        {/* Theme switcher — 3 small color circles */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 4,
          padding: '5px 8px',
          marginRight: 4,
        }}>
          {(Object.keys(THEMES) as Theme[]).map(t => {
            const active   = theme === t
            const [c1, c2] = THEMES[t].colors
            return (
              <button
                key={t}
                onClick={() => setTheme(t)}
                title={THEMES[t].label}
                style={{
                  width: active ? 20 : 14,
                  height: active ? 20 : 14,
                  borderRadius: '50%',
                  border: active ? '2px solid var(--accent)' : '2px solid transparent',
                  cursor: 'pointer',
                  padding: 0,
                  overflow: 'hidden',
                  display: 'flex',
                  transition: 'width .2s, height .2s, border-color .2s',
                  boxShadow: active ? 'var(--shadow-accent)' : 'none',
                  flexShrink: 0,
                }}
              >
                <span style={{ flex: 1, background: c1 }} />
                <span style={{ flex: 1, background: c2 }} />
              </button>
            )
          })}
        </div>

        {/* Notifications */}
        <button className="btn-icon" style={{ position: 'relative' }}>
          <Bell style={{ width: 15, height: 15 }} />
          {pendingCount > 0 && (
            <span style={{
              position: 'absolute', top: 8, right: 8,
              width: 6, height: 6, borderRadius: '50%',
              background: 'var(--warn)',
              boxShadow: '0 0 0 2px var(--header-bg)',
            }} />
          )}
        </button>

        {/* Avatar */}
        <div style={{
          width: 30, height: 30, borderRadius: '50%', flexShrink: 0, marginLeft: 4,
          background: 'var(--accent-subtle-2)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 11, fontWeight: 700, color: 'var(--accent)',
          cursor: 'default', userSelect: 'none',
          letterSpacing: '.02em',
        }}>
          {avatar}
        </div>
      </div>
    </header>
  )
}
