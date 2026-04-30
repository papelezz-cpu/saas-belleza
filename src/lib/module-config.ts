import type { ModuleKey } from '@/lib/supabase/types'

export const MODULE_LABELS: Record<ModuleKey, string> = {
  agenda:   'Agenda de Citas',
  whatsapp: 'Recordatorios WhatsApp',
  ingresos: 'Control de Ingresos',
  turnos:   'Turno Digital',
  catalogo: 'Catálogo de Servicios',
}

export const MODULE_ROUTES: Record<ModuleKey, string> = {
  agenda:   '/dashboard/agenda',
  whatsapp: '/dashboard/whatsapp',
  ingresos: '/dashboard/ingresos',
  turnos:   '/dashboard/turnos',
  catalogo: '/dashboard/catalogo',
}
