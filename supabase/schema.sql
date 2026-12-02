-- ==============================================================================
-- FRAGANZA - ESQUEMA DE BASE DE DATOS EN SUPABASE / POSTGRESQL
-- Diseñado y optimizado para la perfumería de lujo Fraganza
-- 
-- Incluye:
-- 1. Extensiones 'uuid-ossp' y 'pg_trgm' (búsqueda por trigramas ultrarrápida)
-- 2. ENUMs de alto rendimiento (género, intensidad, categorías, posición pirámide)
-- 3. Tabla 'notes' para el buscador inteligente (Fragrantica-style)
-- 4. Tabla 'fragrances' con atributos olfativos y arrays GIN indexados
-- 5. Tabla relacional 'fragrance_notes' (junction table N:M con posición piramidal)
-- 6. Índices B-Tree y GIN para sub-milisegundo en filtrado y autocompletado
-- 7. Vistas optimizadas y procedimiento almacenado RPC para búsqueda por inclusión/exclusión
-- 8. Políticas de seguridad RLS (Row Level Security) para acceso público de lectura
-- ==============================================================================

-- 1. EXTENSIONES
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- 2. TIPOS ENUM PERSONALIZADOS
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'gender_type') THEN
        CREATE TYPE public.gender_type AS ENUM ('Dama', 'Caballero', 'Unisex');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'intensity_level') THEN
        CREATE TYPE public.intensity_level AS ENUM ('Suave', 'Moderada', 'Intensa', 'Envolvente');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'pyramid_position') THEN
        CREATE TYPE public.pyramid_position AS ENUM ('salida', 'corazon', 'fondo');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'main_category_type') THEN
        CREATE TYPE public.main_category_type AS ENUM (
            'Floral', 
            'Dulce / Acaramelado', 
            'Cítrico / Acuático', 
            'Amaderado / Oriental'
        );
    END IF;
END $$;

-- 3. TABLA: NOTES (Catálogo canónico de notas olfativas)
CREATE TABLE IF NOT EXISTS public.notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(120) NOT NULL UNIQUE,
    category VARCHAR(60) NOT NULL DEFAULT 'Aromática',
    description TEXT,
    photo_url TEXT,
    display_name VARCHAR(150),
    botanical_name VARCHAR(150),
    is_customized BOOLEAN NOT NULL DEFAULT false,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Índices para NOTES
CREATE INDEX IF NOT EXISTS idx_notes_name_trgm ON public.notes USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_notes_category ON public.notes (category);
CREATE UNIQUE INDEX IF NOT EXISTS idx_notes_name_lower ON public.notes (LOWER(name));
CREATE INDEX IF NOT EXISTS idx_notes_customized ON public.notes (is_customized) WHERE is_customized = true;

-- 3b. TABLA: FAMILY_PHOTOS (Fotos editables de las familias olfativas)
CREATE TABLE IF NOT EXISTS public.family_photos (
    family_id TEXT PRIMARY KEY,
    photo_url TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 4. TABLA: FRAGRANCES (Catálogo principal de fragancias)
CREATE TABLE IF NOT EXISTS public.fragrances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(20) NOT NULL UNIQUE,                       -- Ej: 'D-023', 'C-001', 'U-015'
    name VARCHAR(150) NOT NULL,                              -- Ej: 'La Vie Est Belle'
    brand VARCHAR(120) NOT NULL,                             -- Ej: 'Lancôme'
    gender public.gender_type NOT NULL,                      -- 'Dama', 'Caballero', 'Unisex'
    family VARCHAR(100) NOT NULL,                            -- Ej: 'Floral Frutal', 'Oriental Amaderado'
    subfamily VARCHAR(100),                                  -- Sub-familia olfativa
    main_category public.main_category_type NOT NULL,        -- Familia principal del test
    intensity public.intensity_level NOT NULL,               -- 'Suave', 'Moderada', 'Intensa', 'Envolvente'
    sweetness VARCHAR(50) DEFAULT 'Moderado',                -- Ej: 'Muy dulce', 'Sutil', 'Seco'
    skin_compat VARCHAR(80) DEFAULT 'Versátil',              -- Recomendación según tipo de piel
    "skinCompat" VARCHAR(80) GENERATED ALWAYS AS (skin_compat) STORED, -- Soporte directo para cliente en camelCase
    age_range VARCHAR(50) DEFAULT '20-45 años',              -- Rango de edad recomendado
    occasion VARCHAR(150),                                   -- Ocasión ideal de uso
    personality VARCHAR(150),                                -- Rasgo distintivo de personalidad
    description TEXT,                                        -- Descripción corta y elegante
    image_url TEXT,                                          -- URL o ruta de la fotografía del frasco
    sensation TEXT,                                          -- Sensación que transmite (editada desde el panel)
    environment VARCHAR(50),                                 -- 'Día', 'Noche' o 'Indistinto'
    main_accords JSONB DEFAULT '[]'::jsonb,                  -- Acordes visibles (editados desde el panel)
    appearance JSONB DEFAULT '{}'::jsonb,                    -- Fondo y estilo de la ficha (imagen, velo, desenfoque)
    is_customized BOOLEAN NOT NULL DEFAULT false,            -- Marca las filas editadas desde el panel
    
    -- Arrays desnormalizados indexados con GIN para búsquedas combinadas instantáneas
    top_notes TEXT[] DEFAULT '{}'::text[] NOT NULL,          -- Notas de salida (primeros 15 min)
    heart_notes TEXT[] DEFAULT '{}'::text[] NOT NULL,        -- Notas de corazón (el alma)
    base_notes TEXT[] DEFAULT '{}'::text[] NOT NULL,         -- Notas de fondo (la huella final)
    all_notes TEXT[] DEFAULT '{}'::text[] NOT NULL,          -- Todas las notas unificadas
    
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Índices B-Tree optimizados para filtros de alta frecuencia
CREATE INDEX IF NOT EXISTS idx_fragrances_code ON public.fragrances (code);
CREATE INDEX IF NOT EXISTS idx_fragrances_gender ON public.fragrances (gender);
CREATE INDEX IF NOT EXISTS idx_fragrances_intensity ON public.fragrances (intensity);
CREATE INDEX IF NOT EXISTS idx_fragrances_main_category ON public.fragrances (main_category);

-- Índices GIN de trigramas para autocompletado en tiempo real (al teclear nombre o marca)
CREATE INDEX IF NOT EXISTS idx_fragrances_name_trgm ON public.fragrances USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_fragrances_brand_trgm ON public.fragrances USING gin (brand gin_trgm_ops);

-- Índices GIN de arrays para operadores de contención (@> y &&) en microsegundos
CREATE INDEX IF NOT EXISTS idx_fragrances_top_notes_gin ON public.fragrances USING gin (top_notes);
CREATE INDEX IF NOT EXISTS idx_fragrances_heart_notes_gin ON public.fragrances USING gin (heart_notes);
CREATE INDEX IF NOT EXISTS idx_fragrances_base_notes_gin ON public.fragrances USING gin (base_notes);
CREATE INDEX IF NOT EXISTS idx_fragrances_all_notes_gin ON public.fragrances USING gin (all_notes);

-- 5. TABLA RELACIONAL: FRAGRANCE_NOTES (Junction Table N:M)
CREATE TABLE IF NOT EXISTS public.fragrance_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fragrance_id UUID NOT NULL REFERENCES public.fragrances(id) ON DELETE CASCADE,
    note_id UUID NOT NULL REFERENCES public.notes(id) ON DELETE CASCADE,
    position public.pyramid_position NOT NULL,               -- 'salida', 'corazon', 'fondo'
    prominence SMALLINT DEFAULT 1 CHECK (prominence BETWEEN 1 AND 5),
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT uq_fragrance_note_position UNIQUE (fragrance_id, note_id, position)
);

-- Índices compuestos para cruces N:M ultrarrápidos
CREATE INDEX IF NOT EXISTS idx_fn_search ON public.fragrance_notes (note_id, position, fragrance_id);
CREATE INDEX IF NOT EXISTS idx_fn_fragrance ON public.fragrance_notes (fragrance_id, position);

-- 6. TABLA DE CONFIGURACIÓN DEL TEST INTELIGENTE
-- Guarda las preguntas, opciones y acordes que se editan desde el panel admin.
-- La fila `id='default'` es la que lee el test público.
CREATE TABLE IF NOT EXISTS public.quiz_config (
    id TEXT PRIMARY KEY,
    config JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 7. VISTA COMPLETA DE DETALLE DE FRAGANCIAS
CREATE OR REPLACE VIEW public.v_fragrance_details AS
SELECT 
    f.id,
    f.code,
    f.name,
    f.brand,
    f.gender,
    f.family,
    f.subfamily,
    f.main_category,
    f.intensity,
    f.sweetness,
    f.skin_compat,
    f.age_range,
    f.occasion,
    f.personality,
    f.description,
    f.image_url,
    f.top_notes,
    f.heart_notes,
    f.base_notes,
    f.all_notes,
    (
        SELECT COALESCE(json_agg(
            json_build_object(
                'note_id', n.id,
                'name', n.name,
                'slug', n.slug,
                'category', n.category,
                'position', fn.position
            ) ORDER BY fn.position, n.name
        ), '[]'::json)
        FROM public.fragrance_notes fn
        JOIN public.notes n ON n.id = fn.note_id
        WHERE fn.fragrance_id = f.id
    ) AS detailed_notes
FROM public.fragrances f;

-- 7. FUNCIÓN RPC: BUSCADOR AVANZADO POR NOTAS CON INCLUSIÓN / EXCLUSIÓN (Estilo Fragrantica)
CREATE OR REPLACE FUNCTION public.search_fragrances_by_notes(
    p_included_note_names TEXT[] DEFAULT '{}'::text[],
    p_excluded_note_names TEXT[] DEFAULT '{}'::text[],
    p_position TEXT DEFAULT NULL,                -- 'salida', 'corazon', 'fondo' o NULL (cualquiera)
    p_gender public.gender_type DEFAULT NULL,    -- 'Dama', 'Caballero', 'Unisex' o NULL
    p_limit INTEGER DEFAULT 30
)
RETURNS TABLE (
    id UUID,
    code VARCHAR(20),
    name VARCHAR(150),
    brand VARCHAR(120),
    gender public.gender_type,
    family VARCHAR(100),
    main_category public.main_category_type,
    intensity public.intensity_level,
    image_url TEXT,
    matching_notes TEXT[],
    match_count INTEGER
) 
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    WITH candidate_matches AS (
        SELECT 
            f.id,
            f.code,
            f.name,
            f.brand,
            f.gender,
            f.family,
            f.main_category,
            f.intensity,
            f.image_url,
            ARRAY(
                SELECT elem FROM unnest(
                    CASE 
                        WHEN p_position = 'salida' THEN f.top_notes
                        WHEN p_position = 'corazon' THEN f.heart_notes
                        WHEN p_position = 'fondo' THEN f.base_notes
                        ELSE f.all_notes
                    END
                ) elem
                WHERE elem = ANY(p_included_note_names)
            ) AS matched_notes_array
        FROM public.fragrances f
        WHERE 
            -- Filtro de género opcional
            (p_gender IS NULL OR f.gender = p_gender)
            -- Exclusión estricta: ninguna fragancia que contenga alguna nota excluida
            AND (
                cardinality(p_excluded_note_names) = 0 
                OR NOT (f.all_notes && p_excluded_note_names)
            )
            -- Inclusión: debe contener al menos 1 nota de las requeridas si se pasaron notas
            AND (
                cardinality(p_included_note_names) = 0
                OR (
                    CASE 
                        WHEN p_position = 'salida' THEN f.top_notes && p_included_note_names
                        WHEN p_position = 'corazon' THEN f.heart_notes && p_included_note_names
                        WHEN p_position = 'fondo' THEN f.base_notes && p_included_note_names
                        ELSE f.all_notes && p_included_note_names
                    END
                )
            )
    )
    SELECT 
        cm.id,
        cm.code,
        cm.name,
        cm.brand,
        cm.gender,
        cm.family,
        cm.main_category,
        cm.intensity,
        cm.image_url,
        cm.matched_notes_array AS matching_notes,
        cardinality(cm.matched_notes_array) AS match_count
    FROM candidate_matches cm
    ORDER BY match_count DESC, cm.name ASC
    LIMIT p_limit;
END;
$$;

-- 8. POLÍTICAS DE SEGURIDAD (ROW LEVEL SECURITY - RLS)
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fragrances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fragrance_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_photos ENABLE ROW LEVEL SECURITY;

-- Acceso público de sólo lectura (cualquier visitante puede consultar perfumes y notas)
CREATE POLICY "Public read notes" ON public.notes FOR SELECT USING (true);
CREATE POLICY "Public read fragrances" ON public.fragrances FOR SELECT USING (true);
CREATE POLICY "Public read fragrance_notes" ON public.fragrance_notes FOR SELECT USING (true);
CREATE POLICY "Public read quiz_config" ON public.quiz_config FOR SELECT USING (true);
CREATE POLICY "Public read family_photos" ON public.family_photos FOR SELECT USING (true);

-- Trigger para actualizar columna updated_at automáticamente
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_fragrances_updated_at ON public.fragrances;
CREATE TRIGGER trg_fragrances_updated_at
BEFORE UPDATE ON public.fragrances
FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

-- ==============================================================================
-- Cat�logo de hogar y l�neas especiales
-- (difusores, esencias, ambientadores, textiles, mascotas y barber�a)
-- ==============================================================================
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
CREATE POLICY "Public read home_care_products" ON public.home_care_products FOR SELECT USING (true);

CREATE OR REPLACE FUNCTION public.touch_home_care_products()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS home_care_products_touch ON public.home_care_products;
CREATE TRIGGER home_care_products_touch
BEFORE UPDATE ON public.home_care_products
FOR EACH ROW EXECUTE PROCEDURE public.touch_home_care_products();
