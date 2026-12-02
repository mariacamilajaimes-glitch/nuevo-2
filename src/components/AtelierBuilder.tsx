import React, { useEffect, useMemo, useState } from 'react';
import {
  AtelierLineId,
  AromaOption,
  PERFUME_AROMA_OPTIONS,
  getAtelierLine
} from '../data/atelierConfig';
import { getCustomizedCatalog } from '../services/catalogStore';
import { formatMoney } from '../services/currencyStore';
import { useCurrency } from '../hooks/useCurrency';
import {
  AtelierAssets,
  getCachedAppSettings,
  loadAppSettings,
  saveAtelierAssets
} from '../services/appSettingsStore';
import { compressImage } from '../utils/imageCompressor';
import { removeUniformBackground } from '../utils/backgroundRemover';
import {
  Sparkles,
  Search,
  Check,
  Palette,
  Droplet,
  Layers,
  Tag,
  RotateCcw,
  ArrowRight,
  Copy,
  Coins,
  RefreshCw,
  ShieldCheck,
  PackageOpen,
  Upload,
  Trash2,
  Image as ImageIcon,
  X
} from 'lucide-react';

interface AtelierBuilderProps {
  line?: AtelierLineId;
  theme?: 'light' | 'dark';
  isAdmin?: boolean;
  onRequireAdminAuth?: () => void;
  onGoToQuiz?: () => void;
  /** Aromas del rubro. Si no se envían, se usan los del catálogo de perfumes. */
  aromas?: AromaOption[];
  /** Avisa al contenedor cuando se elige o se quita un aroma. */
  onAromaChange?: (aroma: AromaOption | null) => void;
}

interface LastQuizResult {
  code?: string;
  name?: string;
  family?: string;
  mainCategory?: string;
  notes?: string[];
  matchPercent?: number;
}

function readLastQuizResult(): LastQuizResult | null {
  try {
    const raw = localStorage.getItem('fraganza_last_quiz_result');
    return raw ? (JSON.parse(raw) as LastQuizResult) : null;
  } catch {
    return null;
  }
}

export const AtelierBuilder: React.FC<AtelierBuilderProps> = ({
  line = 'perfume',
  theme = 'dark',
  isAdmin = false,
  onRequireAdminAuth,
  onGoToQuiz,
  aromas,
  onAromaChange
}) => {
  const isLight =
    theme === 'light' ||
    (typeof document !== 'undefined' && document.documentElement.classList.contains('theme-light'));
  const config = getAtelierLine(line);
  const quizResult = useMemo(readLastQuizResult, []);
  const { currency, settings, setCurrency, updateSettings, refreshBcv } = useCurrency();

  // Aromas del catálogo real de perfumes (incluye los que agregue el admin).
  const catalogAromas = useMemo<AromaOption[]>(() => {
    try {
      return getCustomizedCatalog().map((fragrance) => ({
        id: `perfume-${fragrance.id}`,
        label: fragrance.name,
        family: fragrance.family || fragrance.mainCategory,
        notes: (fragrance.allNotes || []).slice(0, 6)
      }));
    } catch {
      return PERFUME_AROMA_OPTIONS;
    }
  }, []);

  const availableAromas = aromas ?? (line === 'perfume' ? catalogAromas : PERFUME_AROMA_OPTIONS);

  const [aroma, setAroma] = useState<AromaOption | null>(null);
  const [aromaQuery, setAromaQuery] = useState('');
  const [shapeId, setShapeId] = useState(config.shapes[0]?.id || '');
  const [colorId, setColorId] = useState(config.colors[0]?.id || '');
  const [capId, setCapId] = useState(config.caps[0]?.id || '');
  const [intensityId, setIntensityId] = useState(config.intensities[0]?.id || '');
  const [capacityId, setCapacityId] = useState(config.capacities[0]?.id || '');
  const [copied, setCopied] = useState(false);
  const [showCurrencyPanel, setShowCurrencyPanel] = useState(false);
  const [showAssetsPanel, setShowAssetsPanel] = useState(false);
  const [refreshingBcv, setRefreshingBcv] = useState(false);
  const [assets, setAssets] = useState<AtelierAssets>(
    () => getCachedAppSettings().atelier || {}
  );
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  // Carga las imágenes de frascos guardadas por el administrador en Supabase.
  useEffect(() => {
    let active = true;
    loadAppSettings().then((settings) => {
      if (active) setAssets(settings.atelier || {});
    });
    return () => {
      active = false;
    };
  }, []);

  const handleAssetUpload = async (
    kind: 'shapeImages' | 'colorImages' | 'capImages',
    id: string,
    file: File
  ) => {
    const key = `${kind}:${id}`;
    setUploadingKey(key);
    try {
      const raw = await readFileAsDataUrl(file);
      const compressed = await compressImage(raw, 700, 700, 0.85);
      const cleaned = await removeUniformBackground(compressed || raw);
      const next: AtelierAssets = {
        ...assets,
        [kind]: {
          ...(assets[kind] || {}),
          [id]: cleaned || compressed || raw
        }
      };
      setAssets(next);
      await saveAtelierAssets(next);
    } finally {
      setUploadingKey(null);
    }
  };

  const removeAsset = async (kind: 'shapeImages' | 'colorImages' | 'capImages', id: string) => {
    const group = { ...(assets[kind] || {}) };
    delete group[id];
    const next: AtelierAssets = { ...assets, [kind]: group };
    setAssets(next);
    await saveAtelierAssets(next);
  };

  // Al cambiar de rubro se reinician las opciones del armador.
  useEffect(() => {
    const next = getAtelierLine(line);
    setAroma(null);
    setAromaQuery('');
    setShapeId(next.shapes[0]?.id || '');
    setColorId(next.colors[0]?.id || '');
    setCapId(next.caps[0]?.id || '');
    setIntensityId(next.intensities[0]?.id || '');
    setCapacityId(next.capacities[0]?.id || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line]);

  useEffect(() => {
    onAromaChange?.(aroma);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aroma]);

  const shape = config.shapes.find((item) => item.id === shapeId);
  const color = config.colors.find((item) => item.id === colorId);
  const cap = config.caps.find((item) => item.id === capId);
  const intensity = config.intensities.find((item) => item.id === intensityId);
  const capacity = config.capacities.find((item) => item.id === capacityId) || config.capacities[0];

  const filteredAromas = useMemo(() => {
    const query = aromaQuery.trim().toLowerCase();
    if (!query) return availableAromas.slice(0, 12);
    return availableAromas
      .filter((item) => {
        const haystack = `${item.label} ${item.family} ${item.notes.join(' ')}`.toLowerCase();
        return haystack.includes(query);
      })
      .slice(0, 30);
  }, [aromaQuery, availableAromas]);

  const total =
    (capacity?.price || 0) +
    (shape?.extra || 0) +
    (color?.extra || 0) +
    (cap?.extra || 0) +
    (intensity?.extra || 0);

  const price = (value: number) => formatMoney(value, currency, settings);

  const useQuizResult = () => {
    if (!quizResult) {
      onGoToQuiz?.();
      return;
    }
    const family = quizResult.family || quizResult.mainCategory || '';
    const match =
      availableAromas.find((item) => item.label.toLowerCase() === (quizResult.name || '').toLowerCase()) ||
      availableAromas.find((item) => item.label.toLowerCase() === family.toLowerCase()) ||
      availableAromas.find(
        (item) => item.family.toLowerCase() === (quizResult.mainCategory || '').toLowerCase()
      ) ||
      availableAromas[0];
    if (match) setAroma(match);
  };

  const orderSummary = [
    config.title,
    aroma ? `Aroma: ${aroma.label}` : 'Aroma: por elegir',
    shape ? `Forma: ${shape.label}` : '',
    color ? `Color: ${color.label}` : '',
    cap ? `Tapa: ${cap.label}` : '',
    intensity ? `Intensidad: ${intensity.label}` : '',
    capacity ? `Cantidad: ${capacity.label}` : '',
    `Total: ${price(total)}`
  ]
    .filter(Boolean)
    .join('\n');

  const copyOrder = async () => {
    try {
      await navigator.clipboard.writeText(orderSummary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {}
  };

  const handleRefreshBcv = async () => {
    setRefreshingBcv(true);
    await refreshBcv();
    setRefreshingBcv(false);
  };

  const cardClass = isLight
    ? 'bg-white border-stone-200 text-[#09090b]'
    : 'bg-[#0e0e0e] border-stone-800 text-stone-100';
  const labelClass = `text-[11px] font-bold uppercase tracking-wider mb-2 block ${
    isLight ? 'text-[#926615]' : 'text-[#F0D080]'
  }`;

  const optionClass = (selected: boolean) =>
    `px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-all text-left ${
      selected
        ? 'bg-gradient-to-r from-[#C9A84C] to-[#F0D080] text-stone-950 border-[#C9A84C] shadow'
        : isLight
        ? 'bg-white border-stone-200 text-stone-700 hover:border-amber-400 hover:bg-amber-50'
        : 'bg-[#141414] border-stone-800 text-stone-300 hover:border-[#C9A84C]/50 hover:bg-[#1a1a1a]'
    }`;

  return (
    <div className="w-full max-w-6xl mx-auto space-y-8 animate-in fade-in duration-300">
      <div className="text-center space-y-3">
        <div
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-semibold uppercase tracking-widest ${
            isLight
              ? 'bg-amber-100 text-[#926615] border-amber-300'
              : 'bg-[#C9A84C]/15 border-[#C9A84C]/40 text-[#F0D080]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-[#C9A84C]" />
          <span>Atelier Fraganza</span>
        </div>
        <h2
          className={`text-3xl md:text-5xl font-extrabold font-serif-luxury tracking-tight ${
            isLight ? 'text-[#09090b]' : 'text-stone-100'
          }`}
        >
          {config.title}
        </h2>
        <p className={`text-sm max-w-2xl mx-auto ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
          {config.subtitle}
        </p>
      </div>

      {/* Moneda y tasas */}
      <section
        className={`rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${cardClass}`}
      >
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${
            isLight ? 'text-[#926615]' : 'text-[#F0D080]'
          }`}>
            <Coins className="w-3.5 h-3.5" /> Moneda
          </span>
          {(
            [
              { id: 'COP', label: 'Pesos' },
              { id: 'USD', label: 'Dólares' },
              { id: 'VES', label: 'Bolívares' }
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCurrency(item.id)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition ${
                currency === item.id
                  ? 'bg-[#C9A84C] text-stone-950 border-[#C9A84C]'
                  : isLight
                  ? 'bg-white border-stone-300 text-stone-700 hover:border-amber-400'
                  : 'bg-[#141414] border-stone-700 text-stone-300 hover:border-[#C9A84C]/50'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => (isAdmin ? setShowCurrencyPanel((v) => !v) : onRequireAdminAuth?.())}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border transition ${
              isLight
                ? 'bg-amber-50 text-[#926615] border-amber-300 hover:bg-amber-100'
                : 'bg-[#C9A84C]/15 text-[#F0D080] border-[#C9A84C]/40 hover:bg-[#C9A84C]/25'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Tasas e IVA
          </button>
          <button
            type="button"
            onClick={() => (isAdmin ? setShowAssetsPanel((v) => !v) : onRequireAdminAuth?.())}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border transition ${
              isLight
                ? 'bg-amber-50 text-[#926615] border-amber-300 hover:bg-amber-100'
                : 'bg-[#C9A84C]/15 text-[#F0D080] border-[#C9A84C]/40 hover:bg-[#C9A84C]/25'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            Imágenes
          </button>
          <span className={`text-[10px] ${isLight ? 'text-stone-500' : 'text-stone-400'}`}>
            {currency === 'COP'
              ? 'Precios en pesos colombianos'
              : currency === 'USD'
              ? `USD · 1 USD = ${settings.usdToCop.toLocaleString('es-CO')} COP`
              : `Bs · BCV ${settings.bcvRate > 0 ? settings.bcvRate.toFixed(2) : '—'} + IVA ${settings.ivaPercent}%`}
          </span>
        </div>
      </section>

      {showCurrencyPanel && isAdmin && (
        <section
          className={`rounded-2xl border p-4 space-y-3 ${isLight ? 'bg-amber-50/70 border-amber-200' : 'bg-[#121212] border-[#C9A84C]/30'}`}
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className={`text-xs font-bold uppercase tracking-wider ${isLight ? 'text-[#926615]' : 'text-[#F0D080]'}`}>
              Conversión y tasa del día
            </h3>
            <button
              type="button"
              onClick={handleRefreshBcv}
              disabled={refreshingBcv}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${
                isLight
                  ? 'bg-white border-stone-200 text-stone-700 hover:bg-stone-100'
                  : 'bg-stone-800 border-stone-700 text-stone-200 hover:bg-stone-700'
              } disabled:opacity-50`}
            >
              <RefreshCw className={`w-3 h-3 ${refreshingBcv ? 'animate-spin' : ''}`} />
              Actualizar BCV
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1 ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
                Pesos por 1 dólar (COP)
              </label>
              <input
                type="number"
                min={1}
                step={10}
                value={settings.usdToCop}
                onChange={(e) => updateSettings({ usdToCop: Math.max(1, Number(e.target.value) || 1) })}
                className={`w-full rounded-xl px-3 py-2 text-xs border focus:outline-none ${
                  isLight
                    ? 'bg-white border-stone-300 text-[#09090b] focus:border-amber-500'
                    : 'bg-black/70 border-stone-700 text-stone-100 focus:border-[#C9A84C]'
                }`}
              />
            </div>
            <div>
              <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1 ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
                IVA para bolívares (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                value={settings.ivaPercent}
                onChange={(e) => updateSettings({ ivaPercent: Math.max(0, Number(e.target.value) || 0) })}
                className={`w-full rounded-xl px-3 py-2 text-xs border focus:outline-none ${
                  isLight
                    ? 'bg-white border-stone-300 text-[#09090b] focus:border-amber-500'
                    : 'bg-black/70 border-stone-700 text-stone-100 focus:border-[#C9A84C]'
                }`}
              />
            </div>
            <div>
              <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1 ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
                Tasa BCV (Bs por USD)
              </label>
              <div
                className={`w-full rounded-xl px-3 py-2 text-xs border flex items-center justify-between ${
                  isLight ? 'bg-white border-stone-300 text-[#09090b]' : 'bg-black/70 border-stone-700 text-stone-100'
                }`}
              >
                <span className="font-mono font-bold">
                  {settings.bcvRate > 0 ? settings.bcvRate.toFixed(4) : 'Sin dato'}
                </span>
                <span className={`text-[10px] ${isLight ? 'text-stone-500' : 'text-stone-500'}`}>
                  {settings.bcvUpdatedAt
                    ? new Date(settings.bcvUpdatedAt).toLocaleDateString('es-VE')
                    : 'automática'}
                </span>
              </div>
            </div>
          </div>
          <p className={`text-[10px] leading-relaxed ${isLight ? 'text-stone-600' : 'text-stone-500'}`}>
            Fórmula: USD = COP ÷ {settings.usdToCop.toLocaleString('es-CO')}. Bs = USD × tasa BCV ×
            (1 + {settings.ivaPercent}%). La tasa se actualiza sola desde el BCV una vez al día.
          </p>
        </section>
      )}

      {showAssetsPanel && isAdmin && (
        <section
          className={`rounded-2xl border p-4 space-y-4 ${isLight ? 'bg-amber-50/70 border-amber-200' : 'bg-[#121212] border-[#C9A84C]/30'}`}
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className={`text-xs font-bold uppercase tracking-wider ${isLight ? 'text-[#926615]' : 'text-[#F0D080]'}`}>
              Imágenes de frascos
            </h3>
            <button
              type="button"
              onClick={() => setShowAssetsPanel(false)}
              className={`p-1.5 rounded-lg border ${isLight ? 'bg-white border-stone-200 text-stone-600' : 'bg-stone-800 border-stone-700 text-stone-300'}`}
              aria-label="Cerrar imágenes"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className={`text-[11px] ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
            Sube una foto para cada forma, color o tapa. La vista previa combina la forma con el
            color elegido y, si subes la tapa, la coloca sobre el frasco. Las fotos se guardan para
            todos los visitantes.
          </p>

          {(
            [
              { kind: 'shapeImages' as const, title: 'Formas', options: config.shapes },
              { kind: 'colorImages' as const, title: 'Colores', options: config.colors },
              { kind: 'capImages' as const, title: 'Tapas', options: config.caps }
            ]
          ).map(({ kind, title, options }) => (
            <div key={kind} className="space-y-2">
              <p className={`text-[11px] font-bold uppercase tracking-wider ${isLight ? 'text-stone-600' : 'text-stone-300'}`}>
                {title}
              </p>
              {options.length === 0 ? (
                <p className={`text-[11px] italic ${isLight ? 'text-stone-500' : 'text-stone-500'}`}>
                  Este rubro no usa {title.toLowerCase()}.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  {options.map((option) => {
                    const current = assets[kind]?.[option.id];
                    const busy = uploadingKey === `${kind}:${option.id}`;
                    return (
                      <div
                        key={option.id}
                        className={`rounded-xl border p-2 space-y-1.5 ${
                          isLight ? 'bg-white border-stone-200' : 'bg-black/40 border-stone-800'
                        }`}
                      >
                        <div
                          className={`h-16 rounded-lg overflow-hidden flex items-center justify-center ${
                            isLight ? 'bg-stone-100' : 'bg-stone-900'
                          }`}
                        >
                          {current ? (
                            <img src={current} alt={option.label} className="h-full w-full object-contain" />
                          ) : (
                            <ImageIcon className={`w-5 h-5 ${isLight ? 'text-stone-400' : 'text-stone-600'}`} />
                          )}
                        </div>
                        <p className={`text-[10px] font-semibold truncate ${isLight ? 'text-stone-700' : 'text-stone-300'}`}>
                          {option.label}
                        </p>
                        <div className="flex items-center gap-1">
                          <label
                            className={`flex-1 cursor-pointer inline-flex items-center justify-center gap-1 px-1.5 py-1 rounded-lg text-[10px] font-bold border ${
                              isLight
                                ? 'bg-amber-50 border-amber-300 text-[#926615] hover:bg-amber-100'
                                : 'bg-[#C9A84C]/15 border-[#C9A84C]/40 text-[#F0D080] hover:bg-[#C9A84C]/25'
                            }`}
                          >
                            {busy ? (
                              <RefreshCw className="w-3 h-3 animate-spin" />
                            ) : (
                              <Upload className="w-3 h-3" />
                            )}
                            <span>{current ? 'Cambiar' : 'Subir'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) void handleAssetUpload(kind, option.id, file);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          {current && (
                            <button
                              type="button"
                              onClick={() => void removeAsset(kind, option.id)}
                              className="p-1 rounded-lg border border-red-500/30 text-red-400 hover:bg-red-500/10"
                              aria-label={`Quitar imagen de ${option.label}`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-5">
          {/* AROMA */}
          <section className={`p-5 sm:p-6 rounded-3xl border space-y-4 ${cardClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className={labelClass}>1. Aroma</span>
                <p className={`text-xs ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
                  Elige un aroma del catálogo o usa el resultado de tu Test Inteligente.
                </p>
              </div>
              <button
                type="button"
                onClick={useQuizResult}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border transition ${
                  isLight
                    ? 'bg-amber-50 text-[#926615] border-amber-300 hover:bg-amber-100'
                    : 'bg-[#C9A84C]/15 text-[#F0D080] border-[#C9A84C]/40 hover:bg-[#C9A84C]/25'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {quizResult ? 'Usar mi test' : 'Hacer el test'}
              </button>
            </div>

            {quizResult && (
              <p className={`text-[11px] ${isLight ? 'text-stone-500' : 'text-stone-500'}`}>
                Tu último test: <strong>{quizResult.name || quizResult.family}</strong>
                {quizResult.matchPercent ? ` · ${quizResult.matchPercent}% de afinidad` : ''}
              </p>
            )}

            {aroma && (
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                    isLight
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  {aroma.label}
                </span>
                <span className={`text-[11px] ${isLight ? 'text-stone-500' : 'text-stone-400'}`}>
                  {aroma.family}
                </span>
                <button
                  type="button"
                  onClick={() => setAroma(null)}
                  className={`text-[11px] underline ${isLight ? 'text-stone-500' : 'text-stone-400'}`}
                >
                  Cambiar aroma
                </button>
              </div>
            )}

            {availableAromas.length === 0 ? (
              <div
                className={`p-6 rounded-2xl border text-center space-y-2 ${
                  isLight ? 'bg-stone-50 border-stone-200' : 'bg-black/40 border-stone-800'
                }`}
              >
                <PackageOpen className={`w-8 h-8 mx-auto ${isLight ? 'text-stone-300' : 'text-stone-600'}`} />
                <p className={`text-xs font-semibold ${isLight ? 'text-stone-700' : 'text-stone-300'}`}>
                  Este rubro todavía no tiene aromas en el catálogo.
                </p>
                <p className={`text-[11px] ${isLight ? 'text-stone-500' : 'text-stone-500'}`}>
                  Agrega productos al catálogo desde el panel de administrador y aparecerán aquí.
                </p>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                  <input
                    type="text"
                    value={aromaQuery}
                    onChange={(e) => setAromaQuery(e.target.value)}
                    placeholder="Busca por aroma, familia o nota (ej: vainilla, oud, cítrico...)"
                    className={`w-full pl-9 pr-3 py-2.5 rounded-xl text-xs border focus:outline-none ${
                      isLight
                        ? 'bg-white border-stone-300 text-[#09090b] focus:border-amber-500'
                        : 'bg-black/70 border-stone-700 text-stone-100 placeholder-stone-500 focus:border-[#C9A84C]'
                    }`}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                  {filteredAromas.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setAroma(item)}
                      className={optionClass(aroma?.id === item.id)}
                    >
                      <span className="block font-bold">{item.label}</span>
                      <span className="block text-[10px] opacity-80 font-normal">{item.family}</span>
                      {item.notes.length > 0 && (
                        <span className="block text-[10px] opacity-70 font-normal truncate">
                          {item.notes.slice(0, 4).join(' · ')}
                        </span>
                      )}
                    </button>
                  ))}
                  {filteredAromas.length === 0 && (
                    <p className={`text-xs italic ${isLight ? 'text-stone-500' : 'text-stone-500'}`}>
                      No encontramos ese aroma. Prueba con otra palabra.
                    </p>
                  )}
                </div>
              </>
            )}
          </section>

          {/* ENVASE */}
          {config.allowsContainer && (
            <section className={`p-5 sm:p-6 rounded-3xl border space-y-4 ${cardClass}`}>
              <span className={labelClass}>2. Envase</span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-3">
                  <div>
                    <p className={`text-[11px] font-semibold mb-2 ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
                      Forma
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {config.shapes.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setShapeId(item.id)}
                          className={optionClass(shapeId === item.id)}
                        >
                          {item.label}
                          {item.extra > 0 && (
                            <span className="block text-[10px] font-normal opacity-80">
                              + {price(item.extra)}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className={`text-[11px] font-semibold mb-2 ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
                      Color del envase
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {config.colors.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setColorId(item.id)}
                          className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                            colorId === item.id
                              ? 'border-[#C9A84C] ring-1 ring-[#C9A84C]'
                              : isLight
                              ? 'border-stone-200 hover:border-amber-400'
                              : 'border-stone-700 hover:border-[#C9A84C]/50'
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-full border border-black/20"
                            style={{ backgroundColor: item.swatch || '#d4d4d8' }}
                          />
                          <span>{item.label}</span>
                          {item.extra > 0 && (
                            <span className={`text-[10px] ${isLight ? 'text-stone-500' : 'text-stone-400'}`}>
                              + {price(item.extra)}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>

                  {config.caps.length > 0 && (
                    <div>
                      <p className={`text-[11px] font-semibold mb-2 ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
                        Tapa
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {config.caps.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setCapId(item.id)}
                            className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                              capId === item.id
                                ? 'border-[#C9A84C] ring-1 ring-[#C9A84C]'
                                : isLight
                                ? 'border-stone-200 hover:border-amber-400'
                                : 'border-stone-700 hover:border-[#C9A84C]/50'
                            }`}
                          >
                            <span
                              className="w-4 h-4 rounded-sm border border-black/20"
                              style={{ backgroundColor: item.swatch || '#c9a84c' }}
                            />
                            <span>{item.label}</span>
                            {item.extra > 0 && (
                              <span className={`text-[10px] ${isLight ? 'text-stone-500' : 'text-stone-400'}`}>
                                + {price(item.extra)}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <p className={`text-[11px] font-semibold mb-2 ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
                    Vista previa del frasco
                  </p>
                  <BottlePreview
                    shapeId={shapeId}
                    color={color}
                    cap={cap}
                    assets={assets}
                    isLight={isLight}
                  />
                  <p className={`mt-2 text-[10px] text-center ${isLight ? 'text-stone-500' : 'text-stone-500'}`}>
                    Cambia la forma, el color y la tapa para ver el frasco.
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* INTENSIDAD */}
          {config.allowsIntensity && (
            <section className={`p-5 sm:p-6 rounded-3xl border space-y-3 ${cardClass}`}>
              <span className={labelClass}>3. Intensidad</span>
              <div className="flex flex-wrap gap-2">
                {config.intensities.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setIntensityId(item.id)}
                    className={optionClass(intensityId === item.id)}
                  >
                    {item.label}
                    {item.extra > 0 && (
                      <span className="block text-[10px] font-normal opacity-80">
                        + {price(item.extra)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* CANTIDAD */}
          <section className={`p-5 sm:p-6 rounded-3xl border space-y-3 ${cardClass}`}>
            <span className={labelClass}>{config.allowsIntensity ? '4' : '2'}. Cantidad</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {config.capacities.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCapacityId(item.id)}
                  className={optionClass(capacityId === item.id)}
                >
                  <span className="block font-bold">{item.label}</span>
                  <span className="block text-[11px] font-normal opacity-90">{price(item.price)}</span>
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* RESUMEN */}
        <aside className="lg:sticky lg:top-32 space-y-3">
          <div className={`p-5 rounded-3xl border shadow-xl ${cardClass}`}>
            <div className="flex items-center gap-2 mb-3">
              <Tag className="w-4 h-4 text-[#C9A84C]" />
              <h3 className={`text-sm font-bold font-serif-luxury ${isLight ? 'text-[#09090b]' : 'text-stone-100'}`}>
                Tu selección
              </h3>
            </div>

            <div className="space-y-2 text-xs">
              <SummaryRow label="Aroma" value={aroma?.label || 'Por elegir'} isLight={isLight} />
              {shape && <SummaryRow label="Forma" value={shape.label} isLight={isLight} />}
              {color && <SummaryRow label="Color" value={color.label} isLight={isLight} />}
              {cap && <SummaryRow label="Tapa" value={cap.label} isLight={isLight} />}
              {intensity && <SummaryRow label="Intensidad" value={intensity.label} isLight={isLight} />}
              <SummaryRow label="Cantidad" value={capacity?.label || '—'} isLight={isLight} />
            </div>

            <div className={`mt-4 pt-3 border-t space-y-1.5 ${isLight ? 'border-stone-200' : 'border-stone-800'}`}>
              {capacity && <SummaryRow label="Base" value={price(capacity.price)} isLight={isLight} />}
              {shape && shape.extra > 0 && (
                <SummaryRow label={`Forma ${shape.label}`} value={`+ ${price(shape.extra)}`} isLight={isLight} />
              )}
              {color && color.extra > 0 && (
                <SummaryRow label={`Color ${color.label}`} value={`+ ${price(color.extra)}`} isLight={isLight} />
              )}
              {cap && cap.extra > 0 && (
                <SummaryRow label={`Tapa ${cap.label}`} value={`+ ${price(cap.extra)}`} isLight={isLight} />
              )}
              {intensity && intensity.extra > 0 && (
                <SummaryRow
                  label={`Intensidad ${intensity.label}`}
                  value={`+ ${price(intensity.extra)}`}
                  isLight={isLight}
                />
              )}
            </div>

            <div className={`mt-4 pt-3 border-t flex items-end justify-between ${isLight ? 'border-stone-200' : 'border-stone-800'}`}>
              <span className={`text-xs font-bold uppercase tracking-wider ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
                Total
              </span>
              <span className={`text-2xl font-extrabold ${isLight ? 'text-[#926615]' : 'text-[#F0D080]'}`}>
                {price(total)}
              </span>
            </div>

            <button
              type="button"
              onClick={copyOrder}
              disabled={!aroma}
              className="mt-4 w-full py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 border bg-gradient-to-r from-[#A07830] via-[#C9A84C] to-[#A07830] text-stone-950 border-amber-300 shadow hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Pedido copiado' : 'Copiar pedido'}</span>
            </button>

            {aroma && (
              <button
                type="button"
                onClick={() => setAroma(null)}
                className={`mt-2 w-full py-2 rounded-xl text-[11px] font-semibold border flex items-center justify-center gap-1.5 ${
                  isLight
                    ? 'border-stone-200 text-stone-600 hover:bg-stone-100'
                    : 'border-stone-800 text-stone-400 hover:bg-stone-800'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" /> Ver catálogo sin filtro
              </button>
            )}

            <p className={`mt-3 text-[10px] leading-relaxed ${isLight ? 'text-stone-500' : 'text-stone-500'}`}>
              {config.note}
            </p>
          </div>

          <div className={`p-4 rounded-2xl border text-[11px] flex items-start gap-2 ${
            isLight ? 'bg-amber-50 border-amber-200 text-stone-700' : 'bg-[#121212] border-stone-800 text-stone-400'
          }`}>
            <Sparkles className="w-4 h-4 text-[#C9A84C] shrink-0 mt-0.5" />
            <span>
              ¿Quieres que el aroma sea el de tu test? Hazlo primero y luego pulsa “Usar mi test”.
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
};

const SummaryRow: React.FC<{ label: string; value: string; isLight: boolean }> = ({
  label,
  value,
  isLight
}) => (
  <div className="flex items-center justify-between gap-3">
    <span className={isLight ? 'text-stone-600' : 'text-stone-400'}>{label}</span>
    <span className={`font-semibold text-right ${isLight ? 'text-[#09090b]' : 'text-stone-200'}`}>{value}</span>
  </div>
);

/** Frasco vectorial que cambia con la forma, el color y la tapa elegidos. */
const BottlePreview: React.FC<{
  shapeId: string;
  color?: { id: string; swatch?: string };
  cap?: { id: string; swatch?: string };
  assets?: AtelierAssets;
  isLight: boolean;
}> = ({ shapeId, color, cap, assets, isLight }) => {
  const glass = color?.swatch || '#e8e8e8';
  const capFill = cap?.swatch || '#c9a84c';
  const glassOpacity = color?.id === 'cristal' ? 0.35 : 0.8;
  const stroke = isLight ? '#a8a29e' : '#d6d3d1';

  const shapeImage = assets?.shapeImages?.[shapeId];
  const colorImage = assets?.colorImages?.[color?.id || ''];
  const capImage = assets?.capImages?.[cap?.id || ''];
  const baseImage = shapeImage || colorImage || '';
  const colorFilter = getColorFilter(color?.id);

  return (
    <div
      className={`relative rounded-2xl border flex items-center justify-center h-56 overflow-hidden ${
        isLight
          ? 'bg-gradient-to-b from-amber-50 to-stone-100 border-stone-200'
          : 'bg-gradient-to-b from-[#171717] to-black border-stone-800'
      }`}
    >
      {baseImage ? (
        <div className="relative h-full w-full flex items-center justify-center p-4">
          <img
            src={baseImage}
            alt="Vista previa del frasco"
            className="max-h-44 w-auto max-w-full object-contain drop-shadow-xl transition-all duration-300"
            style={shapeImage ? { filter: colorFilter } : undefined}
          />
          {capImage && (
            <img
              src={capImage}
              alt="Tapa"
              className="absolute top-2 left-1/2 -translate-x-1/2 h-14 w-auto max-w-[45%] object-contain drop-shadow-md"
            />
          )}
        </div>
      ) : (
        <svg viewBox="0 0 160 220" className="h-full w-auto drop-shadow-xl" role="img" aria-label="Vista previa del frasco">
          <defs>
            <linearGradient id={`glass-${shapeId}-${color?.id || 'x'}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
              <stop offset="45%" stopColor={glass} stopOpacity={glassOpacity} />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.22" />
            </linearGradient>
            <linearGradient id={`cap-${cap?.id || 'x'}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.5" />
              <stop offset="40%" stopColor={capFill} stopOpacity="0.95" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.35" />
            </linearGradient>
          </defs>

          {/* Tapa */}
          <rect x="66" y="18" width="28" height="26" rx="6" fill={`url(#cap-${cap?.id || 'x'})`} stroke={stroke} strokeWidth="1" />
          <rect x="72" y="42" width="16" height="10" rx="2" fill={capFill} opacity="0.85" />

          {/* Cuerpo según la forma */}
          {shapeId === 'cuadrado' && (
            <rect x="38" y="52" width="84" height="140" rx="8" fill={`url(#glass-${shapeId}-${color?.id || 'x'})`} stroke={stroke} strokeWidth="1.5" />
          )}
          {shapeId === 'ovalado' && (
            <ellipse cx="80" cy="124" rx="45" ry="68" fill={`url(#glass-${shapeId}-${color?.id || 'x'})`} stroke={stroke} strokeWidth="1.5" />
          )}
          {shapeId === 'gota' && (
            <path
              d="M80 52 C80 52 38 104 38 140 C38 172 57 192 80 192 C103 192 122 172 122 140 C122 104 80 52 80 52 Z"
              fill={`url(#glass-${shapeId}-${color?.id || 'x'})`}
              stroke={stroke}
              strokeWidth="1.5"
            />
          )}
          {shapeId === 'botella' && (
            <>
              <rect x="68" y="52" width="24" height="24" rx="4" fill={glass} opacity="0.55" stroke={stroke} strokeWidth="1" />
              <rect x="44" y="74" width="72" height="118" rx="14" fill={`url(#glass-${shapeId}-${color?.id || 'x'})`} stroke={stroke} strokeWidth="1.5" />
            </>
          )}
          {shapeId !== 'cuadrado' && shapeId !== 'ovalado' && shapeId !== 'gota' && shapeId !== 'botella' && (
            <rect x="48" y="52" width="64" height="140" rx="16" fill={`url(#glass-${shapeId}-${color?.id || 'x'})`} stroke={stroke} strokeWidth="1.5" />
          )}

          {/* Etiqueta */}
          <rect x="56" y="118" width="48" height="34" rx="6" fill="#111111" opacity="0.82" />
          <text
            x="80"
            y="135"
            textAnchor="middle"
            fontFamily="Georgia, serif"
            fontSize="9"
            fontWeight="bold"
            fill="#F0D080"
            letterSpacing="1"
          >
            FRAGANZA
          </text>
          <text
            x="80"
            y="145"
            textAnchor="middle"
            fontFamily="Helvetica, Arial, sans-serif"
            fontSize="5"
            fill="#F0D080"
            opacity="0.85"
            letterSpacing="1.5"
          >
            ALTA PERFUMERÍA
          </text>

          {/* Reflejo */}
          <path d="M58 66 Q52 120 58 176" fill="none" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="3" strokeLinecap="round" />
        </svg>
      )}
      {!baseImage && capImage && (
        <img
          src={capImage}
          alt="Tapa"
          className="absolute top-2 left-1/2 -translate-x-1/2 h-14 w-auto max-w-[45%] object-contain drop-shadow-md"
        />
      )}
    </div>
  );
};

/** Filtro de color aplicado a la foto del frasco según el acabado elegido. */
function getColorFilter(colorId?: string): string {
  switch (colorId) {
    case 'ambar':
      return 'sepia(0.55) saturate(1.7) hue-rotate(-12deg) brightness(0.98)';
    case 'negro':
      return 'brightness(0.42) contrast(1.15) saturate(0.85)';
    case 'dorado':
      return 'sepia(0.85) saturate(2.1) hue-rotate(-8deg) brightness(1.05)';
    case 'rosado':
      return 'hue-rotate(305deg) saturate(1.25) brightness(1.05)';
    default:
      return 'none';
  }
}

/** Convierte un archivo local en data URL para guardarlo en Supabase. */
function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
