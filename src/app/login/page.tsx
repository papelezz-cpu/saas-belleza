import { LoginForm } from '@/components/auth/LoginForm'
import { Scissors } from 'lucide-react'

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-[#09090b] flex">

      {/* Panel izquierdo — branding */}
      <div className="hidden lg:flex flex-col w-[480px] shrink-0 bg-[#18181b] border-r border-[#27272a] p-12 relative overflow-hidden">
        {/* Glow de fondo */}
        <div className="absolute -top-32 -left-32 w-96 h-96 bg-violet-600/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-80 h-80 bg-violet-800/8 rounded-full blur-3xl pointer-events-none" />

        {/* Logo */}
        <div className="flex items-center gap-3 relative z-10">
          <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-violet-600/20 border border-violet-500/30">
            <Scissors className="w-4 h-4 text-violet-400" />
          </div>
          <span className="font-semibold text-base text-white">BeautySaaS</span>
        </div>

        {/* Hero */}
        <div className="flex-1 flex flex-col justify-center relative z-10">
          <p className="text-xs font-semibold text-violet-400 uppercase tracking-widest mb-4">
            Para negocios de belleza
          </p>
          <h1 className="text-4xl font-bold text-white leading-[1.15] mb-5">
            Gestiona tu agenda,<br />
            <span className="text-violet-400">tu equipo</span> y<br />
            tus ingresos.
          </h1>
          <p className="text-[#71717a] text-[15px] leading-relaxed max-w-sm">
            Todo lo que necesitas para administrar tu barbería, estética o salón de belleza en un solo lugar.
          </p>
        </div>

        {/* Feature list */}
        <div className="relative z-10 space-y-3">
          {[
            'Agenda de citas con vista diaria, semanal y mensual',
            'Reservas en línea para tus clientes sin registro',
            'Control de ingresos y reportes de ventas',
            'Gestión de equipo y servicios asignados',
          ].map((feat) => (
            <div key={feat} className="flex items-center gap-3">
              <div className="w-1.5 h-1.5 rounded-full bg-violet-500 shrink-0" />
              <span className="text-[13px] text-[#a1a1aa]">{feat}</span>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="relative z-10 mt-10 pt-6 border-t border-[#27272a]">
          <p className="text-xs text-[#52525b]">© 2025 BeautySaaS · Todos los derechos reservados</p>
        </div>
      </div>

      {/* Panel derecho — formulario */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-[380px]">

          {/* Logo mobile */}
          <div className="flex items-center gap-2 mb-10 lg:hidden">
            <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-violet-600/20 border border-violet-500/30">
              <Scissors className="w-3.5 h-3.5 text-violet-400" />
            </div>
            <span className="font-semibold text-sm text-white">BeautySaaS</span>
          </div>

          <div className="mb-8">
            <h2 className="text-2xl font-bold text-white mb-2">Bienvenido de vuelta</h2>
            <p className="text-[#71717a] text-sm">Ingresa tus credenciales para acceder a tu panel</p>
          </div>

          <LoginForm />

          <p className="mt-6 text-center text-xs text-[#52525b]">
            Acceso exclusivo para administradores registrados
          </p>
        </div>
      </div>
    </div>
  )
}
