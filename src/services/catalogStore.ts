import {
  CatalogFragrance,
  CATALOG,
  OlfactoryPyramid,
  MainCategory,
  GenderType,
  SkinCompatibility,
  FragranceAppearance,
  DEFAULT_MAIN_CATEGORIES,
  sanitizeNotesArray
} from '../data/fraganzaCatalog';
import { idbGet, idbSet, idbDelete } from './dbStorage';
import { compressImage } from '../utils/imageCompressor';
import {
  updateFragranceInSupabase,
  resetFragranceInSupabase,
  fetchCustomizedFragranceRows,
  RemoteCustomizedRow,
  updateNoteCategoryInSupabase,
  upsertNoteInSupabase,
  resetNoteInSupabase,
  deleteNoteInSupabase,
  mergeNoteInSupabase,
  ensureNotesInSupabase,
  fetchCustomizedNoteRows,
  saveFamilyPhotoInSupabase,
  fetchFamilyPhotosFromSupabase
} from './supabase';
import { hasAdminSession } from './adminAuth';
import { getCatalogEntryMeta } from './appSettingsStore';
import {
  buildCanonicalNoteMap,
  canonicalNoteName,
  canonicalizeNoteList,
  cleanNoteSpelling,
  normalizeNoteKey
} from '../utils/noteNormalization';

export interface AccordItem {
  name: string;
  percentage: number;
  color?: string;
  textColor?: string;
}

export interface FragranceOverride {
  name?: string;
  code?: string;
  brand?: string;
  family?: string;
  subfamily?: string;
  mainCategory?: MainCategory;
  gender?: GenderType;
  image?: string;
  pyramid?: OlfactoryPyramid;
  allNotes?: string[];
  description?: string;
  sensation?: string;
  sweetness?: 'Fresco' | 'Moderado' | 'Muy Dulce' | 'Seco';
  intensity?: 'Suave' | 'Moderada' | 'Intensa' | 'Envolvente';
  environment?: 'Día' | 'Noche' | 'Indistinto';
  occasion?: string;
  personality?: string;
  ageRange?: string;
  skinCompat?: SkinCompatibility;
  mainAccords?: AccordItem[];
  appearance?: FragranceAppearance;
  themeMode?: 'black' | 'white';
  updatedAt?: string;
}

/**
 * ¿La familia pertenece a las cuatro familias históricas del enum de Supabase?
 * Las familias nuevas se guardan en `appearance.customMainCategory`.
 */
export function isDefaultMainCategory(value: string | undefined | null): boolean {
  return !!value && DEFAULT_MAIN_CATEGORIES.includes(value);
}

/** Valor físico seguro para la columna enum `main_category`. */
export function fallbackMainCategoryForEnum(value: string | undefined | null): string {
  return isDefaultMainCategory(value) ? (value as string) : DEFAULT_MAIN_CATEGORIES[0];
}

export interface CustomNoteDetail {
  originalName: string;
  displayName: string;
  botanicalName?: string;
  category: string;
  description: string;
  photoUrl: string;
  updatedAt?: string;
}

const STORAGE_KEY = 'fraganza_admin_overrides';
const NOTE_PHOTOS_KEY = 'fraganza_custom_note_photos';
const CUSTOM_NOTES_KEY = 'fraganza_custom_notes_full';
const FAMILY_PHOTOS_KEY = 'fraganza_family_photos';
const EXTRA_FRAGRANCES_KEY = 'fraganza_remote_fragrances';

// In-memory active caches for instant synchronous lookups
let inMemoryOverrides: Record<string, FragranceOverride> = {};
let inMemoryNotePhotos: Record<string, string> = {};
let inMemoryCustomNotes: Record<string, CustomNoteDetail> = {};
let inMemoryFamilyPhotos: Record<string, string> = {};
let inMemoryExtraFragrances: Record<string, CatalogFragrance> = {};

// Safe helper to read localStorage with quota error protection
function readLocalStorage<T>(key: string, fallback: T): T {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    console.warn(`Error reading ${key} from localStorage:`, e);
    return fallback;
  }
}

// Safe helper to write localStorage; if QuotaExceededError happens, do NOT throw or crash
function writeLocalStorageSafe(key: string, value: any): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err: any) {
    console.warn(`localStorage quota warning for key ${key}:`, err?.message || err);
    try {
      if (typeof value === 'object' && value !== null) {
        const lightweightCopy: Record<string, any> = {};
        for (const [k, v] of Object.entries(value)) {
          if (typeof v === 'string' && v.startsWith('data:') && v.length > 20480) {
            continue;
          }
          if (typeof v === 'object' && v !== null && (v as any).image?.startsWith('data:') && (v as any).image?.length > 20480) {
            lightweightCopy[k] = { ...(v as any), image: undefined };
            continue;
          }
          if (typeof v === 'object' && v !== null && (v as any).photoUrl?.startsWith('data:') && (v as any).photoUrl?.length > 20480) {
            lightweightCopy[k] = { ...(v as any), photoUrl: '' };
            continue;
          }
          lightweightCopy[k] = v;
        }
        localStorage.setItem(key, JSON.stringify(lightweightCopy));
      }
    } catch {
      try {
        localStorage.removeItem(key);
      } catch {}
    }
  }
}

// Initialize memory caches from localStorage immediately
inMemoryOverrides = readLocalStorage<Record<string, FragranceOverride>>(STORAGE_KEY, {});
inMemoryNotePhotos = readLocalStorage<Record<string, string>>(NOTE_PHOTOS_KEY, {});
inMemoryCustomNotes = readLocalStorage<Record<string, CustomNoteDetail>>(CUSTOM_NOTES_KEY, {});
inMemoryFamilyPhotos = readLocalStorage<Record<string, string>>(FAMILY_PHOTOS_KEY, {});
inMemoryExtraFragrances = readLocalStorage<Record<string, CatalogFragrance>>(EXTRA_FRAGRANCES_KEY, {});

// Asynchronously hydrate from IndexedDB for unbounded persistence
let isHydratedFromIdb = false;
async function hydrateFromIndexedDB() {
  if (typeof window === 'undefined') return;
  try {
    const [idbOverrides, idbPhotos, idbNotes, idbFamilyPhotos] = await Promise.all([
      idbGet<Record<string, FragranceOverride>>(STORAGE_KEY),
      idbGet<Record<string, string>>(NOTE_PHOTOS_KEY),
      idbGet<Record<string, CustomNoteDetail>>(CUSTOM_NOTES_KEY),
      idbGet<Record<string, string>>(FAMILY_PHOTOS_KEY),
    ]);

    let hasNewData = false;

    if (idbOverrides && Object.keys(idbOverrides).length > 0) {
      inMemoryOverrides = { ...inMemoryOverrides, ...idbOverrides };
      hasNewData = true;
    }

    if (idbPhotos && Object.keys(idbPhotos).length > 0) {
      inMemoryNotePhotos = { ...inMemoryNotePhotos, ...idbPhotos };
      hasNewData = true;
    }

    if (idbFamilyPhotos && Object.keys(idbFamilyPhotos).length > 0) {
      inMemoryFamilyPhotos = { ...inMemoryFamilyPhotos, ...idbFamilyPhotos };
      hasNewData = true;
    }

    if (idbNotes && Object.keys(idbNotes).length > 0) {
      inMemoryCustomNotes = { ...inMemoryCustomNotes, ...idbNotes };
      // Also sync back to inMemoryNotePhotos for backward compat
      Object.entries(inMemoryCustomNotes).forEach(([k, detail]) => {
        if (detail.photoUrl && !inMemoryNotePhotos[k]) {
          inMemoryNotePhotos[k] = detail.photoUrl;
        }
      });
      hasNewData = true;
    }

    isHydratedFromIdb = true;

    if (hasNewData) {
      window.dispatchEvent(new CustomEvent('fraganza_catalog_updated', { detail: { source: 'indexeddb_hydrated' } }));
      window.dispatchEvent(new CustomEvent('fraganza_notes_updated', { detail: { source: 'indexeddb_hydrated' } }));
      window.dispatchEvent(new CustomEvent('fraganza_family_photos_updated', { detail: { source: 'indexeddb_hydrated' } }));
    }
  } catch (e) {
    console.warn('Could not hydrate from IndexedDB:', e);
  }
}

// Start hydration immediately
if (typeof window !== 'undefined') {
  hydrateFromIndexedDB();
}

// Load overrides from memory cache safely
export function getStoredOverrides(): Record<string, FragranceOverride> {
  return inMemoryOverrides;
}

/**
 * Convierte una fila personalizada de Supabase en un override local.
 * Solo se incluyen los campos que existen en la base de datos.
 */
function remoteRowToOverride(row: RemoteCustomizedRow): FragranceOverride {
  const pyramid = {
    top: sanitizeNotesArray(row.top_notes || []),
    heart: sanitizeNotesArray(row.heart_notes || []),
    base: sanitizeNotesArray(row.base_notes || [])
  };

  const allNotes =
    row.all_notes && row.all_notes.length > 0
      ? sanitizeNotesArray(row.all_notes)
      : [...pyramid.top, ...pyramid.heart, ...pyramid.base];

  // Un arreglo vacío es una decisión válida del administrador ("sin acordes"),
  // así que solo se descarta cuando el campo no existe (null/undefined).
  const mainAccords = Array.isArray(row.main_accords)
    ? (row.main_accords as AccordItem[])
    : undefined;
  const appearance =
    row.appearance && typeof row.appearance === 'object'
      ? (row.appearance as FragranceAppearance)
      : undefined;

  return {
    name: row.name,
    code: row.code,
    brand: row.brand,
    family: row.family,
    subfamily: row.subfamily,
    mainCategory:
      (appearance?.customMainCategory as MainCategory | undefined) ||
      (row.main_category as MainCategory | undefined),
    gender: row.gender as GenderType | undefined,
    image: row.image_url || undefined,
    pyramid,
    allNotes,
    description: row.description,
    sensation: row.sensation,
    sweetness: row.sweetness as FragranceOverride['sweetness'],
    intensity: row.intensity as FragranceOverride['intensity'],
    environment: row.environment as FragranceOverride['environment'],
    occasion: row.occasion,
    personality: row.personality,
    ageRange: row.age_range,
    skinCompat: row.skin_compat as SkinCompatibility | undefined,
    mainAccords,
    appearance,
    updatedAt: new Date().toISOString()
  };
}

/**
 * Convierte una fila nueva de Supabase (perfume creado desde el panel) en una
 * ficha completa del catálogo. Las filas de perfumes base no pasan por aquí.
 */
function remoteRowToExtraFragrance(row: RemoteCustomizedRow): CatalogFragrance {
  const override = remoteRowToOverride(row);
  const pyramid = override.pyramid || { top: [], heart: [], base: [] };
  const allNotes =
    override.allNotes && override.allNotes.length > 0
      ? override.allNotes
      : [...pyramid.top, ...pyramid.heart, ...pyramid.base];

  return {
    id: `remote-${row.code.toLowerCase()}`,
    idNum: 9000,
    code: row.code,
    name: override.name || row.code,
    brand: override.brand || 'Fraganza',
    gender: (override.gender as GenderType) || 'Unisex',
    family: override.family || 'Original',
    subfamily: override.subfamily || override.family || 'Original',
    mainCategory: (override.mainCategory as MainCategory) || 'Amaderado / Oriental',
    popularity: 'Alta',
    aromasClave: pyramid.top.slice(0, 3),
    pyramid,
    allNotes,
    sweetness: (override.sweetness as CatalogFragrance['sweetness']) || 'Moderado',
    sensation: override.sensation || '',
    intensity: (override.intensity as CatalogFragrance['intensity']) || 'Moderada',
    skinCompat: (override.skinCompat as SkinCompatibility) || 'Versátil',
    ageRange: override.ageRange || '20-45 años',
    personality: override.personality || '',
    environment: (override.environment as CatalogFragrance['environment']) || 'Indistinto',
    occasion: override.occasion || '',
    tags: [
      override.family || 'Original',
      (override.gender as string) || 'Unisex',
      (override.intensity as string) || 'Moderada'
    ],
    description: override.description || '',
    image: override.image || '',
    mainAccords: override.mainAccords,
    appearance: override.appearance
  };
}

/**
 * Trae desde Supabase las filas que el administrador personalizó y las aplica
 * como overrides. De este modo las ediciones se ven en todos los dispositivos,
 * no solo en el navegador donde se hicieron.
 *
 * Las filas remotas tienen prioridad sobre las locales (son la fuente
 * compartida); los overrides puramente locales que aún no estén en Supabase se
 * conservan.
 */
export async function syncRemoteCatalogOverrides(): Promise<number> {
  try {
    const rows = await fetchCustomizedFragranceRows();
    if (rows.length === 0) return 0;

    const baseCodes = new Set(CATALOG.map((f) => f.code.toUpperCase().trim()));
    const baseIds = new Set(CATALOG.map((f) => f.id.toUpperCase().trim()));
    const remoteCodes = new Set(rows.map((row) => row.code.toUpperCase().trim()));

    // Elimina fichas nuevas que ya no existen en Supabase.
    for (const extraCode of Object.keys(inMemoryExtraFragrances)) {
      if (!remoteCodes.has(extraCode) && !baseCodes.has(extraCode)) {
        delete inMemoryExtraFragrances[extraCode];
      }
    }

    let applied = 0;
    for (const row of rows) {
      if (!row || !row.code) continue;
      const key = row.code.toUpperCase().trim();
      const existing = inMemoryOverrides[key] || {};
      inMemoryOverrides[key] = {
        ...existing,
        ...remoteRowToOverride(row)
      };

      // Un código que no existe en el catálogo base es un perfume nuevo creado
      // desde el panel: se incorpora como ficha adicional.
      if (!baseCodes.has(key) && !baseIds.has(key)) {
        const extra = remoteRowToExtraFragrance(row);
        extra.idNum = 9000 + Object.keys(inMemoryExtraFragrances).length + 1;
        inMemoryExtraFragrances[key] = extra;
      }

      applied++;
    }

    if (applied > 0) {
      // Guarda en local para que la próxima carga sea instantánea.
      await idbSet(STORAGE_KEY, inMemoryOverrides);
      writeLocalStorageSafe(STORAGE_KEY, inMemoryOverrides);
      writeLocalStorageSafe(EXTRA_FRAGRANCES_KEY, inMemoryExtraFragrances);
      window.dispatchEvent(
        new CustomEvent('fraganza_catalog_updated', { detail: { source: 'supabase_remote_sync' } })
      );
    }

    return applied;
  } catch (e) {
    console.warn('Error syncing remote catalog overrides:', e);
    return 0;
  }
}

export interface CatalogQueryOptions {
  /** Limita el resultado a inspiraciones u originales. */
  area?: 'inspiracion' | 'original';
  /** Incluye perfumes agotados/ocultos. Por defecto solo para el admin. */
  includeInactive?: boolean;
}

/** Listas de notas que representan el uso real de cada nota en el catálogo. */
function catalogNoteSources(catalog: CatalogFragrance[]): string[][] {
  return catalog.map((fragrance) => [
    ...(fragrance.pyramid?.top || []),
    ...(fragrance.pyramid?.heart || []),
    ...(fragrance.pyramid?.base || []),
    ...(fragrance.aromasClave || [])
  ]);
}

/**
 * Mapa de grafías canónicas para el catálogo actual. Si una nota aparece como
 * "ambar" y "Ámbar", se queda la grafía más usada y la otra se fusiona.
 */
function buildCatalogCanonicalNoteMap(
  catalog: CatalogFragrance[],
  extraSources: string[][] = []
): Map<string, string> {
  const customNoteNames = Object.values(inMemoryCustomNotes)
    .map((detail) => cleanNoteSpelling(detail.originalName))
    .filter(Boolean);
  return buildCanonicalNoteMap(
    [...catalogNoteSources(catalog), ...extraSources],
    customNoteNames
  );
}

function canonicalizeFragranceNotes(
  fragrance: CatalogFragrance,
  canonicalMap: Map<string, string>
): CatalogFragrance {
  const rawTop = fragrance.pyramid?.top || [];
  const rawHeart = fragrance.pyramid?.heart || [];
  const rawBase = fragrance.pyramid?.base || [];
  const top = canonicalizeNoteList(rawTop, canonicalMap);
  const heart = canonicalizeNoteList(rawHeart, canonicalMap);
  const base = canonicalizeNoteList(rawBase, canonicalMap);
  const allSource =
    Array.isArray(fragrance.allNotes) && fragrance.allNotes.length > 0
      ? fragrance.allNotes
      : [...rawTop, ...rawHeart, ...rawBase];
  const allNotes = canonicalizeNoteList(allSource, canonicalMap);

  return {
    ...fragrance,
    pyramid: {
      ...fragrance.pyramid,
      top,
      heart,
      base
    },
    allNotes,
    aromasClave: canonicalizeNoteList(fragrance.aromasClave || [], canonicalMap)
  };
}

/** Get the customized catalog with admin overrides applied. */
export function getCustomizedCatalog(options: CatalogQueryOptions = {}): CatalogFragrance[] {
  const overrides = inMemoryOverrides;
  const includeInactive = options.includeInactive ?? hasAdminSession();

  const baseCatalog = CATALOG.map((fragrance) => {
    const override = overrides[fragrance.code] || overrides[fragrance.id];
    const meta = getCatalogEntryMeta(fragrance.code);
    if (!override) {
      return { ...fragrance, area: meta.area, isActive: meta.available };
    }

    const updatedPyramid = override.pyramid ? {
      top: sanitizeNotesArray(override.pyramid.top || []),
      heart: sanitizeNotesArray(override.pyramid.heart || []),
      base: sanitizeNotesArray(override.pyramid.base || [])
    } : fragrance.pyramid;

    const computedAllNotes = override.allNotes
      ? sanitizeNotesArray(override.allNotes)
      : [
          ...(updatedPyramid.top || []),
          ...(updatedPyramid.heart || []),
          ...(updatedPyramid.base || [])
        ];

    const mergedAppearance = override.appearance || fragrance.appearance;
    const customMainCategory = mergedAppearance?.customMainCategory;

    return {
      ...fragrance,
      name: override.name || fragrance.name,
      code: override.code || fragrance.code,
      brand: override.brand || fragrance.brand,
      family: override.family || fragrance.family,
      subfamily: override.subfamily || fragrance.subfamily,
      mainCategory: customMainCategory || override.mainCategory || fragrance.mainCategory,
      gender: override.gender || fragrance.gender,
      image: override.image || fragrance.image,
      pyramid: updatedPyramid,
      allNotes: computedAllNotes,
      description: override.description || fragrance.description,
      sensation: override.sensation || fragrance.sensation,
      sweetness: (override.sweetness as any) || fragrance.sweetness,
      intensity: (override.intensity as any) || fragrance.intensity,
      environment: (override.environment as any) || fragrance.environment,
      occasion: override.occasion || fragrance.occasion,
      personality: override.personality || fragrance.personality,
      ageRange: override.ageRange || fragrance.ageRange,
      skinCompat: (override.skinCompat as any) || fragrance.skinCompat,
      mainAccords: override.mainAccords ? [...override.mainAccords].sort((a, b) => b.percentage - a.percentage) : undefined,
      themeMode: override.themeMode,
      appearance: mergedAppearance,
      area: meta.area,
      isActive: meta.available
    };
  });

  const extras = Object.values(inMemoryExtraFragrances).map((fragrance) => {
    const override = overrides[fragrance.code.toUpperCase().trim()];
    if (!override) return fragrance;
    const mergedAppearance = override.appearance || fragrance.appearance;
    return {
      ...fragrance,
      name: override.name || fragrance.name,
      code: override.code || fragrance.code,
      brand: override.brand || fragrance.brand,
      family: override.family || fragrance.family,
      subfamily: override.subfamily || fragrance.subfamily,
      mainCategory:
        mergedAppearance?.customMainCategory || override.mainCategory || fragrance.mainCategory,
      gender: override.gender || fragrance.gender,
      image: override.image || fragrance.image,
      pyramid: override.pyramid || fragrance.pyramid,
      allNotes: override.allNotes || fragrance.allNotes,
      description: override.description || fragrance.description,
      intensity: (override.intensity as any) || fragrance.intensity,
      sweetness: (override.sweetness as any) || fragrance.sweetness,
      environment: (override.environment as any) || fragrance.environment,
      occasion: override.occasion || fragrance.occasion,
      personality: override.personality || fragrance.personality,
      ageRange: override.ageRange || fragrance.ageRange,
      skinCompat: (override.skinCompat as any) || fragrance.skinCompat,
      mainAccords: override.mainAccords,
      appearance: mergedAppearance
    };
  });

  // Todas las grafías repetidas se fusionan antes de entregar el catálogo a
  // cualquier vista (catálogo, buscador, test, ficha o comparador).
  const combined = [...baseCatalog, ...extras];
  const canonicalMap = buildCatalogCanonicalNoteMap(combined);
  const canonicalCatalog = combined.map((fragrance) =>
    canonicalizeFragranceNotes(fragrance, canonicalMap)
  );

  const filtered = canonicalCatalog.filter((fragrance) => {
    const meta = getCatalogEntryMeta(fragrance.code);
    fragrance.area = meta.area;
    fragrance.isActive = meta.available;
    if (options.area) {
      // Un perfume marcado como "Ambos" aparece en las dos áreas.
      if (meta.area !== options.area && meta.area !== 'ambos') return false;
    }
    if (!includeInactive && !meta.available) return false;
    return true;
  });

  // Un código solo puede aparecer una vez en el catálogo. Si por datos
  // antiguos hay dos fichas con el mismo código, prevalece la ficha remota
  // (la que existe realmente en Supabase).
  const byCode = new Map<string, CatalogFragrance>();
  for (const fragrance of filtered) {
    const key = normalizeFragranceCode(fragrance.code);
    if (!key) continue;
    const current = byCode.get(key);
    if (!current) {
      byCode.set(key, fragrance);
      continue;
    }
    const currentIsRemote = String(current.id || '').startsWith('remote-');
    const nextIsRemote = String(fragrance.id || '').startsWith('remote-');
    if (!currentIsRemote && nextIsRemote) {
      byCode.set(key, fragrance);
    }
  }
  return Array.from(byCode.values()).sort((a, b) =>
    compareFragranceCodes(a.code, b.code)
  );
}

/**
 * Devuelve la grafía canónica de una nota usando el catálogo vivo. Sirve para
 * que cualquier nota nueva que escriba el administrador se guarde ya unificada.
 */
export function canonicalizeNoteNameForCatalog(noteName: string): string {
  const clean = cleanNoteSpelling(noteName);
  if (!clean) return clean;
  const catalog = getCustomizedCatalog({ includeInactive: true });
  const map = buildCatalogCanonicalNoteMap(catalog, [[clean]]);
  return canonicalNoteName(clean, map);
}

/**
 * Unifica y elimina repetidas en varios grupos de notas (pirámide y lista
 * completa) usando una sola grafía canónica para todos.
 */
export function canonicalizeNoteGroups(groups: string[][]): string[][] {
  const catalog = getCustomizedCatalog({ includeInactive: true });
  const flatIncoming = Array.from(
    new Set(
      groups
        .flatMap((group) => group || [])
        .map((note) => cleanNoteSpelling(note))
        .filter(Boolean)
    )
  );
  const map = buildCatalogCanonicalNoteMap(catalog, [flatIncoming]);
  return groups.map((group) => canonicalizeNoteList(group || [], map));
}

// Get single customized fragrance by code or ID
export function getCustomizedFragrance(codeOrId: string): CatalogFragrance | undefined {
  const catalog = getCustomizedCatalog();
  const search = codeOrId.toUpperCase().trim();
  return catalog.find(
    (f) => f.code.toUpperCase() === search || f.id.toUpperCase() === search || f.name.toLowerCase() === codeOrId.toLowerCase()
  );
}

/** Normaliza un código de perfume: sin espacios y en mayúsculas. */
export function normalizeFragranceCode(code: string): string {
  return String(code ?? '').trim().toUpperCase();
}

/**
 * Orden estable del catálogo: primero los códigos de caballero (C), luego
 * unisex (U) y luego dama (D), y dentro de cada grupo de menor a mayor número
 * (C-001, C-002, ..., D-106, D-107, D-108, D-109).
 */
export function compareFragranceCodes(a: string, b: string): number {
  const groupRank: Record<string, number> = { C: 0, U: 1, D: 2 };
  const parse = (value: string) => {
    const raw = normalizeFragranceCode(value);
    const match = raw.match(/^([A-Z]+)?\s*-?\s*(\d+)?/);
    const prefix = match?.[1] || '';
    const num = match?.[2] ? parseInt(match[2], 10) : Number.MAX_SAFE_INTEGER;
    const group = prefix in groupRank ? groupRank[prefix] : 3;
    return { group, prefix, num, raw };
  };
  const pa = parse(a);
  const pb = parse(b);
  if (pa.group !== pb.group) return pa.group - pb.group;
  if (pa.prefix !== pb.prefix) return pa.prefix.localeCompare(pb.prefix);
  if (pa.num !== pb.num) return pa.num - pb.num;
  return pa.raw.localeCompare(pb.raw);
}

/**
 * Busca un perfume que ya use ese código. `excludeCode` permite ignorar el
 * perfume que se está editando para no marcarlo como conflicto consigo mismo.
 */
export function findFragranceByCode(
  code: string,
  excludeCode?: string
): CatalogFragrance | undefined {
  const target = normalizeFragranceCode(code);
  if (!target) return undefined;
  const excluded = normalizeFragranceCode(excludeCode || '');
  return getCustomizedCatalog({ includeInactive: true }).find((fragrance) => {
    const key = normalizeFragranceCode(fragrance.code);
    return key === target && key !== excluded;
  });
}

// Save admin update for a fragrance (async safe)
export async function saveAdminFragranceUpdate(
  code: string,
  updates: Partial<FragranceOverride>
): Promise<void> {
  try {
    const existing = inMemoryOverrides[code] || {};
    let optimizedImage = updates.image;

    // If bottle image is a large data URI, compress to max 600x600 jpeg
    if (optimizedImage && optimizedImage.startsWith('data:') && optimizedImage.length > 40960) {
      try {
        optimizedImage = await compressImage(optimizedImage, 600, 600, 0.8);
      } catch {
        // keep original
      }
    }

    // Unifica automáticamente las notas repetidas antes de guardar: si el
    // admin escribe "ambar" y el catálogo ya usa "Ámbar", se guarda "Ámbar".
    const incomingPyramid = updates.pyramid
      ? {
          top: sanitizeNotesArray(updates.pyramid.top || []),
          heart: sanitizeNotesArray(updates.pyramid.heart || []),
          base: sanitizeNotesArray(updates.pyramid.base || [])
        }
      : null;
    const incomingAllNotes = updates.allNotes
      ? sanitizeNotesArray(updates.allNotes)
      : null;
    const incomingFlat = Array.from(
      new Set(
        [
          ...(incomingPyramid?.top || []),
          ...(incomingPyramid?.heart || []),
          ...(incomingPyramid?.base || []),
          ...(incomingAllNotes || [])
        ]
          .map((note) => cleanNoteSpelling(note))
          .filter(Boolean)
      )
    );
    const currentCatalog = getCustomizedCatalog({ includeInactive: true });
    const canonicalMap = buildCatalogCanonicalNoteMap(
      currentCatalog,
      incomingFlat.length > 0 ? [incomingFlat] : []
    );

    const sourcePyramid = incomingPyramid || existing.pyramid;
    const sanitizedPyramid = sourcePyramid
      ? {
          top: canonicalizeNoteList(sourcePyramid.top || [], canonicalMap),
          heart: canonicalizeNoteList(sourcePyramid.heart || [], canonicalMap),
          base: canonicalizeNoteList(sourcePyramid.base || [], canonicalMap)
        }
      : existing.pyramid;

    const sourceAllNotes = incomingAllNotes || existing.allNotes;
    const sanitizedAllNotes = sourceAllNotes
      ? canonicalizeNoteList(sourceAllNotes, canonicalMap)
      : existing.allNotes;

    // Las familias nuevas no existen en el enum `main_category` de Supabase.
    // Se guardan en `appearance.customMainCategory` y la columna física recibe
    // una de las cuatro familias históricas para no romper el guardado.
    const hasExplicitCustomAppearance =
      !!updates.appearance &&
      Object.prototype.hasOwnProperty.call(updates.appearance, 'customMainCategory');
    let nextMainCategory: MainCategory | undefined = updates.mainCategory;
    let nextAppearance: FragranceAppearance | undefined = updates.appearance
      ? { ...(existing.appearance || {}), ...updates.appearance }
      : existing.appearance;

    if (updates.mainCategory !== undefined) {
      if (!isDefaultMainCategory(updates.mainCategory)) {
        nextMainCategory = fallbackMainCategoryForEnum(existing.mainCategory);
        nextAppearance = {
          ...(nextAppearance || {}),
          customMainCategory: updates.mainCategory
        };
      } else if (!hasExplicitCustomAppearance) {
        if (nextAppearance && nextAppearance.customMainCategory) {
          const cleaned = { ...nextAppearance };
          delete cleaned.customMainCategory;
          nextAppearance = cleaned;
        }
      }
    }

    const updatedEntry: FragranceOverride = {
      ...existing,
      ...updates,
      mainCategory: nextMainCategory ?? existing.mainCategory,
      appearance: nextAppearance,
      pyramid: sanitizedPyramid,
      allNotes: sanitizedAllNotes,
      image: optimizedImage !== undefined ? optimizedImage : existing.image,
      updatedAt: new Date().toISOString()
    };

    inMemoryOverrides[code] = updatedEntry;
    if (updates.code && updates.code !== code) {
      inMemoryOverrides[updates.code] = updatedEntry;
    }

    // Persist to IndexedDB (virtually unlimited capacity)
    await idbSet(STORAGE_KEY, inMemoryOverrides);

    // Persist to localStorage safely
    writeLocalStorageSafe(STORAGE_KEY, inMemoryOverrides);

    // Background push to Supabase if configured
    updateFragranceInSupabase(code, updatedEntry).catch((err) => {
      console.warn('Supabase sync warning:', err);
    });

    // Garantiza que todas las notas de la pirámide existan en Supabase.
    const notesToEnsure = (updatedEntry.allNotes || []).map((name) => ({
      name,
      category: getStoredCustomNote(name)?.category || 'Aromática'
    }));
    ensureNotesInSupabase(notesToEnsure).catch((err) => {
      console.warn('Supabase notes ensure warning:', err);
    });

    // Dispatch custom event so all listeners update reactively
    window.dispatchEvent(new CustomEvent('fraganza_catalog_updated', { detail: { code, updates: updatedEntry } }));
  } catch (e) {
    console.error('Error saving fragrance override:', e);
  }
}

// Reset admin update for a fragrance
export async function resetAdminFragranceUpdate(code: string): Promise<void> {
  try {
    delete inMemoryOverrides[code];

    await idbSet(STORAGE_KEY, inMemoryOverrides);
    writeLocalStorageSafe(STORAGE_KEY, inMemoryOverrides);

    // Deja de aplicar esta fila como override compartido.
    resetFragranceInSupabase(code).catch((err) =>
      console.warn('Supabase reset warning:', err)
    );

    window.dispatchEvent(new CustomEvent('fraganza_catalog_updated', { detail: { code } }));
  } catch (e) {
    console.error('Error resetting fragrance override:', e);
  }
}

// --- RICH CUSTOM NOTES STORAGE ---
export function getStoredCustomNotes(): Record<string, CustomNoteDetail> {
  return inMemoryCustomNotes;
}

export function getStoredCustomNote(noteName: string): CustomNoteDetail | undefined {
  const key = noteName.toLowerCase().trim();
  if (inMemoryCustomNotes[key]) return inMemoryCustomNotes[key];

  // Busca también variantes que solo cambian mayúsculas, tildes o signos.
  const targetKey = normalizeNoteKey(noteName);
  if (!targetKey) return undefined;
  for (const [storedKey, detail] of Object.entries(inMemoryCustomNotes)) {
    const storedName = detail.originalName || storedKey;
    if (normalizeNoteKey(storedName) === targetKey) return detail;
  }
  return undefined;
}

export async function saveCustomNoteDetail(note: CustomNoteDetail): Promise<void> {
  try {
    const originalName = cleanNoteSpelling(note.originalName);
    const canonicalName = canonicalizeNoteNameForCatalog(originalName) || originalName;
    const key = canonicalName.toLowerCase().trim();
    const normalizedName = normalizeNoteKey(canonicalName);
    const previous = getStoredCustomNote(canonicalName);

    // Fusiona fichas locales que estuvieran guardadas con otra grafía.
    const aliases: string[] = [];
    for (const [storedKey, detail] of Object.entries(inMemoryCustomNotes)) {
      const storedName = detail.originalName || storedKey;
      const sameNote =
        storedKey === key ||
        storedKey.toLowerCase().trim() === key ||
        (normalizedName && normalizeNoteKey(storedName) === normalizedName);
      if (!sameNote || storedKey === key) continue;
      aliases.push(storedName);
      delete inMemoryCustomNotes[storedKey];
      delete inMemoryNotePhotos[storedKey];
    }

    let optimizedUrl = (note.photoUrl || '').trim();
    if (!optimizedUrl && previous?.photoUrl) optimizedUrl = previous.photoUrl;

    if (optimizedUrl.startsWith('data:')) {
      try {
        optimizedUrl = await compressImage(optimizedUrl, 256, 256, 0.75);
      } catch (err) {
        console.warn('Note compression warning:', err);
      }
    }

    const displayName =
      note.displayName &&
      normalizeNoteKey(note.displayName) !== normalizeNoteKey(originalName)
        ? note.displayName
        : canonicalName;
    const record: CustomNoteDetail = {
      ...note,
      originalName: canonicalName,
      displayName,
      photoUrl: optimizedUrl,
      updatedAt: new Date().toISOString()
    };

    inMemoryCustomNotes[key] = record;
    inMemoryNotePhotos[key] = optimizedUrl;

    // Persist to IndexedDB
    await idbSet(CUSTOM_NOTES_KEY, inMemoryCustomNotes);
    await idbSet(NOTE_PHOTOS_KEY, inMemoryNotePhotos);

    // Persist to localStorage safely
    writeLocalStorageSafe(CUSTOM_NOTES_KEY, inMemoryCustomNotes);
    writeLocalStorageSafe(NOTE_PHOTOS_KEY, inMemoryNotePhotos);

    // Dispatch events
    window.dispatchEvent(new CustomEvent('fraganza_notes_updated', { detail: { noteName: canonicalName, record } }));
    window.dispatchEvent(new CustomEvent('fraganza_catalog_updated', { detail: { noteName: canonicalName } }));

    // Refleja la nota en Supabase para que el catálogo compartido quede al día.
    // Se envían también foto y nombres para que la ficha completa se conserve
    // y todos los visitantes vean lo mismo.
    upsertNoteInSupabase({
      name: canonicalName,
      category: note.category,
      description: note.description,
      photoUrl: optimizedUrl,
      displayName: record.displayName,
      botanicalName: record.botanicalName
    }).catch((err) => console.warn('Supabase note sync warning:', err));

    // Elimina de Supabase cualquier ficha duplicada con otra grafía.
    for (const alias of aliases) {
      if (normalizeNoteKey(alias) === normalizedName) {
        mergeNoteInSupabase(alias, canonicalName).catch((err) =>
          console.warn('Supabase note merge warning:', err)
        );
      }
    }
  } catch (e) {
    console.error('Error saving custom note detail:', e);
  }
}

export async function resetCustomNoteDetail(noteName: string): Promise<void> {
  try {
    const existing = getStoredCustomNote(noteName);
    const canonicalName = existing?.originalName || cleanNoteSpelling(noteName);
    const key = canonicalName.toLowerCase().trim();
    const normalizedName = normalizeNoteKey(canonicalName);
    delete inMemoryCustomNotes[key];
    delete inMemoryNotePhotos[key];
    for (const [storedKey, detail] of Object.entries(inMemoryCustomNotes)) {
      const storedName = detail.originalName || storedKey;
      if (storedKey.toLowerCase().trim() === key || normalizeNoteKey(storedName) === normalizedName) {
        delete inMemoryCustomNotes[storedKey];
        delete inMemoryNotePhotos[storedKey];
      }
    }

    await idbSet(CUSTOM_NOTES_KEY, inMemoryCustomNotes);
    await idbSet(NOTE_PHOTOS_KEY, inMemoryNotePhotos);

    writeLocalStorageSafe(CUSTOM_NOTES_KEY, inMemoryCustomNotes);
    writeLocalStorageSafe(NOTE_PHOTOS_KEY, inMemoryNotePhotos);

    // Limpia también la ficha compartida (foto y nombres personalizados).
    resetNoteInSupabase(canonicalName).catch((err) =>
      console.warn('Supabase note reset warning:', err)
    );

    window.dispatchEvent(new CustomEvent('fraganza_notes_updated', { detail: { noteName: canonicalName } }));
    window.dispatchEvent(new CustomEvent('fraganza_catalog_updated', { detail: { noteName: canonicalName } }));
  } catch (e) {
    console.error('Error resetting custom note detail:', e);
  }
}

// Backward compatible helper for note photos
export function getStoredNotePhotos(): Record<string, string> {
  return inMemoryNotePhotos;
}

export async function saveCustomNotePhoto(noteName: string, rawPhotoUrl: string): Promise<void> {
  const existing = getStoredCustomNote(noteName);
  await saveCustomNoteDetail({
    originalName: noteName,
    displayName: existing?.displayName || noteName,
    botanicalName: existing?.botanicalName,
    category: existing?.category || 'Florales',
    description: existing?.description || `Nota olfativa oficial: ${noteName}`,
    photoUrl: rawPhotoUrl
  });
}

export async function resetCustomNotePhoto(noteName: string): Promise<void> {
  await resetCustomNoteDetail(noteName);
}

// --- GLOBAL NOTE MANAGEMENT FOR ADMIN (DELETE DUPLICATES & MERGE TYPOS) ---

/**
 * Remove a note completely from all fragrances in the customized catalog
 */
export async function deleteNoteGlobally(noteName: string): Promise<number> {
  const canonicalName = canonicalizeNoteNameForCatalog(noteName) || cleanNoteSpelling(noteName);
  const target = normalizeNoteKey(canonicalName);
  if (!target) return 0;

  let affectedCount = 0;
  const currentCatalog = getCustomizedCatalog();

  for (const fragrance of currentCatalog) {
    const matches = (n: string) => normalizeNoteKey(n) === target;
    const hasInTop = (fragrance.pyramid.top || []).some(matches);
    const hasInHeart = (fragrance.pyramid.heart || []).some(matches);
    const hasInBase = (fragrance.pyramid.base || []).some(matches);
    const hasInAll = (fragrance.allNotes || []).some(matches);

    if (hasInTop || hasInHeart || hasInBase || hasInAll) {
      affectedCount++;
      const updatedTop = (fragrance.pyramid.top || []).filter((n) => !matches(n));
      const updatedHeart = (fragrance.pyramid.heart || []).filter((n) => !matches(n));
      const updatedBase = (fragrance.pyramid.base || []).filter((n) => !matches(n));
      const updatedAll = Array.from(new Set([...updatedTop, ...updatedHeart, ...updatedBase]));

      await saveAdminFragranceUpdate(fragrance.code, {
        pyramid: {
          top: updatedTop,
          heart: updatedHeart,
          base: updatedBase
        },
        allNotes: updatedAll
      });
    }
  }

  // Also remove from custom notes storage if present
  await resetCustomNoteDetail(canonicalName);

  // Refleja el borrado en Supabase.
  deleteNoteInSupabase(canonicalName).catch((err) => console.warn('Supabase note delete warning:', err));

  window.dispatchEvent(new CustomEvent('fraganza_catalog_updated', { detail: { action: 'delete_note', noteName: canonicalName } }));
  window.dispatchEvent(new CustomEvent('fraganza_notes_updated', { detail: { action: 'delete_note', noteName: canonicalName } }));

  return affectedCount;
}

/**
 * Merge/replace a duplicate or mistyped note (e.g. 'Vainilla,') with the canonical note ('Vainilla')
 */
export async function mergeNotesGlobally(fromNote: string, toNote: string): Promise<number> {
  const source = normalizeNoteKey(fromNote);
  const target = cleanNoteSpelling(toNote);
  const targetKey = normalizeNoteKey(target);
  if (!source || !targetKey || source === targetKey) return 0;

  let affectedCount = 0;
  const currentCatalog = getCustomizedCatalog();

  for (const fragrance of currentCatalog) {
    const replaceInArray = (arr: string[]): string[] => {
      let modified = false;
      const res: string[] = [];
      const seen = new Set<string>();
      for (const n of arr) {
        const key = normalizeNoteKey(n);
        if (key === source) {
          modified = true;
          if (!seen.has(targetKey)) {
            seen.add(targetKey);
            res.push(target);
          }
        } else {
          if (!key || !seen.has(key)) {
            if (key) seen.add(key);
            res.push(n);
          }
        }
      }
      return modified ? res : arr;
    };

    const hasInTop = (fragrance.pyramid.top || []).some((n) => normalizeNoteKey(n) === source);
    const hasInHeart = (fragrance.pyramid.heart || []).some((n) => normalizeNoteKey(n) === source);
    const hasInBase = (fragrance.pyramid.base || []).some((n) => normalizeNoteKey(n) === source);

    if (hasInTop || hasInHeart || hasInBase) {
      affectedCount++;
      const updatedTop = replaceInArray(fragrance.pyramid.top || []);
      const updatedHeart = replaceInArray(fragrance.pyramid.heart || []);
      const updatedBase = replaceInArray(fragrance.pyramid.base || []);
      const updatedAll = Array.from(new Set([...updatedTop, ...updatedHeart, ...updatedBase]));

      await saveAdminFragranceUpdate(fragrance.code, {
        pyramid: {
          top: updatedTop,
          heart: updatedHeart,
          base: updatedBase
        },
        allNotes: updatedAll
      });
    }
  }

  // Copy photo/details to target if target didn't have one
  const sourceDetail = getStoredCustomNote(fromNote);
  if (sourceDetail && !getStoredCustomNote(target)) {
    await saveCustomNoteDetail({
      ...sourceDetail,
      originalName: target,
      displayName: target
    });
  }
  await resetCustomNoteDetail(fromNote);

  // Refleja la fusión en Supabase.
  mergeNoteInSupabase(fromNote, target).catch((err) => console.warn('Supabase note merge warning:', err));

  window.dispatchEvent(new CustomEvent('fraganza_catalog_updated', { detail: { action: 'merge_note', fromNote, toNote } }));
  window.dispatchEvent(new CustomEvent('fraganza_notes_updated', { detail: { action: 'merge_note', fromNote, toNote } }));

  return affectedCount;
}

/**
 * Update the olfactory category/family of a note globally
 */
export async function updateNoteCategoryGlobally(noteName: string, newCategory: string): Promise<void> {
  const existing = getStoredCustomNote(noteName);
  await saveCustomNoteDetail({
    originalName: noteName,
    displayName: existing?.displayName || noteName,
    botanicalName: existing?.botanicalName,
    category: newCategory,
    description: existing?.description || `Nota olfativa oficial: ${noteName} (${newCategory})`,
    photoUrl: existing?.photoUrl || ''
  });

  // Refleja la nueva categoría en Supabase.
  updateNoteCategoryInSupabase(noteName, newCategory).catch((err) =>
    console.warn('Supabase note category warning:', err)
  );

  window.dispatchEvent(new CustomEvent('fraganza_catalog_updated', { detail: { action: 'update_category', noteName, newCategory } }));
  window.dispatchEvent(new CustomEvent('fraganza_notes_updated', { detail: { action: 'update_category', noteName, newCategory } }));
}

/**
 * Get stored custom photo for an olfactory family, or fallback to default
 */
export function getStoredFamilyPhoto(familyId: string, fallback: string): string {
  return inMemoryFamilyPhotos[familyId] || fallback;
}

/**
 * Save custom photo for an olfactory family persistently
 */
export async function saveFamilyPhoto(familyId: string, photoUrl: string): Promise<void> {
  try {
    let finalPhoto = photoUrl.trim();
    if (finalPhoto.startsWith('data:')) {
      const compressed = await compressImage(finalPhoto, 800, 600, 0.85);
      if (compressed) finalPhoto = compressed;
    }
    inMemoryFamilyPhotos[familyId] = finalPhoto;
    await idbSet(FAMILY_PHOTOS_KEY, inMemoryFamilyPhotos);
    writeLocalStorageSafe(FAMILY_PHOTOS_KEY, inMemoryFamilyPhotos);

    // Comparte la foto con todos los visitantes.
    saveFamilyPhotoInSupabase(familyId, finalPhoto).catch((err) =>
      console.warn('Supabase family photo sync warning:', err)
    );

    window.dispatchEvent(new CustomEvent('fraganza_family_photos_updated', { detail: { familyId, photoUrl: finalPhoto } }));
  } catch (e) {
    console.error('Error saving family photo:', e);
  }
}

/**
 * Trae desde Supabase las fichas de notas personalizadas (foto, nombre,
 * categoría y descripción). Lo remoto manda, pero nunca se pierde un dato
 * local que todavía no se haya compartido.
 */
export async function syncRemoteNoteDetails(): Promise<number> {
  try {
    const rows = await fetchCustomizedNoteRows();
    const canonicalMap = buildCatalogCanonicalNoteMap(
      getCustomizedCatalog({ includeInactive: true }),
      [rows.map((row) => (row && typeof row.name === 'string' ? row.name : ''))]
    );
    const remoteKeys = new Set<string>();
    let applied = 0;

    for (const row of rows) {
      if (!row || typeof row.name !== 'string' || !row.name.trim()) continue;
      const canonicalName = canonicalNoteName(row.name, canonicalMap) || row.name.trim();
      const key = canonicalName.toLowerCase().trim();
      remoteKeys.add(key);

      const remotePhoto = (row.photo_url || '').trim();
      const remoteDisplay = (row.display_name || '').trim();
      const remoteBotanical = (row.botanical_name || '').trim();
      const remoteCategory = (row.category || '').trim();
      const remoteDescription = (row.description || '').trim();
      const existing = inMemoryCustomNotes[key] || getStoredCustomNote(canonicalName);

      if (
        !remotePhoto &&
        !remoteDisplay &&
        !remoteBotanical &&
        !remoteCategory &&
        !remoteDescription &&
        !existing
      ) {
        continue;
      }

      const record: CustomNoteDetail = {
        originalName: canonicalName,
        displayName: remoteDisplay || existing?.displayName || canonicalName,
        botanicalName: remoteBotanical || existing?.botanicalName,
        category: remoteCategory || existing?.category || 'Florales',
        description:
          remoteDescription ||
          existing?.description ||
          `Nota olfativa oficial: ${canonicalName}`,
        photoUrl: remotePhoto || existing?.photoUrl || '',
        updatedAt: new Date().toISOString()
      };

      inMemoryCustomNotes[key] = record;
      if (record.photoUrl) inMemoryNotePhotos[key] = record.photoUrl;
      applied++;
    }

    // Sube una sola vez las fichas que ya existían en este navegador y aún no
    // estaban en Supabase (solo si hay sesión de administrador).
    if (hasAdminSession()) {
      const pending = Object.entries(inMemoryCustomNotes).filter(
        ([key]) => !remoteKeys.has(key)
      );
      for (const [key, detail] of pending) {
        if (!detail.photoUrl && !detail.botanicalName) continue;
        const canonicalName =
          canonicalNoteName(detail.originalName || key, canonicalMap) || key;
        try {
          await upsertNoteInSupabase({
            name: canonicalName,
            category: detail.category,
            description: detail.description,
            photoUrl: detail.photoUrl,
            displayName: detail.displayName,
            botanicalName: detail.botanicalName
          });
        } catch (err) {
          console.warn('Could not push local note detail:', err);
        }
      }
    }

    if (applied > 0) {
      await idbSet(CUSTOM_NOTES_KEY, inMemoryCustomNotes);
      await idbSet(NOTE_PHOTOS_KEY, inMemoryNotePhotos);
      writeLocalStorageSafe(CUSTOM_NOTES_KEY, inMemoryCustomNotes);
      writeLocalStorageSafe(NOTE_PHOTOS_KEY, inMemoryNotePhotos);
      window.dispatchEvent(
        new CustomEvent('fraganza_notes_updated', { detail: { source: 'supabase_remote_sync' } })
      );
      window.dispatchEvent(
        new CustomEvent('fraganza_catalog_updated', { detail: { source: 'supabase_remote_sync' } })
      );
    }

    return applied;
  } catch (e) {
    console.warn('Error syncing remote note details:', e);
    return 0;
  }
}

/**
 * Trae desde Supabase las fotos de las familias olfativas y comparte las que
 * ya existían localmente (solo con sesión de administrador).
 */
export async function syncRemoteFamilyPhotos(): Promise<number> {
  try {
    const remote = await fetchFamilyPhotosFromSupabase();
    const entries = Object.entries(remote);
    let applied = 0;

    for (const [familyId, photoUrl] of entries) {
      if (!familyId || !photoUrl) continue;
      inMemoryFamilyPhotos[familyId] = photoUrl;
      applied++;
    }

    if (hasAdminSession()) {
      const remoteIds = new Set(entries.map(([id]) => id));
      const pending = Object.entries(inMemoryFamilyPhotos).filter(
        ([familyId, photoUrl]) => photoUrl && !remoteIds.has(familyId)
      );
      for (const [familyId, photoUrl] of pending) {
        try {
          await saveFamilyPhotoInSupabase(familyId, photoUrl);
        } catch (err) {
          console.warn('Could not push local family photo:', err);
        }
      }
    }

    if (applied > 0) {
      await idbSet(FAMILY_PHOTOS_KEY, inMemoryFamilyPhotos);
      writeLocalStorageSafe(FAMILY_PHOTOS_KEY, inMemoryFamilyPhotos);
      window.dispatchEvent(
        new CustomEvent('fraganza_family_photos_updated', { detail: { source: 'supabase_remote_sync' } })
      );
    }

    return applied;
  } catch (e) {
    console.warn('Error syncing remote family photos:', e);
    return 0;
  }
}
