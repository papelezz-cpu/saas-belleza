-- ================================================================
-- Horarios de trabajo por empleado
-- Ejecutar en Supabase SQL Editor
-- ================================================================

CREATE TABLE IF NOT EXISTS staff_schedules (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id     UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  day_of_week  SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  -- 0 = Domingo, 1 = Lunes, 2 = Martes, 3 = Miercoles,
  -- 4 = Jueves,  5 = Viernes, 6 = Sabado
  start_time   TEXT NOT NULL DEFAULT '09:00',  -- formato HH:MM
  end_time     TEXT NOT NULL DEFAULT '18:00',
  is_working   BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (staff_id, day_of_week)
);

-- RLS
ALTER TABLE staff_schedules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Tenant admin manages schedules" ON staff_schedules;
CREATE POLICY "Tenant admin manages schedules" ON staff_schedules
  USING (
    staff_id IN (
      SELECT s.id FROM staff s
      JOIN profiles p ON p.tenant_id = s.tenant_id
      WHERE p.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Public read staff schedules" ON staff_schedules;
CREATE POLICY "Public read staff schedules" ON staff_schedules
  FOR SELECT USING (true);

-- Insertar horario por defecto (Lun-Vie 09:00-18:00) para empleados existentes
-- que aun no tienen horario registrado
INSERT INTO staff_schedules (staff_id, day_of_week, start_time, end_time, is_working)
SELECT s.id, d.day, '09:00', '18:00',
  CASE WHEN d.day BETWEEN 1 AND 5 THEN true ELSE false END
FROM staff s
CROSS JOIN (VALUES (0),(1),(2),(3),(4),(5),(6)) AS d(day)
WHERE NOT EXISTS (
  SELECT 1 FROM staff_schedules ss
  WHERE ss.staff_id = s.id AND ss.day_of_week = d.day
);
