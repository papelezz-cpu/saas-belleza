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

    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })

    if (signInError) {
      setError(getErrorMessage(signInError.message))
      setLoading(false)
      return
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', data.user.id)
      .single()

    if (profile?.role === 'superadmin') {
      router.push('/superadmin/dashboard')
    } else {
      router.push('/dashboard')
    }

    router.refresh()
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Email */}
      <div className="field" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <label
          htmlFor="email"
          style={{ fontSize: 11, fontWeight: 500, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--fg-muted)' }}
        >
          Correo
        </label>
        <div style={{ position: 'relative' }}>
          <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--fg-muted)', display: 'flex' }}>
            <Mail size={14} />
          </span>
          <input
            id="email"
            type="email"
            placeholder="tu@negocio.mx"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            disabled={loading}
            className="ds-input"
            style={{ paddingLeft: 36 }}
          />
        </div>
      </div>

      {/* Password */}
      <div className="field" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <label
            htmlFor="password"
            style={{ fontSize: 11, fontWeight: 500, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--fg-muted)' }}
          >
            Contraseña
          </label>
          <a href="#" style={{ fontSize: 11, color: 'var(--ds-accent-2)' }}>¿Olvidaste?</a>
        </div>
        <div style={{ position: 'relative' }}>
          <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--fg-muted)', display: 'flex' }}>
            <Lock size={14} />
          </span>
          <input
            id="password"
            type="password"
            placeholder="•••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
            disabled={loading}
            className="ds-input"
            style={{ paddingLeft: 36 }}
          />
        </div>
      </div>

      {error && (
        <div style={{
          display: 'flex', alignItems: 'flex-start', gap: 10,
          padding: '12px 14px',
          borderRadius: 10,
          background: 'var(--bad-bg)',
          border: '1px solid rgba(248,113,113,.25)',
        }}>
          <AlertCircle size={14} style={{ color: 'var(--bad)', flexShrink: 0, marginTop: 1 }} />
          <p style={{ fontSize: 13, color: 'var(--bad)', margin: 0 }}>{error}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="ds-btn ds-btn-primary"
        style={{ justifyContent: 'center', marginTop: 8, height: 44, fontSize: 14, opacity: loading ? 0.7 : 1 }}
      >
        {loading ? (
          <><Loader2 size={14} className="animate-spin" /> Ingresando...</>
        ) : (
          <>Entrar <ArrowRight size={14} /></>
        )}
      </button>
    </form>
  )
}

function getErrorMessage(msg: string): string {
  if (msg.includes('Invalid login credentials')) return 'Correo o contraseña incorrectos.'
  if (msg.includes('Email not confirmed'))       return 'Confirma tu correo electrónico antes de ingresar.'
  if (msg.includes('Too many requests'))         return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.'
  return 'Ocurrió un error al iniciar sesión. Inténtalo de nuevo.'
}
