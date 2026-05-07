-- ================================================================
-- Actualizar constraint de module_key para incluir todos los modulos
-- Ejecutar en Supabase SQL Editor
-- ================================================================

ALTER TABLE tenant_modules
  DROP CONSTRAINT IF EXISTS tenant_modules_module_key_check;

ALTER TABLE tenant_modules
  ADD CONSTRAINT tenant_modules_module_key_check
  CHECK (module_key IN (
    'agenda',
    'whatsapp',
    'ingresos',
    'turnos',
    'catalogo',
    'analytics',
    'ausencias',
    'recordatorios',
    'pantalla'
  ));
