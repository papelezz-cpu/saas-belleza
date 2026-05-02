import { type LucideIcon } from 'lucide-react'

interface Props {
  eyebrow:  string
  title:    string
  children?: React.ReactNode
}

export function PageHeader({ eyebrow, title, children }: Props) {
  return (
    <header style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', paddingTop: 28, paddingBottom: 4 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <p className="t-eyebrow">{eyebrow}</p>
        <h1 style={{ fontFamily: 'var(--font-fraunces)', fontSize: 26, fontWeight: 600, letterSpacing: '-.01em', margin: 0 }}>
          {title}
        </h1>
      </div>
      {children && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {children}
        </div>
      )}
    </header>
  )
}
