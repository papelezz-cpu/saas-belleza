import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { TenantForm } from '@/components/superadmin/TenantForm'
import { CreateUserForm } from '@/components/superadmin/CreateUserForm'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ChevronLeft, Users } from 'lucide-react'
import Link from 'next/link'
import type { ModuleKey } from '@/lib/supabase/types'

interface Props {
  params: Promise<{ id: string }>
}

export default async function TenantDetailPage({ params }: Props) {
  const { id } = await params
  const supabase = await createClient()

  const [{ data: tenant }, { data: modules }, { data: users }] = await Promise.all([
    supabase
      .from('tenants')
      .select('*')
      .eq('id', id)
      .single(),
    supabase
      .from('tenant_modules')
      .select('module_key, is_active')
      .eq('tenant_id', id),
    supabase
      .from('profiles')
      .select('id, full_name, phone')
      .eq('tenant_id', id)
      .eq('role', 'tenant_admin'),
  ])

  if (!tenant) notFound()

  const activeModules = (modules ?? [])
    .filter((m) => m.is_active)
    .map((m) => m.module_key as ModuleKey)

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/superadmin/tenants"
          className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 mb-4"
        >
          <ChevronLeft className="w-4 h-4" /> Volver a negocios
        </Link>
        <h1 className="text-2xl font-bold text-gray-900">{tenant.name}</h1>
        <p className="text-gray-500 text-sm mt-1">Edita la información y módulos del negocio</p>
      </div>

      <TenantForm
        mode="edit"
        tenantId={id}
        defaultValues={{
          name:          tenant.name,
          business_type: tenant.business_type,
          phone:         tenant.phone ?? '',
          email:         tenant.email ?? '',
          brand_color:   tenant.brand_color,
          is_active:     tenant.is_active,
        }}
        activeModules={activeModules}
      />

      {/* Usuarios del tenant */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="w-4 h-4" />
            Usuarios del negocio
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {users && users.length > 0 && (
            <div className="divide-y divide-gray-100">
              {users.map((u) => (
                <div key={u.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-900">{u.full_name ?? 'Sin nombre'}</p>
                    {u.phone && <p className="text-xs text-gray-400">{u.phone}</p>}
                  </div>
                  <span className="text-xs text-gray-400 font-mono">{u.id.slice(0, 8)}…</span>
                </div>
              ))}
            </div>
          )}
          <CreateUserForm tenantId={id} />
        </CardContent>
      </Card>
    </div>
  )
}
