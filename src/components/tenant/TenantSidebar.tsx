'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { MODULE_LABELS, MODULE_ROUTES } from '@/lib/module-config'
import type { ModuleKey } from '@/lib/supabase/types'
import {
  Scissors,
  LayoutDashboard,
  BookOpen,
  CalendarDays,
  Users,
  Users2,
  Wallet,
  MessageCircle,
  Settings,
  LogOut,
  ChevronsUpDown,
} from 'lucide-react'

const MODULE_ICONS: Record<ModuleKey, React.ElementType> = {
  catalogo: BookOpen,
  agenda:   CalendarDays,
  turnos:   Users,
  ingresos: Wallet,
  whatsapp: MessageCircle,
}

interface Props {
  tenantName:    string
  brandColor:    string
  activeModules: ModuleKey[]
  userEmail:     string
  fullName:      string | null
  pendingCount:  number
}

export function TenantSidebar({ tenantName, activeModules, userEmail, fullName, pendingCount }: Props) {
  const pathname = usePathname()
  const router   = useRouter()

  async function handleLogout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const initials = (fullName ?? userEmail)
    .split(' ')
    .map(n => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  const tenantInitial = tenantName[0]?.toUpperCase() ?? '?'

  return (
    <aside style={{
      width: 240,
      background: 'var(--bg-sidebar)',
      borderRight: '1px solid var(--line-soft)',
      padding: '20px 14px',
      display: 'flex',
      flexDirection: 'column',
      gap: 18,
      flexShrink: 0,
    }}>
      {/* Logo */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '4px 8px' }}>
        <div style={{
          width: 32, height: 32, borderRadius: 9,
          background: 'linear-gradient(135deg, var(--grad-1), var(--grad-2))',
          display: 'grid', placeItems: 'center',
          color: 'var(--ds-accent-fg)',
          flexShrink: 0,
        }}>
          <Scissors size={16} />
        </div>
        <div style={{ lineHeight: 1.1, minWidth: 0 }}>
          <span style={{ fontFamily: 'var(--font-fraunces)', fontSize: 16, fontWeight: 600, display: 'block', letterSpacing: '-.01em' }}>
            BeautySaaS
          </span>
          <span className="t-eyebrow" style={{ fontSize: 9 }}>Studio</span>
        </div>
      </div>

      {/* Tenant switcher */}
      <button style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        background: 'var(--surface-1)',
        border: '1px solid var(--line)',
        borderRadius: 10,
        padding: '10px 12px',
        width: '100%',
        cursor: 'pointer',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{
            width: 22, height: 22, borderRadius: 6,
            background: 'var(--ds-accent-bg-2)',
            color: 'var(--ds-accent)',
            display: 'grid', placeItems: 'center',
            fontSize: 11, fontWeight: 600,
            fontFamily: 'var(--font-fraunces)',
          }}>
            {tenantInitial}
          </div>
          <div style={{ textAlign: 'left', lineHeight: 1.15 }}>
            <span style={{ fontSize: 12, fontWeight: 500, display: 'block', maxWidth: 130, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {tenantName}
            </span>
            <span style={{ fontSize: 10, color: 'var(--fg-muted)' }}>Plan Pro</span>
          </div>
        </div>
        <ChevronsUpDown size={12} style={{ color: 'var(--fg-muted)', flexShrink: 0 }} />
      </button>

      {/* Navigation */}
      <nav style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4, overflow: 'auto' }}>
        {/* Operación */}
        <p className="t-eyebrow" style={{ padding: '8px 8px 6px', fontSize: 10 }}>Operación</p>

        <NavItem href="/dashboard" label="Inicio" icon={LayoutDashboard} active={pathname === '/dashboard'} />

        {activeModules.map((key) => (
          <NavItem
            key={key}
            href={MODULE_ROUTES[key]}
            label={MODULE_LABELS[key]}
            icon={MODULE_ICONS[key]}
            active={pathname.startsWith(MODULE_ROUTES[key])}
            badge={key === 'agenda' && pendingCount > 0 ? pendingCount : undefined}
          />
        ))}

        {/* General */}
        <p className="t-eyebrow" style={{ padding: '16px 8px 6px', fontSize: 10 }}>General</p>

        <NavItem href="/dashboard/equipo"        label="Equipo"        icon={Users2}   active={pathname.startsWith('/dashboard/equipo')} />
        <NavItem href="/dashboard/clientes"      label="Clientes"      icon={Users}    active={pathname.startsWith('/dashboard/clientes')} />
        <NavItem href="/dashboard/configuracion" label="Configuración"  icon={Settings} active={pathname.startsWith('/dashboard/configuracion')} />
      </nav>

      {/* Footer */}
      <div style={{ paddingTop: 10, borderTop: '1px solid var(--line-soft)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{
              width: 28, height: 28, borderRadius: 999,
              background: 'var(--ds-accent-bg-2)',
              color: 'var(--ds-accent)',
              display: 'grid', placeItems: 'center',
              fontSize: 11, fontWeight: 600,
              flexShrink: 0,
            }}>
              {initials}
            </div>
            <div style={{ lineHeight: 1.15, minWidth: 0 }}>
              <span style={{ fontSize: 12, fontWeight: 500, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 120 }}>
                {fullName ?? userEmail}
              </span>
              {fullName && (
                <span style={{ fontSize: 10, color: 'var(--fg-muted)', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 120 }}>
                  {userEmail}
                </span>
              )}
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="Cerrar sesión"
            style={{
              display: 'grid', placeItems: 'center',
              width: 30, height: 30,
              borderRadius: 8,
              background: 'transparent',
              border: 'none',
              color: 'var(--fg-muted)',
              cursor: 'pointer',
              transition: 'background .15s, color .15s',
            }}
            onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = 'var(--surface-2)'; (e.currentTarget as HTMLButtonElement).style.color = 'var(--fg)' }}
            onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'transparent'; (e.currentTarget as HTMLButtonElement).style.color = 'var(--fg-muted)' }}
          >
            <LogOut size={13} />
          </button>
        </div>
      </div>
    </aside>
  )
}

function NavItem({
  href, label, icon: Icon, active, badge,
}: {
  href:   string
  label:  string
  icon:   React.ElementType
  active: boolean
  badge?: number
}) {
  return (
    <Link
      href={href}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '9px 12px',
        borderRadius: 10,
        fontSize: 13,
        fontWeight: active ? 500 : 400,
        color: active ? 'var(--fg)' : 'var(--fg-2)',
        background: active ? 'var(--surface-2)' : 'transparent',
        border: active ? '1px solid var(--line)' : '1px solid transparent',
        textDecoration: 'none',
        transition: 'background .15s, color .15s',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Icon
          size={14}
          style={{ color: active ? 'var(--ds-accent)' : 'var(--fg-muted)', flexShrink: 0 }}
        />
        {label}
      </div>
      {badge !== undefined && badge > 0 && (
        <span style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          minWidth: 18, height: 18, padding: '0 5px',
          borderRadius: 999,
          fontSize: 10, fontWeight: 600,
          background: 'var(--warn-bg)',
          color: 'var(--warn)',
          border: '1px solid rgba(251,191,36,.25)',
        }}>
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </Link>
  )
}
