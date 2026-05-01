-- ============================================================
-- MIGRACIÓN: Sistema multi-empleado
-- Ejecutar en Supabase SQL Editor (idempotente)
-- ============================================================

-- 1. Tabla de empleados
create table if not exists staff (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references tenants(id) on delete cascade,
  full_name    text not null,
  phone        text,
  email        text,
  speciality   text,
  is_active    boolean default true,
  created_at   timestamptz default now()
);

-- 2. Servicios por empleado (many-to-many)
create table if not exists staff_services (
  staff_id   uuid not null references staff(id) on delete cascade,
  service_id uuid not null references services(id) on delete cascade,
  primary key (staff_id, service_id)
);

-- 3. Columna staff_id en appointments
alter table appointments
  add column if not exists staff_id uuid references staff(id) on delete set null;

-- 4. Índices
create index if not exists idx_staff_tenant      on staff(tenant_id, is_active);
create index if not exists idx_staff_services    on staff_services(staff_id);
create index if not exists idx_staff_services_s  on staff_services(service_id);
create index if not exists idx_appointments_staff on appointments(staff_id);

-- 5. RLS
alter table staff          enable row level security;
alter table staff_services enable row level security;

-- Políticas para staff
drop policy if exists "superadmin_all_staff"     on staff;
drop policy if exists "tenant_admin_own_staff"   on staff;
drop policy if exists "public_read_active_staff" on staff;

create policy "superadmin_all_staff" on staff
  for all using (is_superadmin()) with check (is_superadmin());

create policy "tenant_admin_own_staff" on staff
  for all
  using (tenant_id = get_my_tenant_id())
  with check (tenant_id = get_my_tenant_id());

create policy "public_read_active_staff" on staff
  for select to anon
  using (
    is_active = true
    and exists (select 1 from tenants where id = staff.tenant_id and is_active = true)
  );

-- Políticas para staff_services
drop policy if exists "superadmin_all_staff_services"   on staff_services;
drop policy if exists "tenant_admin_own_staff_services" on staff_services;
drop policy if exists "public_read_staff_services"      on staff_services;

create policy "superadmin_all_staff_services" on staff_services
  for all using (is_superadmin()) with check (is_superadmin());

create policy "tenant_admin_own_staff_services" on staff_services
  for all
  using (exists (select 1 from staff where id = staff_services.staff_id and tenant_id = get_my_tenant_id()))
  with check (exists (select 1 from staff where id = staff_services.staff_id and tenant_id = get_my_tenant_id()));

create policy "public_read_staff_services" on staff_services
  for select to anon
  using (exists (select 1 from staff where id = staff_services.staff_id and is_active = true));
