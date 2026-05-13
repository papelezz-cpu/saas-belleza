'use server'

import { requireTenantAdmin } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase/service'

export interface PushSubscriptionPayload {
  endpoint: string
  keys: { p256dh: string; auth: string }
}

/** Guarda (o actualiza) la suscripción push de la sesión actual. */
export async function savePushSubscription(
  sub:       PushSubscriptionPayload,
  userAgent: string | null,
) {
  const user = await requireTenantAdmin()
  const supabase = createServiceClient()

  if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
    return { error: 'Suscripción inválida.' }
  }

  // Upsert por endpoint (cada endpoint es único por device+browser)
  const { error } = await supabase
    .from('push_subscriptions')
    .upsert(
      {
        user_id:    user.id,
        tenant_id:  user.tenantId,
        endpoint:   sub.endpoint,
        p256dh:     sub.keys.p256dh,
        auth:       sub.keys.auth,
        user_agent: userAgent,
      },
      { onConflict: 'endpoint' },
    )

  if (error) {
    console.error('[push] upsert failed:', error.message)
    return { error: 'No se pudo guardar la suscripción.' }
  }

  return { success: true }
}

/** Elimina la suscripción push por endpoint. */
export async function removePushSubscription(endpoint: string) {
  await requireTenantAdmin()
  const supabase = createServiceClient()

  const { error } = await supabase
    .from('push_subscriptions')
    .delete()
    .eq('endpoint', endpoint)

  if (error) {
    return { error: 'No se pudo eliminar la suscripción.' }
  }
  return { success: true }
}
