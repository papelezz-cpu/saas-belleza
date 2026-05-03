import Image from 'next/image'

interface Props {
  size?: number
  variant?: 'mark' | 'full'
  className?: string
}

export function BfourLogo({ size = 32, variant = 'mark', className }: Props) {
  return (
    <div
      className={className}
      style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}
    >
      {/* Logo image — sin fill, dimensiones explícitas */}
      <Image
        src="/bfour-logo.png"
        alt="Bfour Studio"
        width={size}
        height={size}
        style={{ objectFit: 'contain', flexShrink: 0 }}
        priority
      />

      {/* Wordmark — solo en variante 'full' */}
      {variant === 'full' && (
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 5, flexShrink: 0 }}>
          <span style={{
            fontFamily: 'var(--font-display), "Cormorant Garamond", Georgia, serif',
            fontSize: Math.round(size * 0.55),
            fontWeight: 600,
            color: 'var(--sidebar-text-active, #FFFFFF)',
            letterSpacing: '-.02em',
            lineHeight: 1,
          }}>
            Bfour
          </span>
          <span style={{
            fontSize: Math.round(size * 0.26),
            fontWeight: 700,
            letterSpacing: '.18em',
            textTransform: 'uppercase' as const,
            color: 'var(--gold, #C6A15B)',
            opacity: .85,
            lineHeight: 1,
          }}>
            STUDIO
          </span>
        </div>
      )}
    </div>
  )
}
