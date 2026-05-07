-- ================================================================
-- Reservas grupales
-- Ejecutar en Supabase SQL Editor
-- ================================================================

ALTER TABLE appointments
  ADD COLUMN IF NOT EXISTS group_booking_id UUID DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_appointments_group
  ON appointments(group_booking_id)
  WHERE group_booking_id IS NOT NULL;
