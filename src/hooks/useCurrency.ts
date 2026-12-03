import { useCallback, useEffect, useState } from 'react';
import {
  CurrencySettings,
  getCurrencySettings,
  loadCurrencySettingsFromSupabase,
  persistCurrencySettings,
  saveCurrencySettings
} from '../services/currencyStore';

/**
 * Estado compartido de la conversión interna COP → USD.
 * Los precios se muestran siempre en dólares; el administrador solo ajusta
 * cuántos pesos equivalen a 1 dólar.
 */
export function useCurrency() {
  const [settings, setSettings] = useState<CurrencySettings>(() => getCurrencySettings());

  useEffect(() => {
    let active = true;

    const sync = () => setSettings(getCurrencySettings());
    window.addEventListener('fraganza_currency_updated', sync);

    (async () => {
      await loadCurrencySettingsFromSupabase();
      if (active) setSettings(getCurrencySettings());
    })();

    return () => {
      active = false;
      window.removeEventListener('fraganza_currency_updated', sync);
    };
  }, []);

  const updateSettings = useCallback((patch: Partial<CurrencySettings>) => {
    const next: CurrencySettings = { ...getCurrencySettings(), ...patch };
    saveCurrencySettings(next);
    setSettings(next);
    // Si hay sesión de administrador, la conversión queda guardada para todos.
    void persistCurrencySettings(next);
  }, []);

  return { settings, updateSettings };
}
