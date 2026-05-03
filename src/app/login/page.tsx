import { LoginForm } from '@/components/auth/LoginForm'
import { Scissors } from 'lucide-react'

export default function LoginPage() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', background: '#0A0A0A', color: '#F5F5F5' }}>

      {/* ── Izquierda: branding ─────────────────────────────── */}
      <div
        className="desktop-only"
        style={{
          width: '50%', maxWidth: 560, flexShrink: 0,
          display: 'flex', flexDirection: 'column',
          position: 'relative', overflow: 'hidden',
          borderRight: '1px solid rgba(198,161,91,.08)',
          padding: '52px 64px',
        }}
      >
        {/* Glow environment */}
        <div style={{
          position: 'absolute', bottom: '-20%', left: '-10%',
          width: '70%', height: '70%',
          background: 'radial-gradient(ellipse, rgba(198,161,91,.07) 0%, transparent 65%)',
          pointerEvents: 'none',
        }} />
        <div style={{
          position: 'absolute', top: '10%', right: '-15%',
          width: '50%', height: '50%',
          background: 'radial-gradient(ellipse, rgba(198,161,91,.04) 0%, transparent 65%)',
          pointerEvents: 'none',
        }} />

        {/* Logo */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10, flexShrink: 0,
            background: 'rgba(198,161,91,.09)',
            border: '1px solid rgba(198,161,91,.20)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Scissors style={{ width: 16, height: 16, color: '#C6A15B' }} />
          </div>
          <div>
            <p style={{ fontSize: 15, fontWeight: 600, color: '#F5F5F5', letterSpacing: '-.01em', lineHeight: 1.2 }}>
              BeautySaaS
            </p>
            <p style={{ fontSize: 9.5, color: 'rgba(198,161,91,.6)', fontWeight: 600, letterSpacing: '.14em', textTransform: 'uppercase', marginTop: 1 }}>
              Premium Platform
            </p>
          </div>
        </div>

        {/* Hero */}
        <div style={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', paddingTop: 0 }}>
          <p style={{
            fontSize: 10, fontWeight: 700, letterSpacing: '.18em',
            textTransform: 'uppercase', color: '#C6A15B',
            marginBottom: 28,
          }}>
            Para barberias y salones de belleza
          </p>
          <h1 style={{
            fontFamily: 'var(--font-playfair), Georgia, serif',
            fontSize: 'clamp(42px, 4vw, 58px)',
            fontWeight: 600,
            letterSpacing: '-.03em',
            lineHeight: 1.08,
            color: '#F5F5F5',
            marginBottom: 28,
          }}>
            Tu negocio,<br />
            <span style={{ color: '#C6A15B' }}>elevado.</span>
          </h1>
          <p style={{
            fontSize: 15,
            lineHeight: 1.75,
            color: 'rgba(255,255,255,.38)',
            maxWidth: 380,
          }}>
            La plataforma que combina experiencia premium con potencia SaaS.
          </p>
        </div>

        {/* Features */}
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 16, paddingBottom: 4 }}>
          {[
            'Agenda con calendario visual e historial',
            'Reservas en linea sin fricciones',
            'Ingresos y reportes en tiempo real',
          ].map(feat => (
            <div key={feat} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{
                width: 5, height: 5, borderRadius: '50%', flexShrink: 0,
                background: '#C6A15B', opacity: .7,
              }} />
              <p style={{ fontSize: 13, color: 'rgba(255,255,255,.32)', lineHeight: 1.4 }}>{feat}</p>
            </div>
          ))}
        </div>

        {/* Footer */}
        <p style={{ position: 'relative', marginTop: 40, fontSize: 11, color: 'rgba(255,255,255,.14)', letterSpacing: '.02em' }}>
          &copy; 2025 BeautySaaS
        </p>
      </div>

      {/* ── Derecha: formulario ──────────────────────────────── */}
      <div style={{
        flex: 1,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '48px 40px',
      }}>
        <div style={{ width: '100%', maxWidth: 380 }}>

          {/* Logo mobile */}
          <div className="mobile-only" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 48, justifyContent: 'center', display: 'flex' }}>
            <div style={{ width: 32, height: 32, borderRadius: 9, background: 'rgba(198,161,91,.09)', border: '1px solid rgba(198,161,91,.20)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Scissors style={{ width: 14, height: 14, color: '#C6A15B' }} />
            </div>
            <p style={{ fontSize: 15, fontWeight: 600, color: '#F5F5F5' }}>BeautySaaS</p>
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
              fontFamily: 'var(--font-playfair), Georgia, serif',
              fontSize: 32,
              fontWeight: 600,
              color: '#F5F5F5',
              letterSpacing: '-.025em',
              lineHeight: 1.15,
              marginBottom: 10,
            }}>
              Bienvenido<br />de vuelta.
            </h2>
            <p style={{ fontSize: 13, color: 'rgba(255,255,255,.32)', lineHeight: 1.6 }}>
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

          <p style={{ marginTop: 28, textAlign: 'center', fontSize: 11, color: 'rgba(255,255,255,.16)', letterSpacing: '.02em' }}>
            Acceso exclusivo para administradores registrados
          </p>
        </div>
      </div>
    </div>
  )
}
