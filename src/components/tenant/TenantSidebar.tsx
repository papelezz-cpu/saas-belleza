'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { MODULE_LABELS, MODULE_ROUTES } from '@/lib/module-config'
import type { ModuleKey } from '@/lib/supabase/types'
import {
  Scissors, Home, BookOpen, CalendarDays, Users, Users2,
  Wallet, MessageCircle, Settings, LogOut, ChevronRight,
} from 'lucide-react'
import { cn } from '@/lib/utils'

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

  const avatar = (fullName ?? userEmail).split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase()

  return (
    <aside className="w-[220px] shrink-0 flex flex-col bg-[#09090b] border-r border-[#27272a] h-screen sticky top-0">

      {/* Logo / Brand */}
      <div className="flex items-center gap-2.5 px-4 h-14 border-b border-[#27272a] shrink-0">
        <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-violet-600/20 border border-violet-500/30 shrink-0">
          <Scissors className="w-3.5 h-3.5 text-violet-400" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white truncate leading-none">{tenantName}</p>
          <p className="text-[10px] text-[#52525b] mt-0.5">Panel de gestión</p>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 overflow-y-auto py-4 px-2 space-y-0.5">

        {/* Inicio siempre visible */}
        <NavItem href="/dashboard" label="Inicio" icon={Home} active={pathname === '/dashboard'} />

        {/* Módulos activos */}
        {activeModules.length > 0 && (
          <>
            <div className="section-label">Módulos</div>
            {activeModules.map(key => (
              <NavItem
                key={key}
                href={MODULE_ROUTES[key]}
                label={MODULE_LABELS[key]}
                icon={MODULE_ICONS[key]}
                active={pathname.startsWith(MODULE_ROUTES[key])}
                badge={key === 'agenda' && pendingCount > 0 ? pendingCount : undefined}
              />
            ))}
          </>
        )}

        {/* General */}
        <div className="section-label">General</div>
        <NavItem href="/dashboard/equipo"        label="Equipo"        icon={Users2}   active={pathname.startsWith('/dashboard/equipo')} />
        <NavItem href="/dashboard/clientes"      label="Clientes"      icon={Users}    active={pathname.startsWith('/dashboard/clientes')} />
        <NavItem href="/dashboard/configuracion" label="Configuración" icon={Settings} active={pathname.startsWith('/dashboard/configuracion')} />
      </nav>

      {/* Footer / User */}
      <div className="shrink-0 p-2 border-t border-[#27272a]">
        <div className="flex items-center gap-2.5 px-2 py-2 rounded-lg mb-1">
          <div className="flex items-center justify-center w-7 h-7 rounded-full bg-violet-600/20 border border-violet-500/30 shrink-0 text-[11px] font-bold text-violet-400">
            {avatar}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-white truncate leading-none">{fullName ?? userEmail}</p>
            {fullName && <p className="text-[10px] text-[#52525b] mt-0.5 truncate">{userEmail}</p>}
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="flex items-center gap-2 w-full px-2 py-2 rounded-lg text-xs text-[#71717a] hover:bg-[#27272a] hover:text-[#fafafa] transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" /> Cerrar sesión
        </button>
      </div>
    </aside>
  )
}

function NavItem({ href, label, icon: Icon, active, badge }: {
  href: string; label: string; icon: React.ElementType; active: boolean; badge?: number
}) {
  return (
    <Link
      href={href}
      className={cn(
        'flex items-center justify-between px-2.5 py-2 rounded-lg text-[13px] transition-colors',
        active
          ? 'bg-violet-600/15 text-violet-300 font-medium'
          : 'text-[#a1a1aa] hover:bg-[#18181b] hover:text-[#fafafa]'
      )}
    >
      <div className="flex items-center gap-2.5">
        <Icon className={cn('w-4 h-4 shrink-0', active ? 'text-violet-400' : 'text-[#52525b]')} />
        <span className="truncate">{label}</span>
      </div>
      {badge !== undefined && (
        <span className="flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold">
          {badge > 9 ? '9+' : badge}
        </span>
      )}
      {active && !badge && <ChevronRight className="w-3 h-3 text-violet-500/60 shrink-0" />}
    </Link>
  )
}
