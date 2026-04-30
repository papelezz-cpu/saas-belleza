import { createClient } from '@/lib/supabase/server'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Plus, Building2, ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { cn } from '@/lib/utils'

const BUSINESS_LABELS: Record<string, string> = {
  barberia: 'Barbería',
  manicure: 'Manicure / Pedicure',
  estetica: 'Estética',
  salon:    'Salón de belleza',
  otro:     'Otro',
}

export default async function TenantsPage() {
  const supabase = await createClient()

  const [{ data: tenants }, { data: moduleCounts }] = await Promise.all([
    supabase
      .from('tenants')
      .select('id, name, business_type, email, is_active, created_at')
      .order('created_at', { ascending: false }),
    supabase
      .from('tenant_modules')
      .select('tenant_id')
      .eq('is_active', true),
  ])

  // Conteo de módulos activos por tenant
  const moduleCountMap = (moduleCounts ?? []).reduce<Record<string, number>>((acc, m) => {
    acc[m.tenant_id] = (acc[m.tenant_id] ?? 0) + 1
    return acc
  }, {})

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Negocios</h1>
          <p className="text-gray-500 text-sm mt-1">
            {tenants?.length ?? 0} negocio{tenants?.length !== 1 ? 's' : ''} registrado{tenants?.length !== 1 ? 's' : ''}
          </p>
        </div>
        <Link
          href="/superadmin/tenants/new"
          className={cn(buttonVariants(), 'bg-indigo-600 hover:bg-indigo-700 text-white')}
        >
          <Plus className="w-4 h-4 mr-2" />
          Nuevo negocio
        </Link>
      </div>

      {/* Lista */}
      {!tenants?.length ? (
        <div className="text-center py-20 bg-white rounded-xl border border-dashed border-gray-200">
          <Building2 className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 font-medium">Sin negocios registrados</p>
          <p className="text-gray-400 text-sm mt-1">Crea el primero con el botón de arriba</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Negocio</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Tipo</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Módulos</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Estado</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {tenants.map((t) => (
                <tr key={t.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3.5">
                    <p className="font-medium text-gray-900">{t.name}</p>
                    {t.email && <p className="text-xs text-gray-400">{t.email}</p>}
                  </td>
                  <td className="px-4 py-3.5 text-gray-600">
                    {BUSINESS_LABELS[t.business_type] ?? t.business_type}
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="font-semibold text-indigo-600">{moduleCountMap[t.id] ?? 0}</span>
                    <span className="text-gray-400"> / 5</span>
                  </td>
                  <td className="px-4 py-3.5">
                    <Badge variant={t.is_active ? 'default' : 'secondary'}>
                      {t.is_active ? 'Activo' : 'Inactivo'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <Link
                      href={`/superadmin/tenants/${t.id}`}
                      className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}
                    >
                      <ChevronRight className="w-4 h-4" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
