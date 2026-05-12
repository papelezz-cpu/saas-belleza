'use client'

import { useRef, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { toPng } from 'html-to-image'
import {
  CheckCircle2, Download, Calendar as CalendarIcon, Copy, Check,
  MapPin, Phone, Scissors, Flower2, Sparkles, ArrowLeft, Share2,
} from 'lucide-react'

/* ── Types ─────────────────────────────────────────────── */
type Tenant = {
  id: string; name: string; business_type: string
  slug: string | null; brand_color: string
  phone: string | null; email: string | null
  address: string | null
}
type Service  = { id: string; name: string; duration_minutes: number; price: number } | null
type Staff    = { id: string; full_name: string; speciality: string | null } | null
type Customer = { id: string; full_name: string; phone: string | null; email: string | null } | null
type Item     = { id: string; scheduled_at: string; status: string; service: Service; staff: Staff; customer: Customer }

interface Props {
  code:    string
  isGroup: boolean
  tenant:  Tenant
  items:   Item[]
}

/* ── Helpers ──────────────────────────────────────────── */
function rgb(hex: string): [number, number, number] {
  const m = hex.replace('#','').match(/^([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i)
  return m ? [parseInt(m[1],16),parseInt(m[2],16),parseInt(m[3],16)] : [198,161,91]
}
function alpha(hex: string, a: number) { const [r,g,b] = rgb(hex); return `rgba(${r},${g},${b},${a})` }
function fg(hex: string) {
  const [r,g,b] = rgb(hex).map(c => { const n=c/255; return n<=.04?n/12.92:Math.pow((n+.055)/1.055,2.4) })
  return .2126*r+.7152*g+.0722*b>.35 ? '#0a0a0a' : '#ffffff'
}
function fmtMoney(n: number) { return n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }

type Vertical = 'barberia' | 'beauty' | 'tech'
function verticalOf(bt: string): Vertical {
  if (bt === 'barberia') return 'barberia'
  if (bt === 'manicure' || bt === 'estetica' || bt === 'salon') return 'beauty'
  return 'tech'
}

/* ── Theme tokens por vertical ────────────────────────── */
function themeFor(v: Vertical) {
  if (v === 'barberia') return {
    bg: '#0A0A0A', card: '#141414', text: '#FFFFFF',
    sub: 'rgba(255,255,255,.7)', mut: 'rgba(255,255,255,.45)', dim: 'rgba(255,255,255,.25)',
    line: 'rgba(255,255,255,.08)', lineAlt: 'rgba(255,255,255,.04)',
    cardAlt: 'rgba(255,255,255,.03)', codeBg: 'rgba(255,255,255,.05)',
    btnBg: '#FFFFFF', btnFg: '#0A0A0A', isDark: true,
  }
  if (v === 'beauty') return {
    bg: '#F7EFE8', card: '#FFFFFF', text: '#1E1E1E',
    sub: '#4A4A4A', mut: '#9A8E84', dim: '#C0B5AB',
    line: 'rgba(43,43,43,.08)', lineAlt: 'rgba(43,43,43,.04)',
    cardAlt: '#FDF9F6', codeBg: '#F0E6DE',
    btnBg: '#1E1E1E', btnFg: '#FFFFFF', isDark: false,
  }
  return {
    bg: '#F4F4F6', card: '#FFFFFF', text: '#0A0A10',
    sub: '#3A3A50', mut: '#717185', dim: '#BEBECF',
    line: 'rgba(0,0,0,.08)', lineAlt: 'rgba(0,0,0,.04)',
    cardAlt: '#FAFAFC', codeBg: '#F0F0F4',
    btnBg: '#0A0A10', btnFg: '#FFFFFF', isDark: false,
  }
}

/* ── ICS generation ───────────────────────────────────── */
function buildICS(items: Item[], tenant: Tenant): string {
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'
  const events = items.map(it => {
    if (!it.service) return ''
    const start = parseISO(it.scheduled_at)
    const end = new Date(start.getTime() + it.service.duration_minutes * 60000)
    const summary = `${it.service.name} — ${tenant.name}`
    const description = it.staff ? `Con ${it.staff.full_name}` : ''
    return [
      'BEGIN:VEVENT',
      `UID:${it.id}@bfour`,
      `DTSTART:${fmt(start)}`,
      `DTEND:${fmt(end)}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:${description}`,
      tenant.address ? `LOCATION:${tenant.address.replace(/\n/g, ' ')}` : '',
      'END:VEVENT',
    ].filter(Boolean).join('\r\n')
  }).filter(Boolean).join('\r\n')

  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//bfour//ES', events, 'END:VCALENDAR'].join('\r\n')
}

/* ================================================================
   MAIN
   ================================================================ */
export function ReservaComprobante({ code, isGroup, tenant, items }: Props) {
  const ac        = tenant.brand_color || '#C6A15B'
  const fgc       = fg(ac)
  const vertical  = verticalOf(tenant.business_type)
  const t         = themeFor(vertical)
  const BrandIcon = vertical === 'beauty' ? Flower2 : vertical === 'tech' ? Sparkles : Scissors

  const cardRef = useRef<HTMLDivElement>(null)
  const [copied, setCopied]       = useState(false)
  const [capturing, setCapturing] = useState(false)

  const first        = items[0]
  const startDate    = first ? parseISO(first.scheduled_at) : new Date()
  const totalPrice   = items.reduce((sum, it) => sum + (it.service ? Number(it.service.price) : 0), 0)
  const totalMin     = items.reduce((sum, it) => sum + (it.service?.duration_minutes ?? 0), 0)
  const shortCode    = code.slice(0, 8).toUpperCase()
  const isConfirmed  = items.every(it => it.status === 'confirmada')

  const backHref = tenant.slug ? `/${tenant.slug}` : '/'

  /* ── Captura: Web Share + fallback download ── */
  async function handleCapture() {
    if (!cardRef.current) return
    setCapturing(true)
    try {
      const png = await toPng(cardRef.current, {
        pixelRatio: 2,
        backgroundColor: t.card,
        cacheBust: true,
        skipFonts: true,
      })

      // Web Share API (mobile)
      try {
        const blob = await (await fetch(png)).blob()
        const file = new File([blob], `reserva-${shortCode}.png`, { type: 'image/png' })
        const navAny = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean }
        if (navAny.share && navAny.canShare && navAny.canShare({ files: [file] })) {
          await navAny.share({ files: [file], title: 'Mi reserva', text: `Comprobante ${tenant.name}` } as ShareData & { files: File[] })
          return
        }
      } catch {/* falla la share, usamos download */}

      // Fallback: descarga directa
      const link = document.createElement('a')
      link.href = png
      link.download = `reserva-${shortCode}.png`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    } catch (e) {
      console.error('[capture] error:', e)
    } finally {
      setCapturing(false)
    }
  }

  function handleAddToCalendar() {
    const ics  = buildICS(items, tenant)
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href = url
    a.download = `reserva-${shortCode}.ics`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function handleCopyCode() {
    navigator.clipboard.writeText(shortCode)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="rc-root" style={{ background: t.bg, color: t.text }}>

      {/* Top bar minimal */}
      <header className="rc-top">
        <a href={backHref} className="rc-back" style={{ color: t.sub, background: t.cardAlt }}>
          <ArrowLeft style={{ width: 14, height: 14 }} />
          <span>Volver</span>
        </a>
      </header>

      {/* Hero */}
      <section className="rc-hero">
        <div className="rc-hero-icon" style={{
          background: isConfirmed ? 'rgba(82,208,142,.1)' : alpha(ac, .12),
          borderColor: isConfirmed ? 'rgba(82,208,142,.3)' : alpha(ac, .35),
        }}>
          <CheckCircle2 style={{ width: 38, height: 38, color: isConfirmed ? '#52D08E' : ac }} />
          <span className="rc-confetti">
            {Array.from({ length: 8 }).map((_, i) => (
              <i key={i} style={{
                transform: `rotate(${i * 45}deg) translateY(-46px)`,
                background: i % 2 ? ac : '#52D08E',
              }} />
            ))}
          </span>
        </div>
        <p className="rc-kicker" style={{ color: t.mut }}>
          {isConfirmed ? '¡Reserva confirmada!' : 'Solicitud enviada'}
        </p>
        <h1 className="rc-when" style={{ color: t.text }}>
          {format(startDate, "EEEE d 'de' MMMM", { locale: es })}
          <br />
          <strong>{format(startDate, 'HH:mm')} hrs</strong>
        </h1>
      </section>

      {/* Comprobante (capturable) */}
      <div className="rc-card-wrap">
        <div ref={cardRef} className="rc-card" style={{
          background: t.card, color: t.text,
          boxShadow: t.isDark ? '0 0 0 1px rgba(255,255,255,.04), 0 24px 60px rgba(0,0,0,.6)' : '0 0 0 1px rgba(0,0,0,.04), 0 24px 60px rgba(0,0,0,.08)',
        }}>
          {/* Top accent bar */}
          <div className="rc-card-bar" style={{ background: ac, boxShadow: `0 0 12px ${alpha(ac, .5)}` }} />

          <div className="rc-card-body">
            {/* Negocio */}
            <div className="rc-biz">
              <div className="rc-biz-mark" style={{ background: alpha(ac, .14), color: ac }}>
                <BrandIcon style={{ width: 18, height: 18 }} />
              </div>
              <div className="rc-biz-info">
                <p className="rc-biz-name" style={{ color: t.text }}>{tenant.name}</p>
                <p className="rc-biz-type" style={{ color: t.mut }}>{tenant.business_type}</p>
              </div>
            </div>

            {/* Detalle: servicio(s) */}
            <div className="rc-section">
              <p className="rc-label" style={{ color: t.mut }}>{isGroup ? `Servicios · ${items.length} personas` : 'Servicio'}</p>
              {items.map((it, i) => (
                <div key={it.id} className="rc-row" style={{ borderColor: t.lineAlt }}>
                  <div className="rc-row-left">
                    {isGroup && <span className="rc-num" style={{ background: ac, color: fgc }}>{i + 1}</span>}
                    <div>
                      <p className="rc-row-name" style={{ color: t.text }}>{it.service?.name ?? '—'}</p>
                      <p className="rc-row-meta" style={{ color: t.mut }}>
                        {format(parseISO(it.scheduled_at), 'HH:mm')} hrs
                        {it.staff && <> · {it.staff.full_name}</>}
                        {isGroup && it.customer?.full_name && <> · {it.customer.full_name}</>}
                        {it.service?.duration_minutes && <> · {it.service.duration_minutes} min</>}
                      </p>
                    </div>
                  </div>
                  {it.service?.price !== undefined && (
                    <span className="rc-row-price" style={{ color: t.text }}>${fmtMoney(Number(it.service.price))}</span>
                  )}
                </div>
              ))}
            </div>

            {/* Total */}
            <div className="rc-total" style={{ borderColor: t.line }}>
              <div>
                <p className="rc-label" style={{ color: t.mut }}>Total</p>
                <p className="rc-total-meta" style={{ color: t.mut }}>{totalMin} min{isGroup ? ` · ${items.length} personas` : ''}</p>
              </div>
              <p className="rc-total-amt" style={{ color: t.text }}>${fmtMoney(totalPrice)}</p>
            </div>

            {/* Código */}
            <div className="rc-code" style={{ background: t.codeBg }}>
              <div>
                <p className="rc-label" style={{ color: t.mut }}>Código de reserva</p>
                <p className="rc-code-val" style={{ color: t.text }}>#{shortCode}</p>
              </div>
              <button onClick={handleCopyCode} className="rc-copy" style={{
                background: copied ? '#52D08E' : alpha(ac, .15),
                color: copied ? '#FFFFFF' : ac,
              }}>
                {copied ? <><Check style={{ width: 13, height: 13 }} /> Copiado</> : <><Copy style={{ width: 13, height: 13 }} /> Copiar</>}
              </button>
            </div>

            {/* Contacto + ubicación */}
            {(tenant.address || tenant.phone) && (
              <div className="rc-contact" style={{ borderColor: t.line }}>
                {tenant.address && (
                  <div className="rc-contact-row">
                    <MapPin style={{ width: 14, height: 14, color: t.mut, flexShrink: 0, marginTop: 2 }} />
                    <span style={{ color: t.sub }}>{tenant.address}</span>
                  </div>
                )}
                {tenant.phone && (
                  <a href={`tel:${tenant.phone}`} className="rc-contact-row" style={{ color: t.sub, textDecoration: 'none' }}>
                    <Phone style={{ width: 14, height: 14, color: t.mut, flexShrink: 0 }} />
                    <span>{tenant.phone}</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Acciones */}
      <div className="rc-actions">
        <button onClick={handleCapture} disabled={capturing} className="rc-btn rc-btn-primary" style={{
          background: t.btnBg, color: t.btnFg,
        }}>
          {capturing
            ? <>Generando…</>
            : (typeof navigator !== 'undefined' && /Mobi|Android/i.test(navigator.userAgent))
              ? <><Share2 style={{ width: 15, height: 15 }} /> Guardar comprobante</>
              : <><Download style={{ width: 15, height: 15 }} /> Descargar imagen</>
          }
        </button>
        <button onClick={handleAddToCalendar} className="rc-btn rc-btn-ghost" style={{
          background: t.cardAlt, color: t.text, borderColor: t.line,
        }}>
          <CalendarIcon style={{ width: 15, height: 15 }} /> Agregar al calendario
        </button>
      </div>

      <p className="rc-foot" style={{ color: t.mut }}>
        Toma una captura o guarda este comprobante para mostrarlo al llegar.
      </p>

      <style>{`
        .rc-root{
          min-height:100dvh; padding:0 0 60px;
          font-family:"Inter","SF Pro Text",-apple-system,system-ui,sans-serif;
          -webkit-font-smoothing:antialiased; font-feature-settings:"ss01","cv11";
        }
        .rc-root *{box-sizing:border-box; -webkit-tap-highlight-color:transparent}

        .rc-top{padding:18px 24px;display:flex;align-items:center}
        .rc-back{display:inline-flex;align-items:center;gap:7px;padding:8px 14px;border-radius:10px;font-size:12.5px;font-weight:500;text-decoration:none;transition:.15s}
        .rc-back:hover{transform:translateX(-2px)}

        .rc-hero{padding:8px 24px 32px;display:flex;flex-direction:column;align-items:center;text-align:center;max-width:520px;margin:0 auto}
        .rc-hero-icon{width:88px;height:88px;border-radius:50%;border:1.5px solid;display:flex;align-items:center;justify-content:center;margin-bottom:24px;position:relative}
        .rc-confetti{position:absolute;inset:0;pointer-events:none}
        .rc-confetti i{position:absolute;left:50%;top:50%;width:5px;height:5px;border-radius:1px;transform-origin:center 50px;display:block;animation:rc-pop .65s ease-out backwards}
        .rc-confetti i:nth-child(1){animation-delay:.05s}
        .rc-confetti i:nth-child(2){animation-delay:.1s}
        .rc-confetti i:nth-child(3){animation-delay:.15s}
        .rc-confetti i:nth-child(4){animation-delay:.2s}
        .rc-confetti i:nth-child(5){animation-delay:.05s}
        .rc-confetti i:nth-child(6){animation-delay:.1s}
        .rc-confetti i:nth-child(7){animation-delay:.15s}
        .rc-confetti i:nth-child(8){animation-delay:.2s}
        .rc-kicker{font-size:11px;font-weight:600;letter-spacing:.16em;text-transform:uppercase;margin:0 0 14px}
        .rc-when{font-size:30px;line-height:1.18;letter-spacing:-.025em;font-weight:400;margin:0;text-transform:capitalize}
        .rc-when strong{font-weight:700}

        .rc-card-wrap{padding:0 20px;max-width:520px;margin:0 auto}
        .rc-card{border-radius:22px;overflow:hidden;position:relative}
        .rc-card-bar{height:4px}
        .rc-card-body{padding:24px 24px 22px;display:flex;flex-direction:column;gap:22px}

        .rc-biz{display:flex;align-items:center;gap:13px}
        .rc-biz-mark{width:42px;height:42px;border-radius:12px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
        .rc-biz-name{font-size:16px;font-weight:700;letter-spacing:-.015em;margin:0 0 2px}
        .rc-biz-type{font-size:11.5px;text-transform:capitalize;margin:0;letter-spacing:-.005em}

        .rc-section{display:flex;flex-direction:column;gap:6px}
        .rc-label{font-size:10.5px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;margin:0 0 6px}
        .rc-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid;border-color:inherit}
        .rc-row:last-child{border-bottom:none}
        .rc-row-left{display:flex;align-items:center;gap:11px;flex:1;min-width:0}
        .rc-num{width:22px;height:22px;border-radius:7px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;flex-shrink:0}
        .rc-row-name{font-size:14.5px;font-weight:600;letter-spacing:-.01em;margin:0 0 3px}
        .rc-row-meta{font-size:12px;margin:0;line-height:1.4}
        .rc-row-price{font-size:15px;font-weight:600;flex-shrink:0;font-variant-numeric:tabular-nums}

        .rc-total{display:flex;align-items:center;justify-content:space-between;padding-top:18px;border-top:1px solid}
        .rc-total-meta{font-size:11.5px;margin:3px 0 0}
        .rc-total-amt{font-size:26px;font-weight:700;letter-spacing:-.03em;margin:0;font-variant-numeric:tabular-nums}

        .rc-code{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-radius:14px;gap:12px}
        .rc-code-val{font-size:20px;font-weight:700;letter-spacing:.06em;margin:4px 0 0;font-family:"SF Mono","JetBrains Mono",monospace}
        .rc-copy{display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:999px;border:none;cursor:pointer;font-family:inherit;font-size:11.5px;font-weight:600;transition:.18s}

        .rc-contact{display:flex;flex-direction:column;gap:10px;padding-top:18px;border-top:1px solid}
        .rc-contact-row{display:flex;align-items:flex-start;gap:9px;font-size:13px;line-height:1.45}

        .rc-actions{display:flex;flex-direction:column;gap:10px;padding:24px 20px 0;max-width:520px;margin:0 auto}
        .rc-btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;height:50px;border-radius:14px;border:1px solid transparent;cursor:pointer;font-family:inherit;font-size:14.5px;font-weight:600;letter-spacing:-.005em;transition:.18s}
        .rc-btn-primary{border:none}
        .rc-btn-primary:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 12px 28px rgba(0,0,0,.18)}
        .rc-btn-primary:disabled{opacity:.6;cursor:not-allowed}
        .rc-btn-ghost{border-style:solid}
        .rc-btn-ghost:hover{transform:translateY(-1px)}

        .rc-foot{font-size:12px;text-align:center;padding:18px 24px 0;max-width:520px;margin:0 auto;line-height:1.5}

        @keyframes rc-pop{0%{transform:rotate(var(--r,0)) translateY(-30px) scale(0);opacity:1}100%{transform:rotate(var(--r,0)) translateY(-50px) scale(1);opacity:0}}

        @media (min-width:768px){
          .rc-hero{padding-top:48px}
          .rc-when{font-size:36px}
        }
      `}</style>
    </div>
  )
}
