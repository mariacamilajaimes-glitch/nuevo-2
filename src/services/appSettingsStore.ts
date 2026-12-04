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

export interface AppSettings extends AppSettingsMap {
  currency?: Record<string, unknown>;
  atelier?: AtelierAssets;
  /** Familias olfativas personalizadas creadas desde el panel admin. */
  noteFamilies?: string[];
}

export function getCachedAppSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as AppSettings) : {};
  } catch {
    return {};
  }
}

function writeCache(settings: AppSettings): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent('fraganza_app_settings_updated', { detail: settings }));
  } catch {}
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
