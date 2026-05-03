'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { LayoutDashboard, Building2, LogOut, Scissors, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'

const NAV = [
  { href: '/superadmin/dashboard', label: 'Dashboard',  icon: LayoutDashboard },
  { href: '/superadmin/tenants',   label: 'Negocios',   icon: Building2 },
]

export function SuperadminSidebar({ userEmail }: { userEmail: string }) {
  const pathname = usePathname()
  const router   = useRouter()

  async function logout() {
    const sb = createClient()
    await sb.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <aside className="w-[220px] shrink-0 flex flex-col bg-[#09090b] border-r border-[#27272a] h-screen sticky top-0">
      {/* Logo */}
      <div className="flex items-center gap-2.5 px-4 h-14 border-b border-[#27272a]">
        <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-violet-600/20 border border-violet-500/30 shrink-0">
          <Scissors className="w-3.5 h-3.5 text-violet-400" />
        </div>
        <div>
          <p className="text-sm font-semibold text-white leading-none">BeautySaaS</p>
          <div className="flex items-center gap-1 mt-0.5">
            <ShieldCheck className="w-2.5 h-2.5 text-violet-400" />
            <p className="text-[10px] text-violet-400 font-medium">Superadmin</p>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 py-4 px-2 space-y-0.5">
        <div className="section-label">Sistema</div>
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + '/')
          return (
            <Link key={href} href={href}
              className={cn(
                'flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors',
                active ? 'bg-violet-600/15 text-violet-300 font-medium' : 'text-[#a1a1aa] hover:bg-[#18181b] hover:text-white'
              )}>
              <Icon className={cn('w-4 h-4 shrink-0', active ? 'text-violet-400' : 'text-[#52525b]')} />
              {label}
            </Link>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="p-2 border-t border-[#27272a]">
        <div className="flex items-center gap-2 px-2 py-2 mb-1">
          <div className="w-6 h-6 rounded-full bg-violet-600/20 border border-violet-500/30 flex items-center justify-center text-[10px] font-bold text-violet-400 shrink-0">
            {userEmail[0]?.toUpperCase()}
          </div>
          <p className="text-xs text-[#71717a] truncate">{userEmail}</p>
        </div>
        <button onClick={logout}
          className="flex items-center gap-2 w-full px-2 py-2 rounded-lg text-xs text-[#71717a] hover:bg-[#27272a] hover:text-white transition-colors">
          <LogOut className="w-3.5 h-3.5" /> Cerrar sesión
        </button>
      </div>
    </aside>
  )
}
