import { notFound } from 'next/navigation'
import { getPublicBusinessData } from '@/lib/actions/bookings'
import { PublicBusinessPage } from '@/components/public/PublicBusinessPage'

interface Props {
  params: Promise<{ slug: string }>
}

export default async function PublicSlugPage({ params }: Props) {
  const { slug } = await params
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
