'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Mail, Lock, AlertCircle, ArrowRight, Loader2 } from 'lucide-react'

export function LoginForm() {
  const router = useRouter()
  const [email, setEmail]       = useState('')
  const [password, setPassword] = useState('')
  const [error, setError]       = useState<string | null>(null)
  const [loading, setLoading]   = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const supabase = createClient()
    const { data, error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (err) { setError(getMessage(err.message)); setLoading(false); return }
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', data.user.id).single()
    router.push(profile?.role === 'superadmin' ? '/superadmin/dashboard' : '/dashboard')
    router.refresh()
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="field">
        <label htmlFor="email" className="label">Correo electronico</label>
        <div className="relative">
          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
          <input
            id="email" type="email" placeholder="tu@negocio.com"
            value={email} onChange={e => setEmail(e.target.value)}
            required autoComplete="email" disabled={loading}
            className="input pl-10"
          />
        </div>
      </div>

      <div className="field">
        <label htmlFor="password" className="label">Contrasena</label>
        <div className="relative">
          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
          <input
            id="password" type="password" placeholder="••••••••"
            value={password} onChange={e => setPassword(e.target.value)}
            required autoComplete="current-password" disabled={loading}
            className="input pl-10"
          />
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 bg-red-50 border border-red-200 rounded-lg px-3.5 py-3">
          <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="btn btn-primary btn-lg w-full mt-2"
      >
        {loading
          ? <><Loader2 className="w-4 h-4 animate-spin" /> Ingresando...</>
          : <>Entrar <ArrowRight className="w-4 h-4" /></>
        }
      </button>
    </form>
  )
}

function getMessage(msg: string): string {
  if (msg.includes('Invalid login credentials')) return 'Correo o contrasena incorrectos.'
  if (msg.includes('Email not confirmed'))       return 'Confirma tu correo antes de ingresar.'
  if (msg.includes('Too many requests'))         return 'Demasiados intentos. Espera unos minutos.'
  return 'Error al iniciar sesion. Intentalo de nuevo.'
}
