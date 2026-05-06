-- ================================================================
-- Horario quebrado + Página pública por negocio
-- Ejecutar en Supabase SQL Editor
-- ================================================================

-- ── Horario quebrado: columnas de descanso ────────────────────
ALTER TABLE staff_schedules
  ADD COLUMN IF NOT EXISTS break_start TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS break_end   TEXT DEFAULT NULL;

-- ── Página pública del negocio ────────────────────────────────
ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS public_page_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS description         TEXT DEFAULT NULL;

-- Índice para búsqueda por slug (ya debe existir, por si acaso)
CREATE INDEX IF NOT EXISTS idx_tenants_slug ON tenants(slug);
