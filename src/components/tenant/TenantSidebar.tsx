'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { MODULE_LABELS, MODULE_ROUTES } from '@/lib/module-config'
import type { ModuleKey } from '@/lib/supabase/types'
import {
  Scissors, Home, BookOpen, CalendarDays, Users, Users2,
  Wallet, MessageCircle, Settings, LogOut, Menu, X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useState } from 'react'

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

export function TenantSidebar({
  tenantName, activeModules, userEmail, fullName, pendingCount,
}: Props) {
  const pathname = usePathname()
  const router   = useRouter()
  const [open, setOpen] = useState(false)

  async function handleLogout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const avatar = (fullName ?? userEmail)
    .split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase()

  const bottomModules = activeModules.slice(0, 3)

  return (
    <>
      {/* ════════════════════════════════════════════════════════
          SIDEBAR DESKTOP
      ════════════════════════════════════════════════════════ */}
      <aside
        className="desktop-only"
        style={{
          width: 220,
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--sidebar-bg)',
          borderRight: '1px solid var(--sidebar-border)',
          height: '100vh',
          position: 'sticky',
          top: 0,
          overflow: 'hidden',
          transition: 'background .25s ease, border-color .25s ease',
        }}
      >
        {/* Tenant header */}
        <div style={{
          padding: '20px 16px 18px',
          borderBottom: '1px solid var(--sidebar-border)',
          flexShrink: 0,
        }}>
          {/* Tenant name */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 0 }}>
            <div style={{
              width: 32, height: 32, borderRadius: 9, flexShrink: 0,
              background: 'var(--gold-surface-2)',
              border: '1px solid var(--gold-border)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <span style={{
                fontFamily: 'var(--font-display), Georgia, serif',
                fontSize: 18, fontWeight: 700, color: 'var(--gold)',
                lineHeight: 1,
              }}>
                {tenantName[0]?.toUpperCase() ?? 'B'}
              </span>
            </div>
            <div style={{ minWidth: 0 }}>
              <p style={{
                fontSize: 13, fontWeight: 600,
                color: 'var(--sidebar-text-active)',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                letterSpacing: '-.01em', lineHeight: 1.2,
              }}>
                {tenantName}
              </p>
              <p style={{ fontSize: 9, color: 'var(--gold)', fontWeight: 600, letterSpacing: '.1em', textTransform: 'uppercase', marginTop: 2, opacity: .7 }}>
                Panel de control
              </p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav style={{ flex: 1, overflowY: 'auto', padding: '6px 10px' }}>
          <NavItem href="/dashboard" label="Inicio" icon={Home}
            active={pathname === '/dashboard'} />

          {activeModules.length > 0 && (
            <>
              <p className="nav-section">Operaciones</p>
              {activeModules.map(key => (
                <NavItem key={key}
                  href={MODULE_ROUTES[key]}
                  label={MODULE_LABELS[key]}
                  icon={MODULE_ICONS[key]}
                  active={pathname.startsWith(MODULE_ROUTES[key])}
                  badge={key === 'agenda' && pendingCount > 0 ? pendingCount : undefined}
                />
              ))}
            </>
          )}

          <p className="nav-section">General</p>
          <NavItem href="/dashboard/equipo"        label="Equipo"        icon={Users2}   active={pathname.startsWith('/dashboard/equipo')} />
          <NavItem href="/dashboard/clientes"      label="Clientes"      icon={Users}    active={pathname.startsWith('/dashboard/clientes')} />
          <NavItem href="/dashboard/configuracion" label="Configuracion" icon={Settings} active={pathname.startsWith('/dashboard/configuracion')} />
        </nav>

        {/* Footer */}
        <div style={{
          borderTop: '1px solid var(--sidebar-border)',
          padding: '10px 10px 12px',
          flexShrink: 0,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '8px 6px' }}>
            <div style={{
              width: 28, height: 28, borderRadius: '50%', flexShrink: 0,
              background: 'var(--accent-subtle-2)',
              border: '1px solid var(--border-strong)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 11, fontWeight: 700, color: 'var(--accent)',
            }}>
              {avatar}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <p style={{
                fontSize: 12, fontWeight: 500, color: 'var(--sidebar-text-active)',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>
                {fullName ?? userEmail}
              </p>
              {fullName && (
                <p style={{
                  fontSize: 10, color: 'var(--sidebar-text)',
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>
                  {userEmail}
                </p>
              )}
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="sidebar-logout-btn"
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              width: '100%', padding: '7px 8px',
              borderRadius: 7, border: 'none', background: 'transparent',
              color: 'var(--sidebar-text)', cursor: 'pointer', fontSize: 12,
              fontFamily: 'inherit', transition: 'background .15s, color .15s',
            }}
          >
            <LogOut style={{ width: 13, height: 13 }} />
            Cerrar sesion
          </button>

          {/* Powered by Bfour Studio */}
          <div style={{
            marginTop: 12,
            paddingTop: 10,
            borderTop: '1px solid var(--sidebar-border)',
            display: 'flex', alignItems: 'center', gap: 6,
          }}>
            <div style={{
              width: 16, height: 16, borderRadius: 4, flexShrink: 0,
              background: 'var(--gold-surface-2)',
              border: '1px solid var(--gold-border)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <span style={{
                fontFamily: 'var(--font-display), Georgia, serif',
                fontSize: 10, fontWeight: 700, color: 'var(--gold)',
                lineHeight: 1, opacity: .8,
              }}>B</span>
            </div>
            <p style={{
              fontSize: 9, color: 'var(--sidebar-text)',
              letterSpacing: '.04em', opacity: .5,
            }}>
              Powered by <span style={{ color: 'var(--gold)', opacity: 1, fontWeight: 600 }}>Bfour Studio</span>
            </p>
          </div>
        </div>
        <style>{`.sidebar-logout-btn:hover { background: var(--gold-surface) !important; color: var(--text-primary) !important; }`}</style>
      </aside>

      {/* ════════════════════════════════════════════════════════
          MOBILE HEADER
      ════════════════════════════════════════════════════════ */}
      <header
        className="mobile-only"
        style={{
          position: 'fixed', top: 0, left: 0, right: 0, zIndex: 40,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '0 16px', height: 54,
          background: 'var(--sidebar-bg)',
          borderBottom: '1px solid var(--sidebar-border)',
          backdropFilter: 'blur(12px)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <div style={{
            width: 28, height: 28, borderRadius: 7,
            background: 'var(--accent-subtle-2)',
            border: '1px solid var(--border-strong)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Scissors style={{ width: 13, height: 13, color: 'var(--accent)' }} />
          </div>
          <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--sidebar-text-active)' }}>
            {tenantName}
          </p>
        </div>
        <button
          onClick={() => setOpen(true)}
          style={{
            width: 34, height: 34, borderRadius: 7, border: 'none',
            background: 'var(--accent-subtle)',
            color: 'var(--sidebar-text-active)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <Menu style={{ width: 16, height: 16 }} />
        </button>
      </header>

      {/* Mobile drawer */}
      {open && (
        <>
          <div
            className="mobile-only"
            style={{
              position: 'fixed', inset: 0, zIndex: 50,
              background: 'rgba(0,0,0,.6)', backdropFilter: 'blur(4px)',
            }}
            onClick={() => setOpen(false)}
          />
          <div
            className="mobile-only"
            style={{
              position: 'fixed', top: 0, right: 0, bottom: 0, zIndex: 51,
              width: 280, background: 'var(--sidebar-bg)',
              borderLeft: '1px solid var(--sidebar-border)',
              display: 'flex', flexDirection: 'column',
              boxShadow: 'var(--shadow-lg)',
            }}
          >
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '16px 16px', borderBottom: '1px solid var(--sidebar-border)',
            }}>
              <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--sidebar-text-active)' }}>Menu</p>
              <button
                onClick={() => setOpen(false)}
                style={{
                  width: 30, height: 30, borderRadius: 7, border: 'none',
                  background: 'var(--accent-subtle)',
                  color: 'var(--sidebar-text-active)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X style={{ width: 14, height: 14 }} />
              </button>
            </div>
            <nav
              style={{ flex: 1, overflowY: 'auto', padding: '6px 10px' }}
              onClick={() => setOpen(false)}
            >
              <NavItem href="/dashboard" label="Inicio" icon={Home} active={pathname === '/dashboard'} />
              {activeModules.length > 0 && (
                <>
                  <p className="nav-section">Operaciones</p>
                  {activeModules.map(key => (
                    <NavItem key={key} href={MODULE_ROUTES[key]} label={MODULE_LABELS[key]}
                      icon={MODULE_ICONS[key]} active={pathname.startsWith(MODULE_ROUTES[key])}
                      badge={key === 'agenda' && pendingCount > 0 ? pendingCount : undefined} />
                  ))}
                </>
              )}
              <p className="nav-section">General</p>
              <NavItem href="/dashboard/equipo"        label="Equipo"        icon={Users2}   active={pathname.startsWith('/dashboard/equipo')} />
              <NavItem href="/dashboard/clientes"      label="Clientes"      icon={Users}    active={pathname.startsWith('/dashboard/clientes')} />
              <NavItem href="/dashboard/configuracion" label="Configuracion" icon={Settings} active={pathname.startsWith('/dashboard/configuracion')} />
            </nav>
            <div style={{ borderTop: '1px solid var(--sidebar-border)', padding: 12 }}>
              <button onClick={handleLogout} style={{
                display: 'flex', alignItems: 'center', gap: 9,
                width: '100%', padding: '10px 10px', borderRadius: 8,
                border: 'none', background: 'transparent',
                color: 'var(--sidebar-text)', cursor: 'pointer', fontSize: 13, fontFamily: 'inherit',
              }}>
                <LogOut style={{ width: 14, height: 14 }} /> Cerrar sesion
              </button>
            </div>
          </div>
        </>
      )}

      {/* ════════════════════════════════════════════════════════
          MOBILE BOTTOM NAV
      ════════════════════════════════════════════════════════ */}
      <nav
        className="mobile-only"
        style={{
          position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 30,
          display: 'flex', alignItems: 'stretch',
          background: 'var(--sidebar-bg)',
          borderTop: '1px solid var(--sidebar-border)',
          height: 60,
          boxShadow: '0 -4px 20px rgba(0,0,0,.15)',
        }}
      >
        {([
          { href: '/dashboard', label: 'Inicio', icon: Home, onClick: undefined as (() => void) | undefined },
          ...bottomModules.map(k => ({ href: MODULE_ROUTES[k], label: MODULE_LABELS[k].split(' ')[0], icon: MODULE_ICONS[k], onClick: undefined as (() => void) | undefined })),
          { href: '#', label: 'Menu', icon: Menu, onClick: () => setOpen(true) },
        ] as { href: string; label: string; icon: React.ElementType; onClick: (() => void) | undefined }[]).map(({ href, label, icon: Icon, onClick }) => {
          const isActive = href !== '#' && (href === '/dashboard' ? pathname === '/dashboard' : pathname.startsWith(href))
          return (
            <button
              key={label}
              onClick={onClick ?? (() => router.push(href))}
              style={{
                flex: 1, display: 'flex', flexDirection: 'column',
                alignItems: 'center', justifyContent: 'center', gap: 4,
                border: 'none', background: 'transparent', cursor: 'pointer',
                color: isActive ? 'var(--accent)' : 'var(--sidebar-text)',
                padding: '6px 4px',
                transition: 'color .15s',
                fontFamily: 'inherit',
              }}
            >
              <div style={{ position: 'relative' }}>
                <Icon style={{ width: 20, height: 20 }} />
                {label === 'Agenda' && pendingCount > 0 && (
                  <span style={{
                    position: 'absolute', top: -5, right: -6,
                    width: 14, height: 14, borderRadius: '50%',
                    background: 'var(--warn)', color: '#000',
                    fontSize: 9, fontWeight: 700,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    {pendingCount > 9 ? '9+' : pendingCount}
                  </span>
                )}
              </div>
              <span style={{ fontSize: 9.5, fontWeight: isActive ? 600 : 400, letterSpacing: '.02em' }}>
                {label.slice(0, 8)}
              </span>
            </button>
          )
        })}
      </nav>
    </>
  )
}

function NavItem({ href, label, icon: Icon, active, badge }: {
  href: string; label: string; icon: React.ElementType; active: boolean; badge?: number
}) {
  return (
    <Link
      href={href}
      style={{
        position: 'relative',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '9px 12px 9px 14px',
        borderRadius: 8,
        fontSize: 13,
        fontWeight: active ? 500 : 400,
        color: active ? 'var(--sidebar-text-active)' : 'var(--sidebar-text)',
        background: 'transparent',
        textDecoration: 'none',
        transition: 'color .15s',
        marginBottom: 1,
        letterSpacing: active ? '.005em' : '0',
      }}
    >
      {/* Left accent bar — linear/notion style */}
      {active && (
        <span style={{
          position: 'absolute', left: 0, top: '22%', bottom: '22%',
          width: 2, borderRadius: 999,
          background: 'var(--sidebar-active-accent)',
        }} />
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Icon style={{
          width: 15, height: 15, flexShrink: 0,
          color: active ? 'var(--sidebar-active-accent)' : 'var(--sidebar-text)',
          transition: 'color .15s',
          opacity: active ? 1 : 0.7,
        }} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 128 }}>
          {label}
        </span>
      </div>

      {badge !== undefined && (
        <span style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          minWidth: 17, height: 17, padding: '0 5px',
          borderRadius: 999, fontSize: 10, fontWeight: 700,
          background: 'var(--warn-bg)', color: 'var(--warn)',
        }}>
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </Link>
  )
}
