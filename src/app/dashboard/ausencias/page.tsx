import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { AusenciasView } from '@/components/tenant/AusenciasView'

export default async function AusenciasPage() {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()

  const [{ data: staff }, { data: absences }] = await Promise.all([
    supabase.from('staff').select('id,full_name,is_active').eq('tenant_id', user.tenantId!).order('full_name'),
    supabase.from('staff_absences').select('*').eq('tenant_id', user.tenantId!).order('date_start', { ascending: false }),
  ])

  return (
    <div className="page-content">
      <AusenciasView
        tenantId={user.tenantId!}
        staff={staff ?? []}
        absences={(absences ?? []) as any}
      />
    </div>
  )
}
