import type { ModuleKey } from '@/lib/supabase/types'

export const MODULE_LABELS: Record<ModuleKey, string> = {
  agenda:         'Agenda de Citas',
  whatsapp:       'Recordatorios WhatsApp',
  ingresos:       'Control de Ingresos',
  turnos:         'Turno Digital',
  catalogo:       'Catalogo de Servicios',
  analytics:      'Analytics',
  ausencias:      'Ausencias del Equipo',
  recordatorios:  'Recordatorios de Citas',
  pantalla:       'Pantalla de Turnos',
}

export const MODULE_ROUTES: Record<ModuleKey, string> = {
  agenda:         '/dashboard/agenda',
  whatsapp:       '/dashboard/whatsapp',
  ingresos:       '/dashboard/ingresos',
  turnos:         '/dashboard/turnos',
  catalogo:       '/dashboard/catalogo',
  analytics:      '/dashboard/analytics',
  ausencias:      '/dashboard/ausencias',
  recordatorios:  '/dashboard/recordatorios',
  pantalla:       '/dashboard/pantalla',
}
