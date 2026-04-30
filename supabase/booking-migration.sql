-- ============================================================
-- MIGRACIÓN: Sistema de reservas públicas
-- Ejecutar en Supabase SQL Editor (idempotente — se puede correr varias veces)
-- ============================================================

-- 1. Agregar slug al tenant (identificador público único)
alter table tenants
  add column if not exists slug text unique,
  add column if not exists booking_mode text not null default 'auto'
    check (booking_mode in ('auto', 'manual'));

-- Generar slugs para tenants existentes (si los hay)
update tenants
set slug = lower(regexp_replace(
  translate(name, 'áéíóúÁÉÍÓÚàèìòùÀÈÌÒÙäëïöüÄËÏÖÜñÑ',
                  'aeiouAEIOUaeiouAEIOUaeiouAEIOUnn'),
  '[^a-z0-9]+', '-', 'g'
))
where slug is null;

-- 2. Marcar el origen de cada cita (dashboard vs reserva pública)
alter table appointments
  add column if not exists source text not null default 'dashboard'
    check (source in ('dashboard', 'public'));

-- 3. Índices
create index if not exists idx_tenants_slug on tenants(slug);
create index if not exists idx_appointments_source_status
  on appointments(tenant_id, source, status);

-- ============================================================
-- POLÍTICAS RLS para acceso anónimo (página de reserva pública)
-- ============================================================

drop policy if exists "public_read_active_tenants"               on tenants;
drop policy if exists "public_read_active_services"              on services;
drop policy if exists "public_read_appointments_for_conflict"    on appointments;
drop policy if exists "public_insert_customers"                  on customers;
drop policy if exists "public_insert_appointments"               on appointments;

create policy "public_read_active_tenants" on tenants
  for select to anon
  using (is_active = true);

create policy "public_read_active_services" on services
  for select to anon
  using (
    is_active = true
    and exists (select 1 from tenants where id = services.tenant_id and is_active = true)
  );

create policy "public_read_appointments_for_conflict" on appointments
  for select to anon
  using (
    status != 'cancelada'
    and exists (select 1 from tenants where id = appointments.tenant_id and is_active = true)
  );

create policy "public_insert_customers" on customers
  for insert to anon
  with check (
    exists (select 1 from tenants where id = customers.tenant_id and is_active = true)
  );

create policy "public_insert_appointments" on appointments
  for insert to anon
  with check (
    source = 'public'
    and exists (select 1 from tenants where id = appointments.tenant_id and is_active = true)
  );
