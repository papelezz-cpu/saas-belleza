'use client'

import { useEffect, useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Bell, BellOff, AlertTriangle } from 'lucide-react'
import { savePushSubscription, removePushSubscription } from '@/lib/actions/push'

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY

function urlBase64ToUint8Array(base64String: string): BufferSource {
  const padding = '='.repeat((4 - base64String.length % 4) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = typeof window !== 'undefined' ? window.atob(base64) : ''
  const buf = new ArrayBuffer(raw.length)
  const view = new Uint8Array(buf)
  for (let i = 0; i < raw.length; i++) view[i] = raw.charCodeAt(i)
  return view
}

type SupportState =
  | 'checking'
  | 'unsupported'
  | 'ios-needs-install'
  | 'denied'
  | 'unsubscribed'
  | 'subscribed'

function detectIosPwaNeed(): boolean {
  if (typeof window === 'undefined') return false
  const ua = window.navigator.userAgent || ''
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document)
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  return isIOS && !isStandalone
}

export function PushNotificationsToggle() {
  const [state, setState] = useState<SupportState>('checking')
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    let active = true

    async function check() {
      if (typeof window === 'undefined') return

      const supportsAPI =
        'serviceWorker' in navigator &&
        'PushManager' in window &&
        'Notification' in window

      if (!supportsAPI) {
        if (active) setState('unsupported')
        return
      }

      if (detectIosPwaNeed()) {
        if (active) setState('ios-needs-install')
        return
      }

      if (Notification.permission === 'denied') {
        if (active) setState('denied')
        return
      }

      try {
        const reg = await navigator.serviceWorker.getRegistration('/sw.js')
        const sub = await reg?.pushManager.getSubscription()
        if (active) setState(sub ? 'subscribed' : 'unsubscribed')
      } catch {
        if (active) setState('unsubscribed')
      }
    }

    check()
    return () => { active = false }
  }, [])

  async function handleEnable() {
    if (!VAPID_PUBLIC_KEY) {
      toast.error('Falta NEXT_PUBLIC_VAPID_PUBLIC_KEY en el entorno.')
      return
    }
    startTransition(async () => {
      try {
        // 1. Registrar service worker (idempotente)
        const reg = await navigator.serviceWorker.register('/sw.js')
        await navigator.serviceWorker.ready

        // 2. Pedir permiso
        const perm = await Notification.requestPermission()
        if (perm !== 'granted') {
          if (perm === 'denied') setState('denied')
          toast.error('Permiso de notificaciones denegado.')
          return
        }

        // 3. Crear suscripción Push
        let sub = await reg.pushManager.getSubscription()
        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
          })
        }

        const json = sub.toJSON()
        if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
          toast.error('No se pudo obtener la suscripción del navegador.')
          return
        }

        // 4. Guardar en BD
        const res = await savePushSubscription(
          { endpoint: json.endpoint, keys: { p256dh: json.keys.p256dh, auth: json.keys.auth } },
          navigator.userAgent,
        )
        if (res?.error) {
          toast.error(res.error)
          return
        }

        setState('subscribed')
        toast.success('Notificaciones activadas')
      } catch (err) {
        console.error(err)
        toast.error('No se pudo activar las notificaciones.')
      }
    })
  }

  async function handleDisable() {
    startTransition(async () => {
      try {
        const reg = await navigator.serviceWorker.getRegistration('/sw.js')
        const sub = await reg?.pushManager.getSubscription()
        const endpoint = sub?.endpoint
        if (sub) await sub.unsubscribe()
        if (endpoint) await removePushSubscription(endpoint)
        setState('unsubscribed')
        toast.success('Notificaciones desactivadas')
      } catch (err) {
        console.error(err)
        toast.error('No se pudo desactivar las notificaciones.')
      }
    })
  }

  // ── Render por estado ────────────────────────────────────────
  const card = (children: React.ReactNode) => (
    <div style={{
      padding: '16px 18px', borderRadius: 14,
      background: 'var(--bg-surface)', boxShadow: 'var(--shadow-sm)',
      display: 'flex', alignItems: 'center', gap: 14,
    }}>
      {children}
    </div>
  )

  if (state === 'checking') {
    return card(
      <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Verificando soporte…</p>
    )
  }

  if (state === 'unsupported') {
    return card(<>
      <div style={iconBoxMuted}>
        <AlertTriangle style={{ width: 16, height: 16, color: 'var(--text-muted)' }} />
      </div>
      <div style={{ flex: 1 }}>
        <p style={textPrimary}>No disponible en este navegador</p>
        <p style={textMuted}>Usa Chrome, Edge, Firefox o Safari (iOS 16.4+).</p>
      </div>
    </>)
  }

  if (state === 'ios-needs-install') {
    return card(<>
      <div style={iconBoxMuted}>
        <Bell style={{ width: 16, height: 16, color: 'var(--text-muted)' }} />
      </div>
      <div style={{ flex: 1 }}>
        <p style={textPrimary}>Instala la app primero</p>
        <p style={textMuted}>
          En iOS las notificaciones solo funcionan con la app agregada al inicio.
          En Safari: Compartir → &ldquo;Agregar a inicio&rdquo;.
        </p>
      </div>
    </>)
  }

  if (state === 'denied') {
    return card(<>
      <div style={iconBoxMuted}>
        <BellOff style={{ width: 16, height: 16, color: 'var(--text-muted)' }} />
      </div>
      <div style={{ flex: 1 }}>
        <p style={textPrimary}>Permiso denegado</p>
        <p style={textMuted}>
          Permite las notificaciones desde la configuración del navegador para esta página.
        </p>
      </div>
    </>)
  }

  if (state === 'subscribed') {
    return card(<>
      <div style={iconBoxActive}>
        <Bell style={{ width: 16, height: 16, color: 'var(--accent)' }} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={textPrimary}>Notificaciones activas</p>
        <p style={textMuted}>Recibirás alertas de nuevas reservas y solicitudes.</p>
      </div>
      <button
        onClick={handleDisable}
        disabled={isPending}
        style={btnGhost(isPending)}
      >
        {isPending ? 'Desactivando…' : 'Desactivar'}
      </button>
    </>)
  }

  // unsubscribed
  return card(<>
    <div style={iconBoxMuted}>
      <Bell style={{ width: 16, height: 16, color: 'var(--text-muted)' }} />
    </div>
    <div style={{ flex: 1, minWidth: 0 }}>
      <p style={textPrimary}>Notificaciones desactivadas</p>
      <p style={textMuted}>
        Recibe un aviso cuando entre una nueva reserva, incluso con la app cerrada.
      </p>
    </div>
    <button
      onClick={handleEnable}
      disabled={isPending}
      style={btnAccent(isPending)}
    >
      {isPending ? 'Activando…' : 'Activar'}
    </button>
  </>)
}

const iconBoxMuted: React.CSSProperties = {
  width: 38, height: 38, borderRadius: 10, flexShrink: 0,
  background: 'var(--bg-elevated)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
}
const iconBoxActive: React.CSSProperties = {
  width: 38, height: 38, borderRadius: 10, flexShrink: 0,
  background: 'var(--accent-subtle-2)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
}
const textPrimary: React.CSSProperties = {
  fontSize: 14, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2,
}
const textMuted: React.CSSProperties = {
  fontSize: 11.5, color: 'var(--text-muted)',
}
function btnAccent(disabled: boolean): React.CSSProperties {
  return {
    height: 34, padding: '0 14px', borderRadius: 9, border: 'none',
    cursor: disabled ? 'not-allowed' : 'pointer',
    background: 'var(--accent)', color: 'var(--accent-fg)',
    fontSize: 12, fontWeight: 600, fontFamily: 'inherit',
    opacity: disabled ? .6 : 1, flexShrink: 0,
  }
}
function btnGhost(disabled: boolean): React.CSSProperties {
  return {
    height: 34, padding: '0 14px', borderRadius: 9,
    border: '1px solid var(--border-default)',
    cursor: disabled ? 'not-allowed' : 'pointer',
    background: 'transparent', color: 'var(--text-secondary)',
    fontSize: 12, fontWeight: 600, fontFamily: 'inherit',
    opacity: disabled ? .6 : 1, flexShrink: 0,
  }
}
