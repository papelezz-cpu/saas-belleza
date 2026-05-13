import { notFound, redirect } from 'next/navigation'
import { createClient as createAnonClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/types'
import { getPublicBusinessData } from '@/lib/actions/bookings'
import { PublicBusinessPage } from '@/components/public/PublicBusinessPage'
import { BarberiaLanding } from '@/components/public/BarberiaLanding'
import { SalonLanding } from '@/components/public/SalonLanding'

interface Props {
  params: Promise<{ slug: string }>
}

export default async function PublicSlugPage({ params }: Props) {
  const { slug } = await params

  // Resolución previa: tenant existe + landing habilitada?
  const supabase = createAnonClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  )
  const { data: meta } = await supabase
    .from('tenants')
    .select('public_page_enabled, is_active')
    .eq('slug', slug)
    .maybeSingle()

  if (!meta || !meta.is_active) notFound()
  if (!meta.public_page_enabled) redirect(`/${slug}/reservar`)

  const data = await getPublicBusinessData(slug)
  if (!data) notFound()

  // Landing editorial por vertical: barbería (negro + oro) y salón (rose + pastel).
  // El resto cae al PublicBusinessPage genérico hasta tener su variante.
  if (data.tenant.business_type === 'barberia') {
    return (
      <BarberiaLanding
        tenant={data.tenant}
        services={data.services}
        staff={data.staff}
        schedulesByStaff={data.schedulesByStaff}
      />
    )
  }

  if (data.tenant.business_type === 'salon') {
    return (
      <SalonLanding
        tenant={data.tenant}
        services={data.services}
        staff={data.staff}
        schedulesByStaff={data.schedulesByStaff}
        images={data.images}
      />
    )
  }

  return (
    <PublicBusinessPage
      tenant={data.tenant}
      services={data.services}
      staff={data.staff}
      schedulesByStaff={data.schedulesByStaff}
    />
  )
}
