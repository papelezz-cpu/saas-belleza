-- ================================================================
-- Modulos nuevos: Ausencias, Recordatorios
-- Ejecutar en Supabase SQL Editor
-- ================================================================

-- ── Ausencias del equipo ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS staff_absences (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id    UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  tenant_id   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  date_start  DATE NOT NULL,
  date_end    DATE NOT NULL,
  type        TEXT NOT NULL DEFAULT 'vacacion'
                CHECK (type IN ('vacacion', 'permiso', 'enfermedad', 'otro')),
  reason      TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE staff_absences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Tenant admin manages absences" ON staff_absences;
CREATE POLICY "Tenant admin manages absences" ON staff_absences
  USING (
    tenant_id IN (
      SELECT p.tenant_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Public read absences" ON staff_absences;
CREATE POLICY "Public read absences" ON staff_absences
  FOR SELECT USING (true);

-- ── Configuracion de recordatorios ────────────────────────────
CREATE TABLE IF NOT EXISTS reminder_configs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE UNIQUE,
  is_active     BOOLEAN NOT NULL DEFAULT true,
  hours_before  INTEGER NOT NULL DEFAULT 24,
  channel       TEXT NOT NULL DEFAULT 'email'
                  CHECK (channel IN ('email', 'whatsapp', 'ambos')),
  subject       TEXT NOT NULL DEFAULT 'Recordatorio de tu cita',
  message       TEXT NOT NULL DEFAULT
    'Hola {{nombre}}, te recordamos tu cita de {{servicio}} el {{fecha}} a las {{hora}} en {{negocio}}. Si necesitas cancelar, comunicate con nosotros.',
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE reminder_configs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Tenant admin manages reminder_configs" ON reminder_configs;
CREATE POLICY "Tenant admin manages reminder_configs" ON reminder_configs
  USING (
    tenant_id IN (
      SELECT p.tenant_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

-- ── Historial de recordatorios enviados ───────────────────────
CREATE TABLE IF NOT EXISTS reminder_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  appointment_id  UUID REFERENCES appointments(id) ON DELETE SET NULL,
  channel         TEXT NOT NULL,
  recipient       TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'enviado'
                    CHECK (status IN ('enviado', 'fallido', 'pendiente')),
  sent_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE reminder_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Tenant admin reads reminder_logs" ON reminder_logs;
CREATE POLICY "Tenant admin reads reminder_logs" ON reminder_logs
  FOR SELECT USING (
    tenant_id IN (
      SELECT p.tenant_id FROM profiles p WHERE p.id = auth.uid()
    )
  );
