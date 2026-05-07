import { requireTenantAdmin } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Monitor, ExternalLink, Tv, Info } from 'lucide-react'

export default async function PantallaPage() {
  const user     = await requireTenantAdmin()
  const supabase = await createClient()

  const { data: tenant } = await supabase
    .from('tenants')
    .select('name, slug, brand_color')
    .eq('id', user.tenantId!)
    .single()

  const displayUrl = tenant?.slug
    ? `${process.env.NEXT_PUBLIC_APP_URL ?? ''}/pantalla/${tenant.slug}`
    : null

  return (
    <div className="page-content">
      <div className="page-header">
        <h1 className="page-title">Pantalla de Turnos</h1>
        <p className="page-subtitle">Proyecta el estado de la fila en una pantalla o TV dentro del negocio</p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 680 }}>

        {/* URL card */}
        <div className="surface" style={{ padding: '28px 28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
            <div style={{
              width: 40, height: 40, borderRadius: 12,
              background: 'var(--gold-surface-2)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Tv style={{ width: 18, height: 18, color: 'var(--gold)' }} />
            </div>
            <div>
              <p style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>URL de la pantalla</p>
              <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Abre este enlace en el navegador del TV o monitor</p>
            </div>
          </div>

          {displayUrl ? (
            <>
              <div style={{
                display: 'flex', alignItems: 'center', gap: 12,
                padding: '12px 16px', borderRadius: 10,
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-default)',
                marginBottom: 16,
              }}>
                <code style={{
                  flex: 1, fontSize: 13, color: 'var(--gold)',
                  fontFamily: 'var(--font-mono), monospace',
                  wordBreak: 'break-all',
                }}>
                  {displayUrl}
                </code>
                <a
                  href={displayUrl}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6,
                    padding: '8px 16px', borderRadius: 8,
                    background: 'var(--gold)', color: 'var(--gold-fg)',
                    fontSize: 13, fontWeight: 600, textDecoration: 'none',
                    flexShrink: 0, whiteSpace: 'nowrap',
                  }}
                >
                  <ExternalLink style={{ width: 13, height: 13 }} />
                  Abrir
                </a>
              </div>
              <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                La pantalla se actualiza automáticamente cuando cambia la fila. No requiere recargar.
              </p>
            </>
          ) : (
            <div style={{
              padding: '16px', borderRadius: 10,
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
            }}>
              <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                Configura el <strong>slug</strong> del negocio en el panel del superadmin para generar la URL de la pantalla.
              </p>
            </div>
          )}
        </div>

        {/* Instructions */}
        <div className="surface" style={{ padding: '24px 28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
            <Info style={{ width: 15, height: 15, color: 'var(--text-muted)' }} />
            <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
              Cómo usar
            </p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {[
              { n: '1', text: 'Conecta un TV o monitor al negocio con un cable HDMI o por Chromecast.' },
              { n: '2', text: 'Abre el navegador en el TV y navega a la URL de arriba.' },
              { n: '3', text: 'Activa modo pantalla completa (F11 en PC, o el botón de pantalla completa en el TV).' },
              { n: '4', text: 'La pantalla mostrará automáticamente quién está siendo atendido y quién sigue en la fila, actualizándose en tiempo real.' },
            ].map(({ n, text }) => (
              <div key={n} style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                <div style={{
                  width: 26, height: 26, borderRadius: '50%', flexShrink: 0,
                  background: 'var(--gold-surface)', border: '1px solid var(--gold-border)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--gold)' }}>{n}</span>
                </div>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, paddingTop: 3 }}>{text}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Preview */}
        <div className="surface" style={{ padding: '24px 28px' }}>
          <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 16 }}>
            Vista previa
          </p>
          <div style={{
            borderRadius: 12, overflow: 'hidden',
            border: '1px solid var(--border-subtle)',
            aspectRatio: '16/9', position: 'relative',
            background: '#0A0A0A',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <div style={{ textAlign: 'center' }}>
              <Monitor style={{ width: 32, height: 32, color: 'rgba(255,255,255,.2)', marginBottom: 10 }} />
              <p style={{ fontSize: 13, color: 'rgba(255,255,255,.3)' }}>
                La pantalla muestra la fila en tiempo real
              </p>
              {displayUrl && (
                <a
                  href={displayUrl}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6,
                    marginTop: 16, padding: '8px 18px', borderRadius: 8,
                    background: tenant?.brand_color ?? 'var(--gold)',
                    color: '#0D0D0D', fontSize: 13, fontWeight: 700,
                    textDecoration: 'none',
                  }}
                >
                  <ExternalLink style={{ width: 13, height: 13 }} />
                  Ver pantalla
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
