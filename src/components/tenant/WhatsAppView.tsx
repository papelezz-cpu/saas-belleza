'use client'

import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { MessageCircle, CheckCircle2, XCircle, Clock } from 'lucide-react'
import type { Database } from '@/lib/supabase/types'

type Reminder = Database['public']['Tables']['whatsapp_reminders']['Row']

const STATUS_CONFIG: Record<string, { label: string; icon: React.ElementType; className: string }> = {
  enviado:   { label: 'Enviado',   icon: CheckCircle2, className: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' },
  fallido:   { label: 'Fallido',   icon: XCircle,      className: 'bg-red-500/10 text-red-400 border-red-500/20' },
  pendiente: { label: 'Pendiente', icon: Clock,         className: 'bg-amber-500/10 text-amber-400 border-amber-500/20' },
}

export function WhatsAppView({ reminders }: { reminders: Reminder[] }) {
  if (reminders.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center rounded-2xl border border-dashed border-white/10">
        <div className="p-4 rounded-2xl bg-white/5 mb-4">
          <MessageCircle className="w-8 h-8 text-muted-foreground" />
        </div>
        <p className="font-medium">Sin recordatorios enviados</p>
        <p className="text-sm text-muted-foreground mt-1 max-w-xs">
          Los recordatorios de citas aparecerán aquí una vez que sean enviados automáticamente
        </p>
      </div>
    )
  }

  const sent   = reminders.filter((r) => r.status === 'enviado').length
  const failed = reminders.filter((r) => r.status === 'fallido').length

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total enviados', value: reminders.length, className: 'text-violet-400 bg-violet-500/10 border-violet-500/20' },
          { label: 'Exitosos',       value: sent,             className: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
          { label: 'Fallidos',       value: failed,           className: 'text-red-400 bg-red-500/10 border-red-500/20' },
        ].map(({ label, value, className }) => (
          <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <p className={`text-2xl font-bold ${className.split(' ')[0]}`}>{value}</p>
            <p className="text-xs text-muted-foreground mt-1">{label}</p>
          </div>
        ))}
      </div>

      {/* Lista */}
      <div className="rounded-2xl border border-white/10 bg-white/5 overflow-hidden">
        <div className="px-6 py-3 border-b border-white/10">
          <p className="text-xs text-muted-foreground">{reminders.length} recordatorio{reminders.length !== 1 ? 's' : ''}</p>
        </div>
        <div className="divide-y divide-white/5">
          {reminders.map((reminder) => {
            const config = STATUS_CONFIG[reminder.status] ?? STATUS_CONFIG.pendiente
            const Icon   = config.icon
            return (
              <div key={reminder.id} className="flex items-start gap-4 px-6 py-4 hover:bg-white/5 transition-colors">
                <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-green-500/10 border border-green-500/20 shrink-0 mt-0.5">
                  <MessageCircle className="w-4 h-4 text-green-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="text-sm font-medium">{reminder.phone}</p>
                    <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border ${config.className}`}>
                      <Icon className="w-3 h-3" /> {config.label}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2">{reminder.message}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {format(parseISO(reminder.sent_at), "d 'de' MMMM, HH:mm", { locale: es })}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
