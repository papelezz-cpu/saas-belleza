import { type NextRequest, NextResponse } from 'next/server'
import { createMiddlewareClient } from '@/lib/supabase/middleware-client'
import type { ModuleKey } from '@/lib/supabase/types'

const PROTECTED_PREFIXES = ['/dashboard', '/superadmin']
const AUTH_ROUTES        = ['/login']
const SUPERADMIN_PREFIX  = '/superadmin'
const TENANT_PREFIX      = '/dashboard'

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  const isProtected = PROTECTED_PREFIXES.some((p) => pathname.startsWith(p))
  const isAuth      = AUTH_ROUTES.includes(pathname)

  // Todo lo que no sea protegido ni la pantalla de login es público:
  // /[slug], /[slug]/reservar, /pantalla/[slug], /negocio/[slug], /reservar/[slug], /
  if (!isProtected && !isAuth) {
    return NextResponse.next()
  }

  const { supabase, supabaseResponse } = createMiddlewareClient(request)

  // Refrescar sesión (obligatorio con @supabase/ssr)
  const { data: { user } } = await supabase.auth.getUser()

  // Rutas públicas: si ya hay sesión, redirigir al destino correcto
  if (isAuth) {
    if (user) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single()

      const dest = profile?.role === 'superadmin' ? '/superadmin/dashboard' : '/dashboard'
      return NextResponse.redirect(new URL(dest, request.url))
    }
    return supabaseResponse
  }

  // Rutas protegidas: requieren sesión
  if (!user) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, tenant_id')
    .eq('id', user.id)
    .single()

  if (!profile) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  // /superadmin/* — solo superadmin
  if (pathname.startsWith(SUPERADMIN_PREFIX) && profile.role !== 'superadmin') {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  // /dashboard/* — solo tenant_admin con tenant asignado
  if (pathname.startsWith(TENANT_PREFIX)) {
    if (profile.role !== 'tenant_admin' || !profile.tenant_id) {
      return NextResponse.redirect(new URL('/login', request.url))
    }

    const tenantId = profile.tenant_id

    // Verificar acceso a sub-rutas de módulos
    const moduleRoutes: Record<string, string> = {
      '/dashboard/agenda':   'agenda',
      '/dashboard/turnos':   'turnos',
      '/dashboard/catalogo': 'catalogo',
      '/dashboard/ingresos': 'ingresos',
      '/dashboard/whatsapp': 'whatsapp',
    }

    for (const [prefix, moduleKey] of Object.entries(moduleRoutes)) {
      if (pathname.startsWith(prefix)) {
        const { data: mod } = await supabase
          .from('tenant_modules')
          .select('is_active')
          .eq('tenant_id', tenantId)
          .eq('module_key', moduleKey as ModuleKey)
          .single()

        if (!mod?.is_active) {
          const redirectUrl = new URL('/dashboard', request.url)
          redirectUrl.searchParams.set('modulo_inactivo', moduleKey)
          return NextResponse.redirect(redirectUrl)
        }
        break
      }
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
