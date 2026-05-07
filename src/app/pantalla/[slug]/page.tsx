interface Props {
  params: Promise<{ slug: string }>
}

export default async function PantallaPage({ params }: Props) {
  const { slug } = await params

  return (
    <div style={{ background: '#0a0a0a', color: '#fff', height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 32 }}>
      Pantalla: {slug}
    </div>
  )
}
