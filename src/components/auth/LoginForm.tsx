'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Mail, Lock, ArrowRight, Loader2, AlertCircle } from 'lucide-react'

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
    const { data, error: err } = await supabase.auth.signInWithPassword({
      email: email.trim(), password,
    })
    if (err) { setError(getMessage(err.message)); setLoading(false); return }
    const { data: profile } = await supabase.from('profiles').select('role').eq('id', data.user.id).single()
    router.push(profile?.role === 'superadmin' ? '/superadmin/dashboard' : '/dashboard')
    router.refresh()
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Email */}
      <div className="field">
        <label htmlFor="email" className="field-label">Correo electronico</label>
        <div style={{ position: 'relative' }}>
          <Mail style={{
            position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
            width: 15, height: 15, color: 'rgba(255,255,255,.25)', pointerEvents: 'none',
          }} />
          <input
            id="email" type="email" placeholder="tu@negocio.com"
            value={email} onChange={e => setEmail(e.target.value)}
            required autoComplete="email" disabled={loading}
            className="field-input"
            style={{ paddingLeft: 38 }}
          />
        </div>
      </div>

      {/* Password */}
      <div className="field">
        <label htmlFor="password" className="field-label">Contrasena</label>
        <div style={{ position: 'relative' }}>
          <Lock style={{
            position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
            width: 15, height: 15, color: 'rgba(255,255,255,.25)', pointerEvents: 'none',
          }} />
          <input
            id="password" type="password" placeholder="••••••••"
            value={password} onChange={e => setPassword(e.target.value)}
            required autoComplete="current-password" disabled={loading}
            className="field-input"
            style={{ paddingLeft: 38 }}
          />
        </div>
      </div>

      {/* Error */}
      {error && (
        <div style={{
          display: 'flex', alignItems: 'flex-start', gap: 10,
          padding: '10px 12px', borderRadius: 8,
          background: 'rgba(248,113,113,.08)', border: '1px solid rgba(248,113,113,.25)',
        }}>
          <AlertCircle style={{ width: 14, height: 14, color: '#F87171', flexShrink: 0, marginTop: 1 }} />
          <p style={{ fontSize: 13, color: '#F87171', margin: 0 }}>{error}</p>
        </div>
      )}

      {/* Submit */}
      <button
        type="submit"
        disabled={loading}
        className="btn btn-accent btn-lg"
        style={{ width: '100%', marginTop: 4 }}
      >
        {loading
          ? <><Loader2 style={{ width: 16, height: 16, animation: 'spin 1s linear infinite' }} /> Ingresando...</>
          : <>Entrar <ArrowRight style={{ width: 15, height: 15 }} /></>
        }
      </button>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </form>
  )
}

function getMessage(msg: string): string {
  if (msg.includes('Invalid login credentials')) return 'Correo o contrasena incorrectos.'
  if (msg.includes('Email not confirmed'))       return 'Confirma tu correo antes de ingresar.'
  if (msg.includes('Too many requests'))         return 'Demasiados intentos. Espera unos minutos.'
  return 'Error al iniciar sesion. Intentalo de nuevo.'
}
