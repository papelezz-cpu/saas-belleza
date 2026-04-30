import { createClient } from '@/lib/supabase/server'
import type { ModuleKey } from '@/lib/supabase/types'

export { MODULE_LABELS, MODULE_ROUTES } from '@/lib/module-config'

/** Retorna la lista de module_key activos para un tenant. */
export async function getActiveModules(tenantId: string): Promise<ModuleKey[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('tenant_modules')
    .select('module_key')
    .eq('tenant_id', tenantId)
    .eq('is_active', true)

  if (error || !data) return []
  return data.map((r) => r.module_key)
}

/** Verifica si un tenant tiene un módulo específico activo. */
export async function hasModule(tenantId: string, moduleKey: ModuleKey): Promise<boolean> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('tenant_modules')
    .select('is_active')
    .eq('tenant_id', tenantId)
    .eq('module_key', moduleKey)
    .single()

  return !error && data?.is_active === true
}
