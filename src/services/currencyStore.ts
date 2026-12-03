/**
 * Precios de Fraganza.
 *
 * Los precios base viven en pesos colombianos (COP) porque así están cargados
 * en el catálogo y en Supabase. Para el visitante todo se muestra siempre en
 * dólares (USD). El administrador solo ajusta la conversión interna COP → USD.
 */

import { getAdminToken } from './adminAuth';
import { loadAppSettings, saveAppSettings } from './appSettingsStore';

export interface CurrencySettings {
  /** Pesos colombianos equivalentes a 1 dólar. */
  usdToCop: number;
}

const STORAGE_KEY = 'fraganza_currency_settings_v1';

export const DEFAULT_CURRENCY_SETTINGS: CurrencySettings = {
  usdToCop: 4000
};

export function getCurrencySettings(): CurrencySettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CURRENCY_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<CurrencySettings>;
    return {
      usdToCop:
        typeof parsed.usdToCop === 'number' && parsed.usdToCop > 0
          ? parsed.usdToCop
          : DEFAULT_CURRENCY_SETTINGS.usdToCop
    };
  } catch {
    return { ...DEFAULT_CURRENCY_SETTINGS };
  }
}

export function saveCurrencySettings(settings: CurrencySettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent('fraganza_currency_updated', { detail: settings }));
  } catch {}
}

/**
 * Descarga la conversión guardada por el administrador en Supabase. Así la
 * tasa que edita una persona la ven todos los visitantes.
 */
export async function loadCurrencySettingsFromSupabase(): Promise<CurrencySettings | null> {
  const remote = await loadAppSettings();
  const currency = remote.currency;
  if (!currency || typeof currency !== 'object' || Array.isArray(currency)) return null;

  const raw = currency as Partial<CurrencySettings>;
  const next: CurrencySettings = {
    usdToCop:
      typeof raw.usdToCop === 'number' && raw.usdToCop > 0
        ? raw.usdToCop
        : DEFAULT_CURRENCY_SETTINGS.usdToCop
  };

  saveCurrencySettings(next);
  return next;
}

/** Persiste la conversión en Supabase (solo funciona con sesión de administrador). */
export async function persistCurrencySettings(settings: CurrencySettings): Promise<boolean> {
  if (!getAdminToken()) return false;
  return saveAppSettings({
    currency: {
      usdToCop: settings.usdToCop
    }
  });
}

function copToUsd(cop: number, settings: CurrencySettings): number {
  const rate = settings.usdToCop > 0 ? settings.usdToCop : DEFAULT_CURRENCY_SETTINGS.usdToCop;
  return Math.max(0, cop) / rate;
}

const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2
});

/** Convierte un precio base en COP y lo devuelve formateado en dólares. */
export function formatMoney(cop: number, settings: CurrencySettings): string {
  return usdFormatter.format(copToUsd(cop, settings));
}
