-- Configuración global de Fraganza.
--
-- Guarda valores que el administrador edita una vez y deben ver todos los
-- visitantes: conversión de moneda (COP/USD/Bs), IVA, tasa BCV del día e
-- imágenes de los frascos del armador.
--
-- Lectura pública; las escrituras pasan por la Edge Function catalog-admin con
-- service role (acción `settings_save`).

CREATE TABLE IF NOT EXISTS public.app_settings (
  id TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "app_settings_public_read" ON public.app_settings;
CREATE POLICY "app_settings_public_read"
  ON public.app_settings
  FOR SELECT
  TO anon, authenticated
  USING (true);

GRANT SELECT ON public.app_settings TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.touch_app_settings()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS app_settings_touch ON public.app_settings;
CREATE TRIGGER app_settings_touch
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_app_settings();
