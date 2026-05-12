import { notFound } from 'next/navigation'
import { getReservaByCode } from '@/lib/actions/bookings'
import { ReservaComprobante } from '@/components/public/ReservaComprobante'

interface Props {
  params: Promise<{ codigo: string }>
}

export default async function ReservaPage({ params }: Props) {
  const { codigo } = await params
  const data = await getReservaByCode(codigo)

  if (!data) notFound()

  return (
    <ReservaComprobante
      code={data.code}
      isGroup={data.isGroup}
      tenant={data.tenant}
      items={data.items}
    />
  )
}
