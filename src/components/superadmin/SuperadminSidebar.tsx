'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { LayoutDashboard, Building2, LogOut, Scissors, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'

const NAV = [
  { href: '/superadmin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/superadmin/tenants',   label: 'Negocios',  icon: Building2 },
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
    <aside style={{
      width: 220, flexShrink: 0,
      display: 'flex', flexDirection: 'column',
      background: 'var(--sidebar-bg)',
      borderRight: '1px solid var(--sidebar-border)',
      height: '100vh', position: 'sticky', top: 0,
      transition: 'background .25s ease',
    }}>
      {/* Logo */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '20px 16px 18px',
        borderBottom: '1px solid var(--sidebar-border)',
      }}>
        <div style={{
          width: 30, height: 30, borderRadius: 8,
          background: 'var(--accent-subtle-2)',
          border: '1px solid var(--border-strong)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Scissors style={{ width: 13, height: 13, color: 'var(--accent)' }} />
        </div>
        <div>
          <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--sidebar-text-active)', lineHeight: 1.2 }}>
            BeautySaaS
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}>
            <ShieldCheck style={{ width: 9, height: 9, color: 'var(--accent)' }} />
            <span style={{ fontSize: 9, color: 'var(--accent)', fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase' }}>
              Superadmin
            </span>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav style={{ flex: 1, padding: '6px 10px' }}>
        <p className="nav-section">Sistema</p>
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + '/')
          return (
            <Link key={href} href={href} style={{
              display: 'flex', alignItems: 'center', gap: 9,
              padding: '8px 10px', borderRadius: 8, marginBottom: 1,
              fontSize: 13, fontWeight: active ? 500 : 400,
              color: active ? 'var(--sidebar-text-active)' : 'var(--sidebar-text)',
              background: active ? 'var(--sidebar-active-bg)' : 'transparent',
              border: `1px solid ${active ? 'var(--accent-subtle-2)' : 'transparent'}`,
              textDecoration: 'none', transition: 'background .15s, color .15s',
            }}>
              <Icon style={{ width: 14, height: 14, color: active ? 'var(--sidebar-active-accent)' : 'var(--sidebar-text)', flexShrink: 0 }} />
              {label}
            </Link>
          )
        })}
      </nav>

      {/* Footer */}
      <div style={{ borderTop: '1px solid var(--sidebar-border)', padding: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 6px' }}>
          <div style={{
            width: 26, height: 26, borderRadius: '50%',
            background: 'var(--accent-subtle-2)', border: '1px solid var(--border-strong)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 10, fontWeight: 700, color: 'var(--accent)',
          }}>
            {userEmail[0]?.toUpperCase()}
          </div>
          <p style={{ fontSize: 11, color: 'var(--sidebar-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {userEmail}
          </p>
        </div>
        <button onClick={logout} style={{
          display: 'flex', alignItems: 'center', gap: 8,
          width: '100%', padding: '7px 8px', borderRadius: 7,
          border: 'none', background: 'transparent',
          color: 'var(--sidebar-text)', cursor: 'pointer', fontSize: 12,
          fontFamily: 'inherit', transition: 'background .15s, color .15s',
        }}>
          <LogOut style={{ width: 12, height: 12 }} /> Cerrar sesion
        </button>
      </div>
    </aside>
  )
}
