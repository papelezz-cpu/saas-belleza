import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { WhatsAppView } from '@/components/tenant/WhatsAppView'
import { MessageCircle } from 'lucide-react'

export default async function WhatsAppPage() {
  const user = await requireTenantAdmin()
  const supabase = await createClient()

  const { data: reminders } = await supabase
    .from('whatsapp_reminders')
    .select('*')
    .eq('tenant_id', user.tenantId!)
    .order('sent_at', { ascending: false })

  return (
    <div className="space-y-6">
      <header style={{ paddingTop: 28, paddingBottom: 4 }}>
        <p className="t-eyebrow">WhatsApp</p>
        <h1 style={{ fontFamily: 'var(--font-fraunces)', fontSize: 26, fontWeight: 600, letterSpacing: '-.01em', marginTop: 4 }}>
          Recordatorios
        </h1>
      </header>
      <WhatsAppView reminders={reminders ?? []} />
    </div>
  )
}
