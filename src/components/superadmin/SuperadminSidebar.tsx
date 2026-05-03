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
    <aside className="hidden md:flex w-[220px] shrink-0 flex-col bg-[#1a1a2e] h-screen sticky top-0">
      <div className="flex items-center gap-3 px-5 py-5 border-b border-white/8">
        <div className="flex items-center justify-center w-8 h-8 rounded-xl bg-violet-600 shrink-0">
          <Scissors className="w-4 h-4 text-white" />
        </div>
        <div>
          <p className="text-sm font-bold text-white">BeautySaaS</p>
          <div className="flex items-center gap-1 mt-0.5">
            <ShieldCheck className="w-3 h-3 text-violet-400" />
            <p className="text-[10px] text-violet-400 font-semibold tracking-wider uppercase">Superadmin</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 py-3 px-3 space-y-0.5">
        <p className="section-label">Sistema</p>
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + '/')
          return (
            <Link key={href} href={href}
              className={cn(
                'flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] transition-colors',
                active
                  ? 'bg-violet-600/20 text-white font-semibold border border-violet-500/20'
                  : 'text-white/50 hover:bg-white/8 hover:text-white'
              )}>
              <Icon className={cn('w-4 h-4 shrink-0', active ? 'text-violet-400' : 'text-white/30')} />
              {label}
            </Link>
          )
        })}
      </nav>

      <div className="px-3 py-3 border-t border-white/8">
        <div className="flex items-center gap-2 px-2 py-2 mb-1">
          <div className="w-7 h-7 rounded-full bg-violet-600/30 flex items-center justify-center text-xs font-bold text-violet-300">
            {userEmail[0]?.toUpperCase()}
          </div>
          <p className="text-xs text-white/40 truncate">{userEmail}</p>
        </div>
        <button onClick={logout}
          className="flex items-center gap-2 w-full px-2 py-2 rounded-lg text-xs text-white/40 hover:text-white hover:bg-white/8 transition-colors">
          <LogOut className="w-3.5 h-3.5" /> Cerrar sesion
        </button>
      </div>
    </aside>
  )
}
