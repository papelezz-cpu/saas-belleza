import Image from 'next/image'

interface Props {
  /** Tamaño del logo en px (cuadrado) */
  size?: number
  /** Variante: 'mark' = solo el icono B, 'full' = icono + texto */
  variant?: 'mark' | 'full'
  /** Clases adicionales para el contenedor */
  className?: string
}

/**
 * Logo oficial de Bfour Studio.
 * Coloca el archivo en /public/bfour-logo.png para que aparezca.
 * Mientras no exista el archivo, muestra el monograma de texto como fallback.
 */
export function BfourLogo({ size = 32, variant = 'mark', className }: Props) {
  return (
    <div
      className={className}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        flexShrink: 0,
      }}
    >
      {/* Icono del logo */}
      <div style={{
        width: size,
        height: size,
        flexShrink: 0,
        position: 'relative',
        borderRadius: Math.round(size * 0.25),
        overflow: 'hidden',
        background: 'transparent',
      }}>
        <Image
          src="/bfour-logo.png"
          alt="Bfour Studio"
          fill
          style={{ objectFit: 'contain' }}
          priority
        />
      </div>

      {/* Texto del logotipo (solo en variante 'full') */}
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
