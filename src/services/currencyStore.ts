/**
 * Monedas del armador y del catálogo.
 *
 * Los precios base viven en pesos colombianos (COP). El administrador define
 * cuántos pesos vale un dólar y el IVA; la tasa del BCV se actualiza sola
 * desde la API pública de dolarapi.com.
 */

import { getAdminToken } from './adminAuth';
import { loadAppSettings, saveAppSettings } from './appSettingsStore';

export type CurrencyCode = 'COP' | 'USD' | 'VES';

export interface CurrencySettings {
  usdToCop: number;
  ivaPercent: number;
  bcvRate: number;
  bcvUpdatedAt: string | null;
}

const STORAGE_KEY = 'fraganza_currency_settings_v1';

export const DEFAULT_CURRENCY_SETTINGS: CurrencySettings = {
  usdToCop: 4000,
  ivaPercent: 16,
  bcvRate: 0,
  bcvUpdatedAt: null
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
          : DEFAULT_CURRENCY_SETTINGS.usdToCop,
      ivaPercent:
        typeof parsed.ivaPercent === 'number' && parsed.ivaPercent >= 0
          ? parsed.ivaPercent
          : DEFAULT_CURRENCY_SETTINGS.ivaPercent,
      bcvRate:
        typeof parsed.bcvRate === 'number' && parsed.bcvRate > 0
          ? parsed.bcvRate
          : DEFAULT_CURRENCY_SETTINGS.bcvRate,
      bcvUpdatedAt: typeof parsed.bcvUpdatedAt === 'string' ? parsed.bcvUpdatedAt : null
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

const CURRENCY_CODE_KEY = 'fraganza_currency_code';

export function getSavedCurrency(): CurrencyCode {
  try {
    const saved = localStorage.getItem(CURRENCY_CODE_KEY);
    if (saved === 'USD' || saved === 'VES' || saved === 'COP') return saved;
  } catch {}
  return 'COP';
}

export function saveCurrencyCode(currency: CurrencyCode): void {
  try {
    localStorage.setItem(CURRENCY_CODE_KEY, currency);
    window.dispatchEvent(new CustomEvent('fraganza_currency_code_updated', { detail: currency }));
  } catch {}
}

/**
 * Descarga la configuración de moneda guardada por el administrador en
 * Supabase. Así las tasas que edita una persona las ven todos los visitantes.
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
        : DEFAULT_CURRENCY_SETTINGS.usdToCop,
    ivaPercent:
      typeof raw.ivaPercent === 'number' && raw.ivaPercent >= 0
        ? raw.ivaPercent
        : DEFAULT_CURRENCY_SETTINGS.ivaPercent,
    bcvRate:
      typeof raw.bcvRate === 'number' && raw.bcvRate > 0
        ? raw.bcvRate
        : DEFAULT_CURRENCY_SETTINGS.bcvRate,
    bcvUpdatedAt: typeof raw.bcvUpdatedAt === 'string' ? raw.bcvUpdatedAt : null
  };

  saveCurrencySettings(next);
  return next;
}

/** Persiste las tasas en Supabase (solo funciona con sesión de administrador). */
export async function persistCurrencySettings(settings: CurrencySettings): Promise<boolean> {
  if (!getAdminToken()) return false;
  return saveAppSettings({
    currency: {
      usdToCop: settings.usdToCop,
      ivaPercent: settings.ivaPercent,
      bcvRate: settings.bcvRate,
      bcvUpdatedAt: settings.bcvUpdatedAt
    }
  });
}

/** Descarga la tasa oficial del BCV (VES por USD). */
export async function fetchBcvRate(): Promise<number | null> {
  try {
    const res = await fetch('https://ve.dolarapi.com/v1/dolares/oficial', {
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) return null;
    const data = await res.json();
    const rate = Number(data?.promedio ?? data?.venta ?? 0);
    if (!Number.isFinite(rate) || rate <= 0) return null;

    const current = getCurrencySettings();
    saveCurrencySettings({
      ...current,
      bcvRate: rate,
      bcvUpdatedAt: typeof data?.fechaActualizacion === 'string'
        ? data.fechaActualizacion
        : new Date().toISOString()
    });
    return rate;
  } catch {
    return null;
  }
}

/**
 * Actualiza la tasa BCV como máximo una vez al día. Se llama al abrir el
 * armador para que la conversión a bolívares use la tasa vigente.
 */
export async function ensureBcvRate(): Promise<number | null> {
  const settings = getCurrencySettings();
  const updated = settings.bcvUpdatedAt ? new Date(settings.bcvUpdatedAt) : null;
  const today = new Date();
  const isToday =
    updated !== null &&
    updated.getFullYear() === today.getFullYear() &&
    updated.getMonth() === today.getMonth() &&
    updated.getDate() === today.getDate();

  if (isToday && settings.bcvRate > 0) return settings.bcvRate;
  return fetchBcvRate();
}

function copToUsd(cop: number, settings: CurrencySettings): number {
  return cop / (settings.usdToCop > 0 ? settings.usdToCop : DEFAULT_CURRENCY_SETTINGS.usdToCop);
}

/** Convierte un precio base en COP a la moneda elegida. */
export function convertFromCop(cop: number, currency: CurrencyCode, settings: CurrencySettings): number {
  const safeCop = Math.max(0, cop);
  if (currency === 'COP') return safeCop;

  const usd = copToUsd(safeCop, settings);
  if (currency === 'USD') return usd;

  const rate = settings.bcvRate > 0 ? settings.bcvRate : 0;
  const withIva = usd * rate * (1 + Math.max(0, settings.ivaPercent) / 100);
  return withIva;
}

const copFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0
});

const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2
});

const vesFormatter = new Intl.NumberFormat('es-VE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

export function formatMoney(cop: number, currency: CurrencyCode, settings: CurrencySettings): string {
  if (currency === 'COP') return copFormatter.format(Math.max(0, Math.round(cop)));
  if (currency === 'USD') return usdFormatter.format(convertFromCop(cop, 'USD', settings));
  return `Bs ${vesFormatter.format(convertFromCop(cop, 'VES', settings))}`;
}

 export function currencyLabel(currency: CurrencyCode): string {
  if (currency === 'USD') return 'Dólares';
  if (currency === 'VES') return 'Bolívares';
  return 'Pesos';
}
