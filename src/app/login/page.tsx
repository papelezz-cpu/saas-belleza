import { LoginForm } from '@/components/auth/LoginForm'
import { Scissors, Star, Calendar, Users } from 'lucide-react'

export default function LoginPage() {
  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#f5f6fa]">

      {/* ── Panel izquierdo: branding ─────────────────────────── */}
      <div className="relative hidden md:flex md:w-[420px] lg:w-[480px] shrink-0 flex-col bg-[#1a1a2e] overflow-hidden">
        {/* Degradado decorativo */}
        <div className="absolute inset-0 bg-gradient-to-br from-[#1a1a2e] via-[#16213e] to-[#0f3460] pointer-events-none" />
        <div className="absolute top-0 right-0 w-72 h-72 bg-violet-600/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-56 h-56 bg-purple-500/8 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col h-full p-10">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-violet-600 shadow-lg shadow-violet-600/30">
              <Scissors className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="font-bold text-lg text-white tracking-tight">BeautySaaS</p>
              <p className="text-[11px] text-violet-300 font-medium tracking-widest uppercase">Panel de Gestion</p>
            </div>
          </div>

          {/* Contenido central */}
          <div className="flex-1 flex flex-col justify-center">
            <p className="text-sm font-semibold text-violet-400 uppercase tracking-widest mb-4">
              Para barberias y esteticas
            </p>
            <h1 className="text-4xl font-bold text-white leading-[1.2] mb-6">
              Gestiona tu negocio<br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-400 to-purple-300">
                desde cualquier lugar.
              </span>
            </h1>
            <p className="text-[#8892b0] text-[15px] leading-relaxed mb-10 max-w-sm">
              Agenda de citas, control de tu equipo, reservas en linea y reporte de ingresos en un solo lugar.
            </p>

            {/* Features */}
            <div className="space-y-4">
              {[
                { icon: Calendar, text: 'Agenda y citas en tiempo real' },
                { icon: Users,    text: 'Gestion de equipo y servicios' },
                { icon: Star,     text: 'Reservas en linea sin registro' },
              ].map(({ icon: Icon, text }) => (
                <div key={text} className="flex items-center gap-3">
                  <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-violet-600/20 border border-violet-500/20 shrink-0">
                    <Icon className="w-3.5 h-3.5 text-violet-400" />
                  </div>
                  <span className="text-[13px] text-[#8892b0]">{text}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Footer */}
          <p className="text-xs text-[#4a5568]">© 2025 BeautySaaS</p>
        </div>
      </div>

      {/* ── Panel derecho: formulario ─────────────────────────── */}
      <div className="flex-1 flex items-center justify-center p-6 md:p-10">
        <div className="w-full max-w-[400px]">

          {/* Logo mobile */}
          <div className="flex items-center justify-center gap-2.5 mb-10 md:hidden">
            <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-violet-600 shadow-lg shadow-violet-600/30">
              <Scissors className="w-4.5 h-4.5 text-white" />
            </div>
            <div>
              <p className="font-bold text-base text-gray-900">BeautySaaS</p>
              <p className="text-[10px] text-violet-600 font-semibold tracking-widest uppercase">Panel de Gestion</p>
            </div>
          </div>

          {/* Titulo */}
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-1.5">Bienvenido de vuelta</h2>
            <p className="text-sm text-gray-500">Ingresa tus datos para acceder a tu panel</p>
          </div>

          {/* Card del formulario */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 md:p-7">
            <LoginForm />
          </div>

          <p className="text-center text-xs text-gray-400 mt-6">
            Acceso exclusivo para administradores registrados
          </p>
        </div>
      </div>
    </div>
  )
}
