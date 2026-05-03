'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { MODULE_LABELS, MODULE_ROUTES } from '@/lib/module-config'
import type { ModuleKey } from '@/lib/supabase/types'
import {
  Scissors, Home, BookOpen, CalendarDays, Users, Users2,
  Wallet, MessageCircle, Settings, LogOut, ChevronRight, Menu, X,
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

/* Modulos que aparecen en la barra inferior movil */
const BOTTOM_NAV_KEYS: ModuleKey[] = ['agenda', 'catalogo', 'ingresos', 'turnos']

interface Props {
  tenantName:    string
  brandColor:    string
  activeModules: ModuleKey[]
  userEmail:     string
  fullName:      string | null
  pendingCount:  number
}

export function TenantSidebar({ tenantName, activeModules, userEmail, fullName, pendingCount }: Props) {
  const pathname   = usePathname()
  const router     = useRouter()
  const [open, setOpen] = useState(false)

  async function handleLogout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const avatar = (fullName ?? userEmail)
    .split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase()

  const bottomItems = [
    { href: '/dashboard', label: 'Inicio', icon: Home },
    ...BOTTOM_NAV_KEYS
      .filter(k => activeModules.includes(k))
      .slice(0, 3)
      .map(k => ({ href: MODULE_ROUTES[k], label: MODULE_LABELS[k].split(' ')[0], icon: MODULE_ICONS[k] })),
    { href: '#menu', label: 'Menu', icon: Menu },
  ]

  return (
    <>
      {/* ═══════════════════════════════════════════════════════
          SIDEBAR DESKTOP (hidden en mobile)
      ═══════════════════════════════════════════════════════ */}
      <aside className="hidden md:flex w-[220px] shrink-0 flex-col bg-[#1a1a2e] h-screen sticky top-0 overflow-y-auto">

        {/* Logo */}
        <div className="flex items-center gap-3 px-5 py-5 border-b border-white/8">
          <div className="flex items-center justify-center w-8 h-8 rounded-xl bg-violet-600 shrink-0 shadow-lg shadow-violet-600/30">
            <Scissors className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">{tenantName}</p>
            <p className="text-[10px] text-violet-400 font-semibold tracking-wider uppercase">Panel</p>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-3 px-3 space-y-0.5 overflow-y-auto">
          <SideItem href="/dashboard" label="Inicio" icon={Home}
            active={pathname === '/dashboard'} />

          {activeModules.length > 0 && (
            <>
              <p className="section-label">Modulos</p>
              {activeModules.map(key => (
                <SideItem key={key}
                  href={MODULE_ROUTES[key]}
                  label={MODULE_LABELS[key]}
                  icon={MODULE_ICONS[key]}
                  active={pathname.startsWith(MODULE_ROUTES[key])}
                  badge={key === 'agenda' && pendingCount > 0 ? pendingCount : undefined}
                />
              ))}
            </>
          )}

          <p className="section-label">General</p>
          <SideItem href="/dashboard/equipo"        label="Equipo"        icon={Users2}   active={pathname.startsWith('/dashboard/equipo')} />
          <SideItem href="/dashboard/clientes"      label="Clientes"      icon={Users}    active={pathname.startsWith('/dashboard/clientes')} />
          <SideItem href="/dashboard/configuracion" label="Configuracion" icon={Settings} active={pathname.startsWith('/dashboard/configuracion')} />
        </nav>

        {/* Footer */}
        <div className="px-3 py-3 border-t border-white/8">
          <div className="flex items-center gap-2.5 px-2 py-2 mb-1 rounded-lg">
            <div className="w-7 h-7 rounded-full bg-violet-600/30 flex items-center justify-center text-xs font-bold text-violet-300 shrink-0">
              {avatar}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-white truncate leading-tight">{fullName ?? userEmail}</p>
              {fullName && <p className="text-[10px] text-white/40 truncate">{userEmail}</p>}
            </div>
          </div>
          <button onClick={handleLogout}
            className="flex items-center gap-2 w-full px-2 py-2 rounded-lg text-xs text-white/40 hover:text-white hover:bg-white/8 transition-colors">
            <LogOut className="w-3.5 h-3.5" /> Cerrar sesion
          </button>
        </div>
      </aside>

      {/* ═══════════════════════════════════════════════════════
          HEADER MOBILE (solo en mobile)
      ═══════════════════════════════════════════════════════ */}
      <header className="md:hidden fixed top-0 left-0 right-0 z-40 flex items-center justify-between px-4 h-14 bg-[#1a1a2e] border-b border-white/8 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-violet-600">
            <Scissors className="w-3.5 h-3.5 text-white" />
          </div>
          <p className="text-sm font-bold text-white">{tenantName}</p>
        </div>
        <button onClick={() => setOpen(true)}
          className="flex items-center justify-center w-9 h-9 rounded-lg text-white/60 hover:bg-white/10 transition-colors">
          <Menu className="w-5 h-5" />
        </button>
      </header>

      {/* ═══════════════════════════════════════════════════════
          DRAWER MOBILE
      ═══════════════════════════════════════════════════════ */}
      {open && (
        <>
          {/* Overlay */}
          <div className="md:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
            onClick={() => setOpen(false)} />
          {/* Drawer */}
          <div className="md:hidden fixed top-0 right-0 bottom-0 z-50 w-[280px] bg-[#1a1a2e] flex flex-col shadow-2xl overflow-y-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/8">
              <p className="text-sm font-bold text-white">Menu</p>
              <button onClick={() => setOpen(false)}
                className="flex items-center justify-center w-8 h-8 rounded-lg text-white/60 hover:bg-white/10">
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 py-3 px-3 space-y-0.5" onClick={() => setOpen(false)}>
              <SideItem href="/dashboard" label="Inicio" icon={Home} active={pathname === '/dashboard'} />
              {activeModules.length > 0 && (
                <>
                  <p className="section-label">Modulos</p>
                  {activeModules.map(key => (
                    <SideItem key={key} href={MODULE_ROUTES[key]} label={MODULE_LABELS[key]}
                      icon={MODULE_ICONS[key]} active={pathname.startsWith(MODULE_ROUTES[key])}
                      badge={key === 'agenda' && pendingCount > 0 ? pendingCount : undefined} />
                  ))}
                </>
              )}
              <p className="section-label">General</p>
              <SideItem href="/dashboard/equipo"        label="Equipo"        icon={Users2}   active={pathname.startsWith('/dashboard/equipo')} />
              <SideItem href="/dashboard/clientes"      label="Clientes"      icon={Users}    active={pathname.startsWith('/dashboard/clientes')} />
              <SideItem href="/dashboard/configuracion" label="Configuracion" icon={Settings} active={pathname.startsWith('/dashboard/configuracion')} />
            </nav>
            <div className="px-3 py-4 border-t border-white/8">
              <div className="flex items-center gap-2.5 px-2 py-2 mb-2">
                <div className="w-8 h-8 rounded-full bg-violet-600/30 flex items-center justify-center text-xs font-bold text-violet-300">
                  {avatar}
                </div>
                <div>
                  <p className="text-sm font-medium text-white">{fullName ?? userEmail}</p>
                  {fullName && <p className="text-xs text-white/40">{userEmail}</p>}
                </div>
              </div>
              <button onClick={handleLogout}
                className="flex items-center gap-2 w-full px-2 py-2.5 rounded-lg text-sm text-white/50 hover:text-white hover:bg-white/8 transition-colors">
                <LogOut className="w-4 h-4" /> Cerrar sesion
              </button>
            </div>
          </div>
        </>
      )}

      {/* ═══════════════════════════════════════════════════════
          BARRA INFERIOR MOBILE
      ═══════════════════════════════════════════════════════ */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 flex items-stretch bg-white border-t border-gray-200 shadow-[0_-1px_8px_rgba(0,0,0,.08)]">
        {bottomItems.map(({ href, label, icon: Icon }) => {
          const isMenu   = href === '#menu'
          const active   = !isMenu && (href === '/dashboard' ? pathname === '/dashboard' : pathname.startsWith(href))
          const hasBadge = label === 'Agenda' && pendingCount > 0
          return (
            <button
              key={href}
              onClick={() => isMenu ? setOpen(true) : router.push(href)}
              className={cn(
                'flex-1 flex flex-col items-center justify-center gap-1 py-2.5 min-h-[56px] transition-colors',
                active ? 'text-violet-600' : 'text-gray-400 hover:text-gray-600'
              )}
            >
              <div className="relative">
                <Icon className="w-5 h-5" />
                {hasBadge && (
                  <span className="absolute -top-1.5 -right-1.5 flex items-center justify-center w-4 h-4 rounded-full bg-amber-500 text-white text-[9px] font-bold">
                    {pendingCount > 9 ? '9+' : pendingCount}
                  </span>
                )}
              </div>
              <span className={cn('text-[10px] font-medium truncate max-w-[54px] text-center leading-tight',
                active && 'font-semibold'
              )}>
                {label.split(' ')[0]}
              </span>
            </button>
          )
        })}
      </nav>
    </>
  )
}

function SideItem({ href, label, icon: Icon, active, badge }: {
  href: string; label: string; icon: React.ElementType; active: boolean; badge?: number
}) {
  return (
    <Link href={href}
      className={cn(
        'flex items-center justify-between px-3 py-2.5 rounded-lg text-[13px] transition-colors',
        active
          ? 'bg-violet-600/20 text-white font-semibold border border-violet-500/20'
          : 'text-white/50 hover:bg-white/8 hover:text-white'
      )}>
      <div className="flex items-center gap-2.5">
        <Icon className={cn('w-4 h-4 shrink-0', active ? 'text-violet-400' : 'text-white/30')} />
        <span className="truncate">{label}</span>
      </div>
      {badge !== undefined && (
        <span className="flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold">
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </Link>
  )
}
