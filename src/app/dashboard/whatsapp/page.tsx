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
      <div className="flex items-center gap-3">
        <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-indigo-50">
          <MessageCircle className="w-5 h-5 text-indigo-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Recordatorios WhatsApp</h1>
          <p className="text-gray-500 text-sm">Historial de mensajes enviados a clientes</p>
        </div>
      </div>

      <WhatsAppView reminders={reminders ?? []} />
    </div>
  )
}
