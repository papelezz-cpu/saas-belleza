import { notFound, redirect } from 'next/navigation'
import { createClient as createAnonClient } from '@supabase/supabase-js'
import type { Database } from '@/lib/supabase/types'
import { getPublicBusinessData } from '@/lib/actions/bookings'
import { PublicBusinessPage } from '@/components/public/PublicBusinessPage'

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

  return (
    <PublicBusinessPage
      tenant={data.tenant}
      services={data.services}
      staff={data.staff}
      schedulesByStaff={data.schedulesByStaff}
    />
  )
}
