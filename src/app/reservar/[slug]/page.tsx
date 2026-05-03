import { notFound } from 'next/navigation'
import { getBookingPageData } from '@/lib/actions/bookings'
import { BookingPage } from '@/components/public/BookingPage'

interface Props {
  params: Promise<{ slug: string }>
}

export default async function ReservarPage({ params }: Props) {
  const { slug } = await params
  const data = await getBookingPageData(slug)

  if (!data) notFound()

  return (
    <BookingPage
      tenant={data.tenant}
      services={data.services}
      existingAppointments={data.appointments}
      staff={data.staff}
      staffServices={data.staffServices}
      staffSchedules={data.staffSchedules}
    />
  )
}
