'use client'

import { usePathname } from 'next/navigation'
import { Bell, Search } from 'lucide-react'
import { useTheme } from '@/components/ThemeProvider'
import { THEMES } from '@/lib/themes'
import type { Theme } from '@/lib/themes'

const ROUTE_LABELS: Record<string, string> = {
  '/dashboard':                 'Dashboard',
  '/dashboard/agenda':          'Agenda de Citas',
  '/dashboard/catalogo':        'Catalogo',
  '/dashboard/clientes':        'Clientes',
  '/dashboard/ingresos':        'Ingresos',
  '/dashboard/turnos':          'Turno Digital',
  '/dashboard/whatsapp':        'WhatsApp',
  '/dashboard/equipo':          'Equipo',
  '/dashboard/configuracion':   'Configuracion',
}

interface Props {
  fullName: string | null
  userEmail: string
  pendingCount: number
}

export function TopHeader({ fullName, userEmail, pendingCount }: Props) {
  const pathname = usePathname()
  const { theme, setTheme } = useTheme()

  const title = ROUTE_LABELS[pathname] ?? 'Panel'
  const avatar = (fullName ?? userEmail).split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase()

  return (
    <header
      style={{
        height: 56,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 24px',
        background: 'var(--header-bg)',
        borderBottom: '1px solid var(--header-border)',
        backdropFilter: 'blur(12px)',
        flexShrink: 0,
        gap: 16,
        transition: 'background .25s ease, border-color .25s ease',
      }}
    >
      {/* Title */}
      <h1 style={{
        fontFamily: 'var(--font-playfair), Georgia, serif',
        fontSize: 18,
        fontWeight: 600,
        color: 'var(--text-primary)',
        letterSpacing: '-.01em',
        whiteSpace: 'nowrap',
      }}>
        {title}
      </h1>

      {/* Actions */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>

        {/* Search placeholder */}
        <button
          className="desktop-only"
          style={{
            display: 'flex', alignItems: 'center', gap: 8,
            height: 32, padding: '0 12px',
            background: 'var(--accent-subtle)',
            border: '1px solid var(--border-default)',
            borderRadius: 8, cursor: 'pointer',
            color: 'var(--text-muted)', fontSize: 12,
            fontFamily: 'inherit', transition: 'background .15s',
          }}
        >
          <Search style={{ width: 13, height: 13 }} />
          Buscar...
        </button>

        {/* Theme switcher */}
        <div
          className="desktop-only"
          style={{
            display: 'flex', alignItems: 'center', gap: 3,
            padding: '3px',
            background: 'var(--accent-subtle)',
            border: '1px solid var(--border-default)',
            borderRadius: 8,
          }}
        >
          {(Object.keys(THEMES) as Theme[]).map(t => {
            const active = theme === t
            const [color1, color2] = THEMES[t].colors
            return (
              <button
                key={t}
                onClick={() => setTheme(t)}
                title={THEMES[t].label}
                style={{
                  width: 22, height: 22, borderRadius: 5,
                  border: active ? '2px solid var(--accent)' : '2px solid transparent',
                  cursor: 'pointer', padding: 0, overflow: 'hidden',
                  transition: 'border-color .15s, transform .15s',
                  transform: active ? 'scale(1.05)' : 'scale(1)',
                  display: 'flex',
                }}
                aria-label={THEMES[t].label}
              >
                <span style={{ flex: 1, background: color1 }} />
                <span style={{ flex: 1, background: color2 }} />
              </button>
            )
          })}
        </div>

        {/* Notifications */}
        <button
          style={{
            position: 'relative',
            width: 34, height: 34, borderRadius: 8,
            background: 'transparent',
            border: '1px solid transparent',
            color: 'var(--text-muted)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', transition: 'background .15s, color .15s',
          }}
        >
          <Bell style={{ width: 15, height: 15 }} />
          {pendingCount > 0 && (
            <span style={{
              position: 'absolute', top: 6, right: 6,
              width: 7, height: 7, borderRadius: '50%',
              background: 'var(--warn)',
            }} />
          )}
        </button>

        {/* Avatar */}
        <div style={{
          width: 30, height: 30, borderRadius: '50%',
          background: 'var(--accent-subtle-2)',
          border: '1px solid var(--border-strong)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 11, fontWeight: 700, color: 'var(--accent)',
          cursor: 'default', userSelect: 'none',
          flexShrink: 0,
        }}>
          {avatar}
        </div>
      </div>
    </header>
  )
}
