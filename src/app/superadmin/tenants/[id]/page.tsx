import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { TenantForm } from '@/components/superadmin/TenantForm'
import { CreateUserForm } from '@/components/superadmin/CreateUserForm'
import { ChevronLeft, Users } from 'lucide-react'
import Link from 'next/link'
import type { ModuleKey } from '@/lib/supabase/types'

interface Props {
  params: Promise<{ id: string }>
}

export default async function TenantDetailPage({ params }: Props) {
  const { id } = await params
  const supabase = await createClient()

  const [{ data: tenant }, { data: modules }, { data: users }, { data: images }] = await Promise.all([
    supabase.from('tenants').select('*').eq('id', id).single(),
    supabase.from('tenant_modules').select('module_key, is_active').eq('tenant_id', id),
    supabase.from('profiles').select('id, full_name, phone').eq('tenant_id', id).eq('role', 'tenant_admin'),
    supabase.from('tenant_images').select('kind, position, image_url').eq('tenant_id', id),
  ])

  if (!tenant) notFound()

  const activeModules = (modules ?? []).filter(m => m.is_active).map(m => m.module_key as ModuleKey)

  const salonHero1     = (images ?? []).find(i => i.kind === 'hero' && i.position === 0)?.image_url ?? ''
  const salonHero2     = (images ?? []).find(i => i.kind === 'hero' && i.position === 1)?.image_url ?? ''
  const salonExperience= (images ?? []).find(i => i.kind === 'experience' && i.position === 0)?.image_url ?? ''

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <Link href="/superadmin/tenants"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--text-muted)', textDecoration: 'none', marginBottom: 10 }}>
            <ChevronLeft style={{ width: 14, height: 14 }} /> Volver a negocios
          </Link>
          <h1 className="page-title">{tenant.name}</h1>
          <p className="page-subtitle">Edita la informacion y modulos de este negocio</p>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <TenantForm
          mode="edit"
          tenantId={id}
          defaultValues={{
            name:                 tenant.name,
            business_type:        tenant.business_type,
            phone:                tenant.phone ?? '',
            email:                tenant.email ?? '',
            brand_color:          tenant.brand_color,
            is_active:            tenant.is_active,
            slug:                 tenant.slug ?? '',
            description:          tenant.description ?? '',
            public_page_enabled:  tenant.public_page_enabled ?? false,
            address:              tenant.address ?? '',
            hero_image_url:       tenant.hero_image_url ?? '',
            instagram_url:        tenant.instagram_url ?? '',
            tiktok_url:           tenant.tiktok_url ?? '',
            facebook_url:         tenant.facebook_url ?? '',
            whatsapp_number:      tenant.whatsapp_number ?? '',
            salon_hero_1:         salonHero1,
            salon_hero_2:         salonHero2,
            salon_experience:     salonExperience,
          }}
          activeModules={activeModules}
        />

        {/* Usuarios del tenant */}
        <div className="surface" style={{ padding: '24px 26px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
            <Users style={{ width: 15, height: 15, color: 'var(--text-muted)' }} />
            <p style={{
              fontSize: 10, fontWeight: 700, letterSpacing: '.14em',
              textTransform: 'uppercase', color: 'var(--text-muted)',
            }}>
              Usuarios del negocio
            </p>
          </div>

          {users && users.length > 0 && (
            <div style={{ marginBottom: 20 }}>
              {users.map((u, i) => (
                <div key={u.id} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '12px 0',
                  borderBottom: i < users.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                }}>
                  <div>
                    <p style={{ fontSize: 14, fontWeight: 500, color: 'var(--text-primary)' }}>
                      {u.full_name ?? 'Sin nombre'}
                    </p>
                    {u.phone && (
                      <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{u.phone}</p>
                    )}
                  </div>
                  <span style={{
                    fontFamily: 'var(--font-mono), monospace',
                    fontSize: 11, color: 'var(--text-faint)',
                    letterSpacing: '.02em',
                  }}>
                    {u.id.slice(0, 8)}...
                  </span>
                </div>
              ))}
            </div>
          )}

          <CreateUserForm tenantId={id} />
        </div>
      </div>
    </div>
  )
}
