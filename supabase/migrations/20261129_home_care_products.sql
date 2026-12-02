-- Catálogo de las nuevas líneas de negocio:
--   diffuser  -> Difusores
--   essence   -> Esencias para humidificadores
--   ambient   -> Ambientadores
--   textile   -> Perfumes para textiles
--   pet       -> Perfumes para mascotas
--   barber    -> Perfumes de barbería
--
-- La lectura es pública (el catálogo lo ve cualquier visitante) y las
-- escrituras pasan por la Edge Function catalog-admin con service role.

CREATE TABLE IF NOT EXISTS public.home_care_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  line TEXT NOT NULL CHECK (line IN ('diffuser', 'essence', 'ambient', 'textile', 'pet', 'barber')),
  name TEXT NOT NULL,
  family TEXT,
  notes JSONB DEFAULT '[]'::jsonb,
  description TEXT,
  image_url TEXT,
  price NUMERIC(12, 2),
  capacity TEXT,
  is_customized BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS home_care_products_line_idx
  ON public.home_care_products (line, created_at);

ALTER TABLE public.home_care_products ENABLE ROW LEVEL SECURITY;

-- Lectura pública: el catálogo se muestra a todos los visitantes.
DROP POLICY IF EXISTS "home_care_products_public_read" ON public.home_care_products;
CREATE POLICY "home_care_products_public_read"
  ON public.home_care_products
  FOR SELECT
  TO anon, authenticated
  USING (true);

GRANT SELECT ON public.home_care_products TO anon, authenticated;

-- Mantiene updated_at al día en cada edición.
CREATE OR REPLACE FUNCTION public.touch_home_care_products()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS home_care_products_touch ON public.home_care_products;
CREATE TRIGGER home_care_products_touch
  BEFORE UPDATE ON public.home_care_products
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_home_care_products();
