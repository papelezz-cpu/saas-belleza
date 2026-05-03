import { LoginForm } from '@/components/auth/LoginForm'

/* ── Bfour Studio — Login premium ────────────────────────────── */
export default function LoginPage() {
  return (
    <div style={{
      minHeight: '100vh', display: 'flex',
      background: '#0A0A0A', color: '#FFFFFF',
      fontFamily: '"Inter", -apple-system, system-ui, sans-serif',
      WebkitFontSmoothing: 'antialiased',
    }}>

      {/* ── Panel izquierdo: Brand identity ─────────────────── */}
      <div className="desktop-only" style={{
        width: '50%', maxWidth: 560, flexShrink: 0,
        flexDirection: 'column', position: 'relative', overflow: 'hidden',
        borderRight: '1px solid rgba(198,161,91,.08)',
        padding: '56px 64px',
      }}>
        {/* Glow ambiental */}
        <div style={{
          position: 'absolute', bottom: '-10%', left: '-5%',
          width: '65%', height: '55%',
          background: 'radial-gradient(ellipse, rgba(198,161,91,.07) 0%, transparent 65%)',
          pointerEvents: 'none',
        }} />
        <div style={{
          position: 'absolute', top: '5%', right: '-10%',
          width: '50%', height: '45%',
          background: 'radial-gradient(ellipse, rgba(198,161,91,.04) 0%, transparent 65%)',
          pointerEvents: 'none',
        }} />

        {/* Logo Bfour Studio */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 16 }}>
          {/* Monograma B */}
          <div style={{
            width: 44, height: 44, borderRadius: 12, flexShrink: 0,
            background: 'linear-gradient(135deg, rgba(198,161,91,.15), rgba(198,161,91,.06))',
            border: '1px solid rgba(198,161,91,.25)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <span style={{
              fontFamily: '"Cormorant Garamond", Georgia, serif',
              fontSize: 26, fontWeight: 700, color: '#C6A15B',
              letterSpacing: '-.03em', lineHeight: 1,
            }}>B</span>
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
              <span style={{
                fontFamily: '"Cormorant Garamond", Georgia, serif',
                fontSize: 22, fontWeight: 600, color: '#FFFFFF',
                letterSpacing: '-.02em',
              }}>Bfour</span>
              <span style={{
                fontSize: 11, fontWeight: 700, letterSpacing: '.2em',
                textTransform: 'uppercase', color: '#C6A15B',
              }}>STUDIO</span>
            </div>
            <p style={{ fontSize: 9.5, color: 'rgba(198,161,91,.5)', fontWeight: 600, letterSpacing: '.12em', textTransform: 'uppercase', marginTop: 1 }}>
              Sistema de Gestion
            </p>
          </div>
        </div>

        {/* Hero */}
        <div style={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <p style={{
            fontSize: 10, fontWeight: 700, letterSpacing: '.18em',
            textTransform: 'uppercase', color: '#C6A15B', marginBottom: 24,
            opacity: .8,
          }}>
            Para barberias y salones de belleza
          </p>
          <h1 style={{
            fontFamily: '"Cormorant Garamond", Georgia, serif',
            fontSize: 'clamp(44px, 4.2vw, 60px)',
            fontWeight: 600, letterSpacing: '-.03em', lineHeight: 1.06,
            color: '#FFFFFF', marginBottom: 24,
          }}>
            Tu negocio,<br />
            <em style={{ fontStyle: 'italic', color: '#C6A15B' }}>elevado.</em>
          </h1>
          <p style={{
            fontSize: 15, lineHeight: 1.75,
            color: 'rgba(255,255,255,.38)',
            maxWidth: 360,
          }}>
            La plataforma que combina tecnologia elegante con la experiencia premium que tu negocio merece.
          </p>
        </div>

        {/* Feature dots */}
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {[
            'Agenda y citas con calendario visual',
            'Reservas en linea sin registro de tus clientes',
            'Ingresos y reportes en tiempo real',
          ].map(f => (
            <div key={f} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{
                width: 4, height: 4, borderRadius: '50%',
                background: '#C6A15B', flexShrink: 0, opacity: .7,
              }} />
              <p style={{ fontSize: 13, color: 'rgba(255,255,255,.30)', lineHeight: 1.4 }}>{f}</p>
            </div>
          ))}
        </div>

        <p style={{ position: 'relative', marginTop: 40, fontSize: 11, color: 'rgba(255,255,255,.12)' }}>
          © 2025 Bfour Studio
        </p>
      </div>

      {/* ── Panel derecho: Formulario ────────────────────────── */}
      <div style={{
        flex: 1, display: 'flex', alignItems: 'center',
        justifyContent: 'center', padding: '48px 40px',
      }}>
        <div style={{ width: '100%', maxWidth: 380 }}>

          {/* Logo mobile */}
          <div className="mobile-only" style={{
            display: 'flex', flexDirection: 'row', alignItems: 'center',
            gap: 14, marginBottom: 48, justifyContent: 'center',
          }}>
            <div style={{
              width: 40, height: 40, borderRadius: 11,
              background: 'rgba(198,161,91,.1)',
              border: '1px solid rgba(198,161,91,.2)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <span style={{ fontFamily: '"Cormorant Garamond", Georgia, serif', fontSize: 24, fontWeight: 700, color: '#C6A15B' }}>B</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
              <span style={{ fontFamily: '"Cormorant Garamond", Georgia, serif', fontSize: 20, fontWeight: 600, color: '#FFF' }}>Bfour</span>
              <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.18em', textTransform: 'uppercase', color: '#C6A15B' }}>STUDIO</span>
            </div>
          </div>

          {/* Heading */}
          <div style={{ marginBottom: 40 }}>
            <p style={{
              fontSize: 10, fontWeight: 700, letterSpacing: '.16em',
              textTransform: 'uppercase', color: 'rgba(198,161,91,.6)',
              marginBottom: 14,
            }}>
              Acceso al panel
            </p>
            <h2 style={{
              fontFamily: '"Cormorant Garamond", Georgia, serif',
              fontSize: 34, fontWeight: 600, color: '#FFFFFF',
              letterSpacing: '-.025em', lineHeight: 1.1, marginBottom: 10,
            }}>
              Bienvenido<br />de vuelta.
            </h2>
            <p style={{ fontSize: 13, color: 'rgba(255,255,255,.30)', lineHeight: 1.6 }}>
              Ingresa tus datos para acceder a tu panel de gestion.
            </p>
          </div>

          {/* Form card */}
          <div style={{
            background: '#111111',
            borderRadius: 16,
            padding: '32px 28px',
            boxShadow: '0 4px 40px rgba(0,0,0,.6), 0 0 0 1px rgba(255,255,255,.05)',
          }}>
            <LoginForm />
          </div>

          <p style={{ marginTop: 28, textAlign: 'center', fontSize: 11, color: 'rgba(255,255,255,.14)' }}>
            Acceso exclusivo para administradores registrados
          </p>
        </div>
      </div>
    </div>
  )
}
