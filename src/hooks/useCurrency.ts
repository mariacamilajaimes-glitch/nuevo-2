import { useCallback, useEffect, useState } from 'react';
import {
  CurrencyCode,
  CurrencySettings,
  ensureBcvRate,
  fetchBcvRate,
  getCurrencySettings,
  getSavedCurrency,
  loadCurrencySettingsFromSupabase,
  persistCurrencySettings,
  saveCurrencyCode,
  saveCurrencySettings
} from '../services/currencyStore';

/**
 * Estado compartido de moneda: código elegido (COP/USD/Bs), tasas e IVA.
 * Se sincroniza entre componentes mediante eventos de ventana.
 */
export function useCurrency() {
  const [settings, setSettings] = useState<CurrencySettings>(() => getCurrencySettings());
  const [currency, setCurrencyState] = useState<CurrencyCode>(() => getSavedCurrency());

  useEffect(() => {
    const sync = () => {
      setSettings(getCurrencySettings());
      setCurrencyState(getSavedCurrency());
    };
    window.addEventListener('fraganza_currency_updated', sync);
    window.addEventListener('fraganza_currency_code_updated', sync);
    return () => {
      window.removeEventListener('fraganza_currency_updated', sync);
      window.removeEventListener('fraganza_currency_code_updated', sync);
    };
  }, []);

  useEffect(() => {
    let active = true;

    // 1) Tasas guardadas por el administrador (visibles para todos).
    // 2) Tasa BCV del día si la guardada no es de hoy.
    (async () => {
      await loadCurrencySettingsFromSupabase();
      if (!active) return;
      await ensureBcvRate();
      if (active) setSettings(getCurrencySettings());
    })();

    return () => {
      active = false;
    };
  }, []);

  const setCurrency = useCallback((next: CurrencyCode) => {
    saveCurrencyCode(next);
    setCurrencyState(next);
  }, []);

  const updateSettings = useCallback((patch: Partial<CurrencySettings>) => {
    const next: CurrencySettings = { ...getCurrencySettings(), ...patch };
    saveCurrencySettings(next);
    setSettings(next);
    // Si hay sesión de administrador, la tasa queda guardada para todos.
    void persistCurrencySettings(next);
  }, []);

  const refreshBcv = useCallback(async () => {
    await fetchBcvRate();
    const next = getCurrencySettings();
    setSettings(next);
    await persistCurrencySettings(next);
  }, []);

  return { currency, settings, setCurrency, updateSettings, refreshBcv };
}
