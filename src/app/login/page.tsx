import { LoginForm } from '@/components/auth/LoginForm'
import { Scissors } from 'lucide-react'

export default function LoginPage() {
  return (
    <main
      className="min-h-screen h-full"
      style={{
        display: 'grid',
        gridTemplateColumns: '1.05fr 1fr',
        background: 'var(--bg)',
        color: 'var(--fg)',
        overflow: 'hidden',
      }}
    >
      {/* LEFT — editorial panel */}
      <div
        style={{
          position: 'relative',
          padding: '48px 56px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          borderRight: '1px solid var(--line-soft)',
          overflow: 'hidden',
          minHeight: '100vh',
        }}
      >
        {/* Accent glow */}
        <div style={{
          position: 'absolute',
          inset: 'auto -20% -30% -20%',
          height: '60%',
          background: 'radial-gradient(60% 80% at 30% 100%, var(--ds-accent-glow), transparent 70%)',
          filter: 'blur(20px)',
          pointerEvents: 'none',
        }} />
        {/* Grain texture */}
        <div style={{
          position: 'absolute',
          inset: 0,
          opacity: 0.04,
          backgroundImage: "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='200' height='200' filter='url(%23n)'/></svg>\")",
          pointerEvents: 'none',
        }} />

        {/* Logo */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10,
            background: 'linear-gradient(135deg, var(--grad-1), var(--grad-2))',
            display: 'grid', placeItems: 'center',
            color: 'var(--ds-accent-fg)',
            boxShadow: 'var(--shadow-accent)',
          }}>
            <Scissors size={18} />
          </div>
          <div style={{ lineHeight: 1.1 }}>
            <span style={{ fontFamily: 'var(--font-fraunces)', fontSize: 18, fontWeight: 600, letterSpacing: '-.01em', display: 'block' }}>
              BeautySaaS
            </span>
            <span className="t-eyebrow" style={{ fontSize: 10 }}>Studio</span>
          </div>
        </div>

        {/* Hero quote */}
        <div style={{ position: 'relative', maxWidth: 520 }}>
          <p className="t-eyebrow" style={{ marginBottom: 28 }}>
            Para barberos, estilistas y maestros del oficio
          </p>
          <h1
            className="t-display"
            style={{ fontSize: 'clamp(36px, 4vw, 60px)', margin: 0, color: 'var(--fg)', lineHeight: 1.05 }}
          >
            Tu agenda, tu fila<br />y tus ingresos —{' '}
            <em style={{ fontStyle: 'italic', color: 'var(--ds-accent-2)', fontWeight: 400 }}>
              en un solo lugar.
            </em>
          </h1>
          <p style={{ marginTop: 24, color: 'var(--fg-2)', fontSize: 15, maxWidth: 460, lineHeight: 1.6 }}>
            Una plataforma para que tu negocio funcione sin estrés y tus clientes reserven con un toque.
          </p>
        </div>

        {/* Footer meta */}
        <div style={{
          position: 'relative',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          color: 'var(--fg-muted)',
          fontSize: 12,
        }}>
          <span>© 2025 BeautySaaS · Hecho en México</span>
          <div style={{ display: 'flex', gap: 12 }}>
            <span>Soporte</span>
            <span>·</span>
            <span>Términos</span>
            <span>·</span>
            <span>Privacidad</span>
          </div>
        </div>
      </div>

      {/* RIGHT — auth form */}
      <div
        style={{
          padding: '48px 56px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          background: 'linear-gradient(180deg, transparent, rgba(0,0,0,.2))',
          minHeight: '100vh',
        }}
      >
        <div style={{ maxWidth: 380, width: '100%', margin: '0 auto' }}>
          <div style={{ marginBottom: 32 }}>
            <p className="t-eyebrow" style={{ marginBottom: 8 }}>Iniciar sesión</p>
            <h2 className="t-display" style={{ fontSize: 32, margin: 0 }}>
              Bienvenida{' '}
              <em style={{ fontStyle: 'italic', color: 'var(--ds-accent-2)', fontWeight: 400 }}>
                de vuelta.
              </em>
            </h2>
            <p style={{ marginTop: 10, color: 'var(--fg-muted)', fontSize: 14 }}>
              Entra para gestionar tu día y atender a tus clientes.
            </p>
          </div>

          <LoginForm />

          <div style={{ marginTop: 24, paddingTop: 20, borderTop: '1px solid var(--line-soft)' }}>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--fg-muted)' }}>
              ¿Aún no tienes cuenta?{' '}
              <a href="#" style={{ color: 'var(--fg)', fontWeight: 500 }}>
                Empieza tu prueba →
              </a>
            </p>
          </div>
        </div>
      </div>
    </main>
  )
}
