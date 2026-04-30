'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { LayoutDashboard, Building2, LogOut, Scissors, ChevronRight, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { href: '/superadmin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/superadmin/tenants',   label: 'Negocios',  icon: Building2 },
]

interface Props { userEmail: string }

export function SuperadminSidebar({ userEmail }: Props) {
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
        <div>
          <p className="font-semibold text-sm">BeautySaaS</p>
          <div className="flex items-center gap-1 mt-0.5">
            <ShieldCheck className="w-3 h-3 text-violet-400" />
            <p className="text-xs text-violet-400 font-medium">Superadmin</p>
          </div>
        </div>
      </div>

      {/* Navegación */}
      <nav className="flex-1 px-3 py-4 space-y-0.5">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + '/')
          return (
            <Link key={href} href={href}
              className={cn(
                'group flex items-center justify-between px-3 py-2 rounded-xl text-sm transition-all duration-150',
                active ? 'bg-violet-600/15 text-violet-300 font-medium' : 'text-muted-foreground hover:bg-white/5 hover:text-foreground'
              )}>
              <div className="flex items-center gap-3">
                <Icon className={cn('w-4 h-4 shrink-0', active ? 'text-violet-400' : '')} />
                {label}
              </div>
              {active && <ChevronRight className="w-3.5 h-3.5 text-violet-500 opacity-60" />}
            </Link>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="px-3 py-4 border-t border-border">
        <div className="flex items-center gap-2.5 px-3 py-2 mb-1">
          <div className="flex items-center justify-center w-7 h-7 rounded-full bg-violet-600/20 shrink-0">
            <span className="text-xs font-bold text-violet-400">{userEmail[0]?.toUpperCase()}</span>
          </div>
          <p className="text-xs text-muted-foreground truncate">{userEmail}</p>
        </div>
        <button onClick={handleLogout}
          className="flex items-center gap-3 w-full px-3 py-2 rounded-xl text-sm text-muted-foreground hover:bg-white/5 hover:text-foreground transition-colors">
          <LogOut className="w-4 h-4" /> Cerrar sesión
        </button>
      </div>
    </aside>
  )
}
