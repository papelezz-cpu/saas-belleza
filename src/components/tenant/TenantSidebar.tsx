'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import { MODULE_LABELS, MODULE_ROUTES } from '@/lib/module-config'
import type { ModuleKey } from '@/lib/supabase/types'
import {
  Scissors,
  LayoutDashboard,
  BookOpen,
  CalendarDays,
  Users,
  Users2,
  DollarSign,
  MessageCircle,
  Settings,
  LogOut,
  ChevronRight,
} from 'lucide-react'

const MODULE_ICONS: Record<ModuleKey, React.ElementType> = {
  catalogo: BookOpen,
  agenda:   CalendarDays,
  turnos:   Users,
  ingresos: DollarSign,
  whatsapp: MessageCircle,
}

interface Props {
  tenantName:   string
  brandColor:   string
  activeModules: ModuleKey[]
  userEmail:    string
  fullName:     string | null
  pendingCount: number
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

  return (
    <aside className="w-64 flex flex-col bg-card border-r border-border shrink-0">
      {/* Logo */}
      <div className="flex items-center gap-3 px-5 py-5 border-b border-border">
        <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-violet-600/20 border border-violet-500/30 shrink-0">
          <Scissors className="w-4 h-4 text-violet-400" />
        </div>
        <div className="min-w-0">
          <p className="font-semibold text-sm truncate">{tenantName}</p>
          <p className="text-xs text-muted-foreground">Panel de gestión</p>
        </div>
      </div>

      {/* Navegación */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        <NavItem href="/dashboard" label="Inicio" icon={LayoutDashboard} active={pathname === '/dashboard'} />

        {activeModules.length > 0 && (
          <div className="pt-4 pb-1.5 px-3">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">Módulos</p>
          </div>
        )}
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

        <div className="pt-4 pb-1.5 px-3">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">General</p>
        </div>
        <NavItem href="/dashboard/equipo"       label="Equipo"         icon={Users2}   active={pathname.startsWith('/dashboard/equipo')} />
        <NavItem href="/dashboard/clientes"     label="Clientes"       icon={Users}    active={pathname.startsWith('/dashboard/clientes')} />
        <NavItem href="/dashboard/configuracion" label="Configuración"  icon={Settings} active={pathname.startsWith('/dashboard/configuracion')} />
      </nav>

      {/* Footer */}
      <div className="px-3 py-4 border-t border-border">
        <div className="flex items-center gap-2.5 px-3 py-2 mb-1">
          <div className="flex items-center justify-center w-7 h-7 rounded-full bg-violet-600/20 shrink-0">
            <span className="text-xs font-bold text-violet-400">
              {(fullName ?? userEmail)[0]?.toUpperCase()}
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium truncate">{fullName ?? userEmail}</p>
            {fullName && <p className="text-xs text-muted-foreground truncate">{userEmail}</p>}
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 w-full px-3 py-2 rounded-xl text-sm text-muted-foreground hover:bg-white/5 hover:text-foreground transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Cerrar sesión
        </button>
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
      className={cn(
        'group flex items-center justify-between px-3 py-2 rounded-xl text-sm transition-all duration-150',
        active
          ? 'bg-violet-600/15 text-violet-300 font-medium'
          : 'text-muted-foreground hover:bg-white/5 hover:text-foreground'
      )}
    >
      <div className="flex items-center gap-3">
        <Icon className={cn('w-4 h-4 shrink-0', active ? 'text-violet-400' : '')} />
        {label}
      </div>
      <div className="flex items-center gap-1.5">
        {badge !== undefined && (
          <span className="flex items-center justify-center w-5 h-5 rounded-full bg-amber-500 text-white text-xs font-bold">
            {badge > 9 ? '9+' : badge}
          </span>
        )}
        {active && <ChevronRight className="w-3.5 h-3.5 text-violet-500 opacity-60" />}
      </div>
    </Link>
  )
}
