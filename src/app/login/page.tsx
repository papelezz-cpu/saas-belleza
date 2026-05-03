import { LoginForm } from '@/components/auth/LoginForm'
import { Scissors } from 'lucide-react'

export default function LoginPage() {
  return (
    <div
      className="min-h-screen flex"
      style={{ background: '#0D0D0D', color: '#FFFFFF' }}
    >
      {/* ── Izquierda: branding ─────────────────────────────── */}
      <div className="hidden lg:flex flex-col w-[480px] shrink-0 relative overflow-hidden"
        style={{ borderRight: '1px solid rgba(198,161,91,.12)' }}>

        {/* Gradiente sutil */}
        <div className="absolute inset-0 pointer-events-none"
          style={{ background: 'radial-gradient(ellipse 80% 60% at 20% 80%, rgba(198,161,91,.06) 0%, transparent 70%)' }} />

        <div className="relative z-10 flex flex-col h-full p-14">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-9 h-9 rounded-lg shrink-0"
              style={{ background: 'rgba(198,161,91,.10)', border: '1px solid rgba(198,161,91,.25)' }}>
              <Scissors className="w-4 h-4" style={{ color: '#C6A15B' }} />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-wide" style={{ color: '#FFFFFF' }}>BeautySaaS</p>
              <p className="text-xs tracking-widest uppercase" style={{ color: 'rgba(198,161,91,.7)', fontSize: 9 }}>Premium Platform</p>
            </div>
          </div>

          {/* Hero */}
          <div className="flex-1 flex flex-col justify-center">
            <p className="text-xs font-semibold tracking-widest uppercase mb-6"
              style={{ color: '#C6A15B', letterSpacing: '.14em' }}>
              Para barberias y salones de belleza
            </p>
            <h1 style={{
              fontFamily: 'var(--font-playfair), Georgia, serif',
              fontSize: 42,
              fontWeight: 600,
              letterSpacing: '-.02em',
              lineHeight: 1.18,
              color: '#FFFFFF',
              marginBottom: 24,
            }}>
              Tu negocio,<br />
              <span style={{ color: '#C6A15B' }}>elevado.</span>
            </h1>
            <p style={{ color: 'rgba(255,255,255,.5)', fontSize: 15, lineHeight: 1.7, maxWidth: 360 }}>
              La plataforma que combina la experiencia de un producto premium con la
              potencia de un SaaS moderno.
            </p>

            {/* Feature list */}
            <div className="mt-10 space-y-3.5">
              {[
                'Agenda inteligente con calendario visual',
                'Reservas en linea sin fricciones para tus clientes',
                'Control de ingresos y reportes en tiempo real',
                'Gestion de equipo y servicios en un solo lugar',
              ].map(feat => (
                <div key={feat} className="flex items-start gap-3">
                  <div className="mt-1.5 w-1 h-1 rounded-full shrink-0" style={{ background: '#C6A15B' }} />
                  <p style={{ color: 'rgba(255,255,255,.45)', fontSize: 13, lineHeight: 1.5 }}>{feat}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Footer */}
          <p style={{ color: 'rgba(255,255,255,.18)', fontSize: 11 }}>
            &copy; 2025 BeautySaaS
          </p>
        </div>
      </div>

      {/* ── Derecha: formulario ──────────────────────────────── */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-[380px]">

          {/* Logo mobile */}
          <div className="lg:hidden flex items-center gap-2.5 mb-10">
            <div className="flex items-center justify-center w-8 h-8 rounded-lg"
              style={{ background: 'rgba(198,161,91,.10)', border: '1px solid rgba(198,161,91,.25)' }}>
              <Scissors className="w-3.5 h-3.5" style={{ color: '#C6A15B' }} />
            </div>
            <p className="font-semibold" style={{ color: '#FFFFFF' }}>BeautySaaS</p>
          </div>

          {/* Heading */}
          <div className="mb-9">
            <h2 style={{
              fontFamily: 'var(--font-playfair), Georgia, serif',
              fontSize: 28,
              fontWeight: 600,
              color: '#FFFFFF',
              letterSpacing: '-.02em',
              marginBottom: 8,
            }}>
              Bienvenido de vuelta
            </h2>
            <p style={{ color: 'rgba(255,255,255,.4)', fontSize: 14 }}>
              Ingresa tus datos para acceder a tu panel
            </p>
          </div>

          {/* Card del form */}
          <div style={{
            background: '#141414',
            border: '1px solid rgba(255,255,255,.08)',
            borderRadius: 14,
            padding: 28,
            boxShadow: '0 8px 40px rgba(0,0,0,.5)',
          }}>
            <LoginForm />
          </div>

          <p className="mt-6 text-center" style={{ color: 'rgba(255,255,255,.2)', fontSize: 12 }}>
            Acceso exclusivo para administradores
          </p>
        </div>
      </div>
    </div>
  )
}
