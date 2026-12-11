import {
  AppSettingsMap,
  fetchAppSettingsFromSupabase,
  saveAppSettingsInSupabase
} from './supabase';

/**
 * Ajustes globales compartidos.
 *
 * Se guardan en Supabase (tabla `app_settings`, fila `default`) para que lo que
 * configura el administrador lo vean todos los visitantes. En el navegador se
 * mantiene una copia en localStorage para arrancar sin parpadeos.
 *
 * Estructura:
 *   {
 *     currency: { usdToCop, bcvRate, bcvUpdatedAt },
 *     atelier:  { shapeImages: { [id]: dataUrl }, capImages: {...}, colorImages: {...} }
 *   }
 */

const CACHE_KEY = 'fraganza_app_settings_v1';

export interface AtelierAssets {
  shapeImages?: Record<string, string>;
  colorImages?: Record<string, string>;
  capImages?: Record<string, string>;
}

export type CatalogArea = 'inspiracion' | 'original' | 'ambos';

export interface CatalogEntryMeta {
  /** Área a la que pertenece la fragancia. */
  area?: CatalogArea;
  /** false = agotada / oculta para clientes. */
  available?: boolean;
}

/** Claves de visibilidad de líneas de negocio y pestañas internas. */
export type VisibilityKey =
  | 'perfumes'
  | 'diffusers'
  | 'essences'
  | 'ambients'
  | 'special'
  | 'quiz'
  | 'search'
  | 'families'
  | 'catalog'
  | 'atelier'
  | 'originals'
  | 'brands';

export const DEFAULT_VISIBILITY: Record<VisibilityKey, boolean> = {
  perfumes: true,
  diffusers: true,
  essences: true,
  ambients: true,
  special: true,
  quiz: true,
  search: true,
  families: true,
  catalog: true,
  atelier: true,
  originals: true,
  brands: true
};

export interface AppSettings extends AppSettingsMap {
  currency?: Record<string, unknown>;
  atelier?: AtelierAssets;
  /** Familias olfativas personalizadas creadas desde el panel admin. */
  noteFamilies?: string[];
  /** Acordes nuevos agregados desde el editor, guardados para reutilizarlos. */
  customAccords?: string[];
  /** Logos de las casas/marcas, indexados por nombre de marca. */
  brandLogos?: Record<string, string>;
  /** Área y disponibilidad de cada fragancia, indexadas por código. */
  catalogMeta?: Record<string, CatalogEntryMeta>;
  /** Visibilidad de líneas y pestañas para los clientes. */
  visibility?: Record<string, boolean>;
}

/** Ajustes de una fragancia con valores por defecto. */
export function getCatalogEntryMeta(code: string): Required<CatalogEntryMeta> {
  const meta = getCachedAppSettings().catalogMeta?.[code];
  return {
    area:
      meta?.area === 'original'
        ? 'original'
        : meta?.area === 'ambos'
        ? 'ambos'
        : 'inspiracion',
    available: meta?.available !== false
  };
}

/** Visibilidad efectiva (los rubros no configurados se consideran visibles). */
export function getSectionVisibility(): Record<string, boolean> {
  return {
    ...DEFAULT_VISIBILITY,
    ...(getCachedAppSettings().visibility || {})
  };
}

export function isSectionVisible(key: VisibilityKey): boolean {
  return getSectionVisibility()[key] !== false;
}

/** Guarda la visibilidad de uno o varios rubros/pestañas. */
export async function saveSectionVisibility(
  patch: Partial<Record<VisibilityKey, boolean>>
): Promise<boolean> {
  const current = getSectionVisibility();
  return saveAppSettings({ visibility: { ...current, ...patch } });
}

/** Guarda el área o la disponibilidad de una fragancia. */
export async function saveCatalogEntryMeta(
  code: string,
  patch: CatalogEntryMeta
): Promise<boolean> {
  const cached = getCachedAppSettings();
  const current = cached.catalogMeta || {};
  return saveAppSettings({
    catalogMeta: {
      ...current,
      [code]: { ...(current[code] || {}), ...patch }
    }
  });
}

let cachedSettings: AppSettings | null = null;

export function getCachedAppSettings(): AppSettings {
  if (cachedSettings) return cachedSettings;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) {
      cachedSettings = {};
      return cachedSettings;
    }
    const parsed = JSON.parse(raw);
    cachedSettings = parsed && typeof parsed === 'object' ? (parsed as AppSettings) : {};
    return cachedSettings;
  } catch {
    cachedSettings = {};
    return cachedSettings;
  }
}

function writeCache(settings: AppSettings): void {
  cachedSettings = settings;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent('fraganza_app_settings_updated', { detail: settings }));
  } catch {}
}

/** Acordes personalizados guardados desde el editor (sin duplicados). */
export function getCustomAccordNames(): string[] {
  const list = getCachedAppSettings().customAccords;
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const clean = item.trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
  }
  return result;
}

/** Guarda la lista completa de acordes personalizados. */
export async function saveCustomAccordNames(names: string[]): Promise<boolean> {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of names) {
    if (typeof item !== 'string') continue;
    const value = item.trim();
    const key = value.toLowerCase();
    if (!value || seen.has(key)) continue;
    seen.add(key);
    clean.push(value);
  }
  return saveAppSettings({ customAccords: clean });
}

/** Devuelve el logo guardado de una casa/marca, si existe. */
export function getBrandLogo(brand: string): string | undefined {
  const logos = getCachedAppSettings().brandLogos || {};
  if (!brand) return undefined;
  const direct = logos[brand];
  if (direct) return direct;
  const target = brand.trim().toLowerCase();
  const match = Object.keys(logos).find((key) => key.trim().toLowerCase() === target);
  return match ? logos[match] : undefined;
}

/** Guarda o elimina el logo de una casa/marca. */
export async function saveBrandLogo(brand: string, dataUrl: string): Promise<boolean> {
  const clean = brand.trim();
  if (!clean) return false;
  const current = { ...(getCachedAppSettings().brandLogos || {}) };
  if (dataUrl) {
    current[clean] = dataUrl;
  } else {
    delete current[clean];
  }
  return saveAppSettings({ brandLogos: current });
}

/**
 * Descarga la configuración remota y la mezcla con la copia local. Devuelve la
 * copia local si la nube no responde.
 */
export async function loadAppSettings(): Promise<AppSettings> {
  const remote = await fetchAppSettingsFromSupabase();
  if (!remote) return getCachedAppSettings();

  const merged: AppSettings = {
    ...getCachedAppSettings(),
    ...(remote as AppSettings)
  };
  writeCache(merged);
  return merged;
}

/**
 * Guarda una parte de la configuración. Primero actualiza la copia local (para
 * que la UI responda al instante) y luego intenta persistir en Supabase. Si el
 * usuario no es administrador, la nube rechaza la escritura sin afectar la
 * vista local.
 */
export async function saveAppSettings(patch: Partial<AppSettings>): Promise<boolean> {
  const merged: AppSettings = { ...getCachedAppSettings(), ...patch };
  writeCache(merged);
  return saveAppSettingsInSupabase(merged as AppSettingsMap);
}

/** Guarda el bloque del armador (imágenes de frascos). */
export async function saveAtelierAssets(assets: AtelierAssets): Promise<boolean> {
  return saveAppSettings({ atelier: assets });
}
