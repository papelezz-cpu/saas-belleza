import { TenantForm } from '@/components/superadmin/TenantForm'
import { ChevronLeft } from 'lucide-react'
import Link from 'next/link'

export default function NewTenantPage() {
  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/superadmin/tenants"
          className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 mb-4"
        >
          <ChevronLeft className="w-4 h-4" /> Volver a negocios
        </Link>
        <h1 className="text-2xl font-bold text-gray-900">Nuevo negocio</h1>
        <p className="text-gray-500 text-sm mt-1">Registra un nuevo cliente en el sistema</p>
      </div>
      <TenantForm mode="create" />
    </div>
  )
}
