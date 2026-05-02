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
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-green-500/10 border border-green-500/20">
            <MessageCircle className="w-5 h-5 text-green-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Recordatorios WhatsApp</h1>
            <p className="text-muted-foreground text-sm mt-1">Historial de mensajes enviados a clientes</p>
          </div>
        </div>
      </div>
      <WhatsAppView reminders={reminders ?? []} />
    </div>
  )
}
