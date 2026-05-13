import 'server-only'
import webpush from 'web-push'
import { createServiceClient } from '@/lib/supabase/service'

const publicKey  = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
const privateKey = process.env.VAPID_PRIVATE_KEY
const subject    = process.env.VAPID_SUBJECT || 'mailto:noreply@bfour.studio'

let configured = false
function configure() {
  if (configured) return
  if (!publicKey || !privateKey) {
    throw new Error('VAPID keys not configured (NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY)')
  }
  webpush.setVapidDetails(subject, publicKey, privateKey)
  configured = true
}

export interface PushPayload {
  title: string
  body:  string
  url?:  string
  tag?:  string
}

/**
 * Envía una notificación push a todas las suscripciones de un tenant.
 * No lanza si falla — las notificaciones son best-effort y nunca deben
 * tumbar el flujo principal (creación de cita, etc).
 *
 * Limpia automáticamente suscripciones muertas (410/404 del provider).
 */
export async function sendPushToTenant(tenantId: string, payload: PushPayload): Promise<void> {
  try {
    configure()
  } catch (err) {
    console.warn('[push] sender no configurado:', (err as Error).message)
    return
  }

  const supabase = createServiceClient()

  const { data: subs, error } = await supabase
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('tenant_id', tenantId)

  if (error) {
    console.error('[push] error fetching subscriptions:', error.message)
    return
  }
  if (!subs?.length) return

  const data = JSON.stringify(payload)
  const deadIds: string[] = []

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          data,
        )
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) {
          // Suscripción expirada/desinstalada; eliminar
          deadIds.push(sub.id)
        } else {
          console.error('[push] send failed', status, (err as Error).message)
        }
      }
    }),
  )

  if (deadIds.length) {
    await supabase.from('push_subscriptions').delete().in('id', deadIds)
  }
}
