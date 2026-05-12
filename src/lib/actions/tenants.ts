'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import type { BusinessType, ModuleKey } from '@/lib/supabase/types'

// ─── Crear tenant ────────────────────────────────────────────────────────────

export async function createTenant(formData: FormData) {
  const supabase = await createClient()

  const name          = formData.get('name') as string
  const business_type = formData.get('business_type') as BusinessType
  const phone         = (formData.get('phone') as string) || null
  const email         = (formData.get('email') as string) || null
  const address       = (formData.get('address') as string) || null
  const brand_color   = (formData.get('brand_color') as string) || '#6366f1'
  const modules       = formData.getAll('modules') as ModuleKey[]

  if (!name || !business_type) {
    return { error: 'Nombre y tipo de negocio son obligatorios.' }
  }

  const { data: tenant, error: tenantError } = await supabase
    .from('tenants')
    .insert({ name, business_type, phone, email, address, brand_color })
    .select('id')
    .single()

  if (tenantError || !tenant) {
    return { error: 'No se pudo crear el negocio. Inténtalo de nuevo.' }
  }

  if (modules.length > 0) {
    const { error: modError } = await supabase
      .from('tenant_modules')
      .insert(modules.map((m) => ({ tenant_id: tenant.id, module_key: m, is_active: true })))

    if (modError) {
      return { error: 'Negocio creado pero hubo un error al asignar módulos.' }
    }
  }

  revalidatePath('/superadmin/tenants')
  revalidatePath('/superadmin/dashboard')
  redirect(`/superadmin/tenants/${tenant.id}`)
}

// ─── Actualizar tenant ───────────────────────────────────────────────────────

export async function updateTenant(tenantId: string, formData: FormData) {
  const supabase = await createClient()

  const name                = formData.get('name') as string
  const business_type       = formData.get('business_type') as BusinessType
  const phone               = (formData.get('phone') as string) || null
  const email               = (formData.get('email') as string) || null
  const brand_color         = (formData.get('brand_color') as string) || '#6366f1'
  const is_active           = formData.get('is_active') === 'true'
  const description         = (formData.get('description') as string) || null
  const address             = (formData.get('address') as string) || null
  const public_page_enabled = formData.get('public_page_enabled') === 'true'
  const slugRaw             = ((formData.get('slug') as string) ?? '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '')
  const slug                = slugRaw || null

  // Leer slug actual para invalidar las rutas públicas correctas (anterior + nuevo)
  const { data: prev } = await supabase
    .from('tenants')
    .select('slug')
    .eq('id', tenantId)
    .single()

  const { error } = await supabase
    .from('tenants')
    .update({ name, business_type, phone, email, brand_color, is_active, description, address, public_page_enabled, slug })
    .eq('id', tenantId)

  if (error) {
    return { error: 'No se pudo actualizar el negocio.' }
  }

  // Superadmin
  revalidatePath(`/superadmin/tenants/${tenantId}`)
  revalidatePath('/superadmin/tenants')
  revalidatePath('/superadmin/dashboard')

  // Dashboard del tenant (refleja public_page_enabled, slug, brand_color, etc.)
  revalidatePath('/dashboard/configuracion')
  revalidatePath('/dashboard', 'layout')

  // Rutas públicas por slug (anterior + nuevo si cambió)
  const slugsToInvalidate = new Set([prev?.slug, slug].filter(Boolean) as string[])
  for (const s of slugsToInvalidate) {
    revalidatePath(`/${s}`)
    revalidatePath(`/${s}/reservar`)
    revalidatePath(`/reservar/${s}`)
  }

  return { success: true }
}

// ─── Actualizar módulos ──────────────────────────────────────────────────────

export async function updateTenantModules(tenantId: string, activeModules: ModuleKey[]) {
  const supabase = await createClient()

  const ALL_MODULES: ModuleKey[] = ['agenda', 'whatsapp', 'ingresos', 'turnos', 'catalogo', 'analytics', 'ausencias', 'recordatorios', 'pantalla']

  // Upsert todos los módulos (activos e inactivos)
  const upserts = ALL_MODULES.map((module_key) => ({
    tenant_id:  tenantId,
    module_key,
    is_active:  activeModules.includes(module_key),
  }))

  const { error } = await supabase
    .from('tenant_modules')
    .upsert(upserts, { onConflict: 'tenant_id,module_key' })

  if (error) {
    return { error: 'No se pudieron actualizar los módulos.' }
  }

  revalidatePath(`/superadmin/tenants/${tenantId}`)
  revalidatePath('/superadmin/dashboard')
  revalidatePath('/dashboard/configuracion')
  revalidatePath('/dashboard', 'layout')
  return { success: true }
}

// ─── Crear usuario para el tenant ───────────────────────────────────────────

export async function createTenantUser(tenantId: string, formData: FormData) {
  const email     = formData.get('email') as string
  const password  = formData.get('password') as string
  const full_name = (formData.get('full_name') as string) || null

  if (!email || !password) {
    return { error: 'Email y contraseña son obligatorios.' }
  }
  if (password.length < 6) {
    return { error: 'La contraseña debe tener al menos 6 caracteres.' }
  }

  // Necesitamos service_role key para crear usuarios sin confirmar email
  const { createClient: createAdminClient } = await import('@supabase/supabase-js')
  const adminClient = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const { data, error: createError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { role: 'tenant_admin', tenant_id: tenantId, full_name },
  })

  if (createError || !data.user) {
    if (createError?.message.includes('already registered')) {
      return { error: 'Ya existe un usuario con ese correo.' }
    }
    return { error: 'No se pudo crear el usuario.' }
  }

  // El trigger crea el profile; actualizamos tenant_id si no se asignó
  await adminClient
    .from('profiles')
    .update({ tenant_id: tenantId, role: 'tenant_admin', full_name })
    .eq('id', data.user.id)

  revalidatePath(`/superadmin/tenants/${tenantId}`)
  return { success: true }
}
