-- ============================================================
-- SAAS BELLEZA — Esquema completo de base de datos
-- Ejecutar en Supabase SQL Editor (en orden)
-- ============================================================

-- ─────────────────────────────────────────────
-- 1. TABLAS PRINCIPALES
-- ─────────────────────────────────────────────

create table if not exists tenants (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  business_type text not null check (business_type in ('barberia','manicure','estetica','salon','otro')),
  phone         text,
  email         text,
  logo_url      text,
  brand_color   text default '#6366f1',
  is_active     boolean default true,
  created_at    timestamptz default now()
);

create table if not exists tenant_modules (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  module_key text not null check (module_key in ('agenda','whatsapp','ingresos','turnos','catalogo')),
  is_active  boolean default true,
  unique(tenant_id, module_key)
);

create table if not exists profiles (
  id        uuid primary key references auth.users(id) on delete cascade,
  tenant_id uuid references tenants(id) on delete set null,
  role      text not null check (role in ('superadmin','tenant_admin')),
  full_name text,
  phone     text
);

create table if not exists services (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references tenants(id) on delete cascade,
  name             text not null,
  description      text,
  duration_minutes int not null default 30,
  price            numeric(10,2) not null,
  is_active        boolean default true,
  created_at       timestamptz default now()
);

create table if not exists customers (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  uuid not null references tenants(id) on delete cascade,
  full_name  text not null,
  phone      text,
  email      text,
  notes      text,
  created_at timestamptz default now()
);

create table if not exists appointments (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null references tenants(id) on delete cascade,
  customer_id    uuid references customers(id) on delete set null,
  service_id     uuid references services(id) on delete set null,
  scheduled_at   timestamptz not null,
  status         text default 'pendiente' check (status in ('pendiente','confirmada','completada','cancelada')),
  notes          text,
  reminder_sent  boolean default false,
  created_at     timestamptz default now()
);

create table if not exists queue_entries (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references tenants(id) on delete cascade,
  customer_name text not null,
  phone         text,
  service_id    uuid references services(id) on delete set null,
  position      int not null,
  status        text default 'esperando' check (status in ('esperando','en_atencion','completado','cancelado')),
  arrived_at    timestamptz default now()
);

create table if not exists income_records (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null references tenants(id) on delete cascade,
  appointment_id uuid references appointments(id) on delete set null,
  service_id     uuid references services(id) on delete set null,
  customer_id    uuid references customers(id) on delete set null,
  amount         numeric(10,2) not null,
  payment_method text default 'efectivo' check (payment_method in ('efectivo','transferencia','tarjeta')),
  recorded_at    timestamptz default now(),
  notes          text
);

create table if not exists whatsapp_reminders (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      uuid not null references tenants(id) on delete cascade,
  appointment_id uuid references appointments(id) on delete cascade,
  phone          text not null,
  message        text not null,
  sent_at        timestamptz default now(),
  status         text default 'enviado'
);

-- ─────────────────────────────────────────────
-- 2. ÍNDICES DE RENDIMIENTO
-- ─────────────────────────────────────────────

create index if not exists idx_tenant_modules_tenant on tenant_modules(tenant_id);
create index if not exists idx_profiles_tenant on profiles(tenant_id);
create index if not exists idx_services_tenant on services(tenant_id);
create index if not exists idx_customers_tenant on customers(tenant_id);
create index if not exists idx_appointments_tenant on appointments(tenant_id);
create index if not exists idx_appointments_scheduled on appointments(tenant_id, scheduled_at);
create index if not exists idx_appointments_status on appointments(tenant_id, status);
create index if not exists idx_queue_tenant on queue_entries(tenant_id, status);
create index if not exists idx_income_tenant on income_records(tenant_id, recorded_at);
create index if not exists idx_whatsapp_tenant on whatsapp_reminders(tenant_id);

-- ─────────────────────────────────────────────
-- 3. HABILITAR RLS EN TODAS LAS TABLAS
-- ─────────────────────────────────────────────

alter table tenants          enable row level security;
alter table tenant_modules   enable row level security;
alter table profiles         enable row level security;
alter table services         enable row level security;
alter table customers        enable row level security;
alter table appointments     enable row level security;
alter table queue_entries    enable row level security;
alter table income_records   enable row level security;
alter table whatsapp_reminders enable row level security;

-- ─────────────────────────────────────────────
-- 4. FUNCIÓN AUXILIAR: obtener tenant_id del usuario autenticado
-- ─────────────────────────────────────────────

create or replace function get_my_tenant_id()
returns uuid
language sql
stable
security definer
as $$
  select tenant_id from profiles where id = auth.uid()
$$;

-- ─────────────────────────────────────────────
-- 5. FUNCIÓN AUXILIAR: verificar si es superadmin
-- ─────────────────────────────────────────────

create or replace function is_superadmin()
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1 from profiles where id = auth.uid() and role = 'superadmin'
  )
$$;

-- ─────────────────────────────────────────────
-- 6. POLÍTICAS RLS — tenants
-- ─────────────────────────────────────────────

-- Superadmin: acceso total
create policy "superadmin_all_tenants" on tenants
  for all
  using (is_superadmin())
  with check (is_superadmin());

-- Tenant admin: solo puede ver su propio tenant
create policy "tenant_admin_own_tenant" on tenants
  for select
  using (id = get_my_tenant_id());

-- ─────────────────────────────────────────────
-- 7. POLÍTICAS RLS — tenant_modules
-- ─────────────────────────────────────────────

create policy "superadmin_all_tenant_modules" on tenant_modules
  for all
  using (is_superadmin())
  with check (is_superadmin());

create policy "tenant_admin_own_modules" on tenant_modules
  for select
  using (tenant_id = get_my_tenant_id());

-- ─────────────────────────────────────────────
-- 8. POLÍTICAS RLS — profiles
-- ─────────────────────────────────────────────

create policy "superadmin_all_profiles" on profiles
  for all
  using (is_superadmin())
  with check (is_superadmin());

-- Cada usuario puede leer y actualizar su propio perfil
create policy "own_profile_select" on profiles
  for select
  using (id = auth.uid());

create policy "own_profile_update" on profiles
  for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- ─────────────────────────────────────────────
-- 9. POLÍTICAS RLS — services
-- ─────────────────────────────────────────────

create policy "superadmin_all_services" on services
  for all
  using (is_superadmin())
  with check (is_superadmin());

create policy "tenant_admin_own_services" on services
  for all
  using (tenant_id = get_my_tenant_id())
  with check (tenant_id = get_my_tenant_id());

-- ─────────────────────────────────────────────
-- 10. POLÍTICAS RLS — customers
-- ─────────────────────────────────────────────

create policy "superadmin_all_customers" on customers
  for all
  using (is_superadmin())
  with check (is_superadmin());

create policy "tenant_admin_own_customers" on customers
  for all
  using (tenant_id = get_my_tenant_id())
  with check (tenant_id = get_my_tenant_id());

-- ─────────────────────────────────────────────
-- 11. POLÍTICAS RLS — appointments
-- ─────────────────────────────────────────────

create policy "superadmin_all_appointments" on appointments
  for all
  using (is_superadmin())
  with check (is_superadmin());

create policy "tenant_admin_own_appointments" on appointments
  for all
  using (tenant_id = get_my_tenant_id())
  with check (tenant_id = get_my_tenant_id());

-- ─────────────────────────────────────────────
-- 12. POLÍTICAS RLS — queue_entries
-- ─────────────────────────────────────────────

create policy "superadmin_all_queue" on queue_entries
  for all
  using (is_superadmin())
  with check (is_superadmin());

create policy "tenant_admin_own_queue" on queue_entries
  for all
  using (tenant_id = get_my_tenant_id())
  with check (tenant_id = get_my_tenant_id());

-- ─────────────────────────────────────────────
-- 13. POLÍTICAS RLS — income_records
-- ─────────────────────────────────────────────

create policy "superadmin_all_income" on income_records
  for all
  using (is_superadmin())
  with check (is_superadmin());

create policy "tenant_admin_own_income" on income_records
  for all
  using (tenant_id = get_my_tenant_id())
  with check (tenant_id = get_my_tenant_id());

-- ─────────────────────────────────────────────
-- 14. POLÍTICAS RLS — whatsapp_reminders
-- ─────────────────────────────────────────────

create policy "superadmin_all_whatsapp" on whatsapp_reminders
  for all
  using (is_superadmin())
  with check (is_superadmin());

create policy "tenant_admin_own_whatsapp" on whatsapp_reminders
  for all
  using (tenant_id = get_my_tenant_id())
  with check (tenant_id = get_my_tenant_id());

-- ─────────────────────────────────────────────
-- 15. TRIGGER: crear profile automáticamente al registrar usuario
-- ─────────────────────────────────────────────

create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into profiles (id, tenant_id, role, full_name)
  values (
    new.id,
    (new.raw_user_meta_data->>'tenant_id')::uuid,
    coalesce(new.raw_user_meta_data->>'role', 'tenant_admin'),
    coalesce(new.raw_user_meta_data->>'full_name', new.email)
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- ─────────────────────────────────────────────
-- 16. DATO INICIAL: superadmin
-- Ejecutar DESPUÉS de crear el usuario en Supabase Auth
-- con email: admin@saas-belleza.com  y el rol 'superadmin'
-- ─────────────────────────────────────────────

-- Ejemplo (sustituir <USER_UUID> por el UUID real del usuario en auth.users):
-- insert into profiles (id, tenant_id, role, full_name)
-- values ('<USER_UUID>', null, 'superadmin', 'Super Admin')
-- on conflict (id) do update set role = 'superadmin', tenant_id = null;
