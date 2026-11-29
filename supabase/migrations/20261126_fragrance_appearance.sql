-- Fondo y estilo personalizado de la ficha del perfume.
-- Guarda la imagen de fondo, la opacidad del velo y el desenfoque elegidos
-- desde el panel de administrador.

ALTER TABLE public.fragrances
  ADD COLUMN IF NOT EXISTS appearance JSONB DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.fragrances.appearance IS
  'Fondo de la ficha: { backgroundImage, overlayOpacity, backgroundBlur }';

-- Lectura pública del nuevo campo (la escritura sigue pasando por la
-- Edge Function catalog-admin con service role).
GRANT SELECT (appearance) ON public.fragrances TO anon, authenticated;
