import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import type { UserRole } from '@/lib/supabase/types'

export interface AuthUser {
  id: string
  email: string
  role: UserRole
  tenantId: string | null
  fullName: string | null
}

/** Obtiene el usuario autenticado con su perfil. Redirige a /login si no hay sesión. */
export async function getAuthUser(): Promise<AuthUser> {
  const supabase = await createClient()

  const { data: { user }, error: userError } = await supabase.auth.getUser()

  if (userError || !user) {
    redirect('/login')
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('role, tenant_id, full_name')
    .eq('id', user.id)
    .single()

  if (profileError || !profile) {
    redirect('/login')
  }

  return {
    id: user.id,
    email: user.email!,
    role: profile.role,
    tenantId: profile.tenant_id,
    fullName: profile.full_name,
  }
}

/** Verifica que el usuario sea superadmin; si no, redirige al dashboard. */
export async function requireSuperAdmin(): Promise<AuthUser> {
  const user = await getAuthUser()
  if (user.role !== 'superadmin') {
    redirect('/dashboard')
  }
  return user
}

/** Verifica que el usuario sea tenant_admin activo; si no, redirige. */
export async function requireTenantAdmin(): Promise<AuthUser> {
  const user = await getAuthUser()
  if (user.role !== 'tenant_admin' || !user.tenantId) {
    redirect('/login')
  }
  return user
}
