import { LoginForm } from '@/components/auth/LoginForm'
import { Scissors, Sparkles } from 'lucide-react'

export default function LoginPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-background p-4 relative overflow-hidden">
      {/* Glow de fondo */}
      <div className="absolute inset-0 -z-10 pointer-events-none">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[600px] rounded-full bg-violet-600/10 blur-3xl" />
        <div className="absolute bottom-0 right-0 w-[400px] h-[400px] rounded-full bg-violet-800/8 blur-3xl" />
      </div>

      <div className="w-full max-w-md animate-fade-in">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-violet-600/20 border border-violet-500/30 mb-5">
            <Scissors className="w-7 h-7 text-violet-400" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight">BeautySaaS</h1>
          <p className="text-muted-foreground mt-2 text-sm flex items-center justify-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-violet-400" />
            Plataforma de gestión para negocios de belleza
          </p>
        </div>

        <LoginForm />

        <p className="text-center text-xs text-muted-foreground mt-6">
          Acceso exclusivo para administradores registrados
        </p>
      </div>
    </main>
  )
}
