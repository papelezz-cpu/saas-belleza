import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { WhatsAppView } from '@/components/tenant/WhatsAppView'

export default async function WhatsAppPage() {
  const user = await requireTenantAdmin()
  const supabase = await createClient()
  const { data: reminders } = await supabase.from('whatsapp_reminders').select('*')
    .eq('tenant_id', user.tenantId!).order('sent_at', { ascending: false })
  return (
    <div className="page-content">
      <WhatsAppView reminders={reminders ?? []} />
    </div>
  )
}

