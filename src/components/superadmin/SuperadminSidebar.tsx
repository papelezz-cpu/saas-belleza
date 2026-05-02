'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { LayoutDashboard, Building2, LogOut, Scissors, ShieldCheck } from 'lucide-react'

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
        }}>
          <Scissors size={16} />
        </div>
        <div style={{ lineHeight: 1.1 }}>
          <span style={{ fontFamily: 'var(--font-fraunces)', fontSize: 16, fontWeight: 600, display: 'block', letterSpacing: '-.01em' }}>
            BeautySaaS
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 2 }}>
            <ShieldCheck size={10} style={{ color: 'var(--ds-accent)' }} />
            <span className="t-eyebrow" style={{ fontSize: 9, color: 'var(--ds-accent)' }}>Superadmin</span>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <p className="t-eyebrow" style={{ padding: '8px 8px 6px', fontSize: 10 }}>Sistema</p>
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + '/')
          return (
            <Link
              key={href}
              href={href}
              style={{
                display: 'flex', alignItems: 'center', gap: 10,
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
              <Icon size={14} style={{ color: active ? 'var(--ds-accent)' : 'var(--fg-muted)', flexShrink: 0 }} />
              {label}
            </Link>
          )
        })}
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
            }}>
              {userEmail[0]?.toUpperCase()}
            </div>
            <p className="t-meta" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 130 }}>
              {userEmail}
            </p>
          </div>
          <button
            onClick={handleLogout}
            title="Cerrar sesión"
            style={{
              width: 30, height: 30, borderRadius: 8,
              display: 'grid', placeItems: 'center',
              background: 'transparent', border: 'none',
              color: 'var(--fg-muted)', cursor: 'pointer',
            }}
          >
            <LogOut size={13} />
          </button>
        </div>
      </div>
    </aside>
  )
}
