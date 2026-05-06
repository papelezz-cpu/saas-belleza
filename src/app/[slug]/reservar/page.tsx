import { notFound } from 'next/navigation'
import { getBookingPageData } from '@/lib/actions/bookings'
import { PremiumBookingPage } from '@/components/public/PremiumBookingPage'

interface Props {
  params: Promise<{ slug: string }>
}

export default async function PremiumReservarPage({ params }: Props) {
  const { slug } = await params
  const data = await getBookingPageData(slug)

  if (!data) notFound()
  if (!data.tenant.public_page_enabled) notFound()

  return (
    <PremiumBookingPage
      tenant={data.tenant}
      services={data.services}
      existingAppointments={data.appointments}
      staff={data.staff}
      staffServices={data.staffServices}
      staffSchedules={data.staffSchedules}
    />
  )
}
