import React, { useMemo, useState } from 'react';
import {
  AtelierLineId,
  AROMA_OPTIONS,
  AromaOption,
  formatPrice,
  getAtelierLine
} from '../data/atelierConfig';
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
  Copy
} from 'lucide-react';

interface AtelierBuilderProps {
  line?: AtelierLineId;
  theme?: 'light' | 'dark';
  onGoToQuiz?: () => void;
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
  onGoToQuiz
}) => {
  const isLight =
    theme === 'light' ||
    (typeof document !== 'undefined' && document.documentElement.classList.contains('theme-light'));
  const config = getAtelierLine(line);
  const quizResult = useMemo(readLastQuizResult, []);

  const [aroma, setAroma] = useState<AromaOption | null>(null);
  const [aromaQuery, setAromaQuery] = useState('');
  const [shapeId, setShapeId] = useState(config.shapes[0]?.id || '');
  const [colorId, setColorId] = useState(config.colors[0]?.id || '');
  const [intensityId, setIntensityId] = useState(config.intensities[0]?.id || '');
  const [capacityId, setCapacityId] = useState(config.capacities[0]?.id || '');
  const [copied, setCopied] = useState(false);

  const shape = config.shapes.find((item) => item.id === shapeId);
  const color = config.colors.find((item) => item.id === colorId);
  const intensity = config.intensities.find((item) => item.id === intensityId);
  const capacity = config.capacities.find((item) => item.id === capacityId) || config.capacities[0];

  const filteredAromas = useMemo(() => {
    const query = aromaQuery.trim().toLowerCase();
    if (!query) return AROMA_OPTIONS.slice(0, 12);
    return AROMA_OPTIONS.filter((item) => {
      const haystack = `${item.label} ${item.family} ${item.notes.join(' ')}`.toLowerCase();
      return haystack.includes(query);
    }).slice(0, 24);
  }, [aromaQuery]);

  const total =
    (capacity?.price || 0) +
    (shape?.extra || 0) +
    (color?.extra || 0) +
    (intensity?.extra || 0);

  const useQuizResult = () => {
    if (!quizResult) {
      onGoToQuiz?.();
      return;
    }
    const family = quizResult.family || quizResult.mainCategory || '';
    const match =
      AROMA_OPTIONS.find((item) => item.label.toLowerCase() === family.toLowerCase()) ||
      AROMA_OPTIONS.find((item) => item.family.toLowerCase() === (quizResult.mainCategory || '').toLowerCase()) ||
      AROMA_OPTIONS[0];
    if (match) setAroma(match);
  };

  const orderSummary = [
    config.title,
    aroma ? `Aroma: ${aroma.label}` : 'Aroma: por elegir',
    shape ? `Forma: ${shape.label}` : '',
    color ? `Color: ${color.label}` : '',
    intensity ? `Intensidad: ${intensity.label}` : '',
    capacity ? `Cantidad: ${capacity.label}` : '',
    `Total: ${formatPrice(total)}`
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-5">
          {/* AROMA */}
          <section className={`p-5 sm:p-6 rounded-3xl border space-y-4 ${cardClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className={labelClass}>1. Aroma</span>
                <p className={`text-xs ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
                  Elige un acorde o usa el resultado de tu Test Inteligente.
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
                <button
                  type="button"
                  onClick={() => setAroma(null)}
                  className={`text-[11px] underline ${isLight ? 'text-stone-500' : 'text-stone-400'}`}
                >
                  Cambiar aroma
                </button>
              </div>
            )}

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
                </button>
              ))}
              {filteredAromas.length === 0 && (
                <p className={`text-xs italic ${isLight ? 'text-stone-500' : 'text-stone-500'}`}>
                  No encontramos ese aroma. Prueba con otra palabra.
                </p>
              )}
            </div>
          </section>

          {/* ENVASE */}
          {config.allowsContainer && (
            <section className={`p-5 sm:p-6 rounded-3xl border space-y-4 ${cardClass}`}>
              <span className={labelClass}>2. Envase</span>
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
                            + {formatPrice(item.extra)}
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
                            + {formatPrice(item.extra)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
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
                        + {formatPrice(item.extra)}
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
                  <span className="block text-[11px] font-normal opacity-90">{formatPrice(item.price)}</span>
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
              {intensity && <SummaryRow label="Intensidad" value={intensity.label} isLight={isLight} />}
              <SummaryRow label="Cantidad" value={capacity?.label || '—'} isLight={isLight} />
            </div>

            <div className={`mt-4 pt-3 border-t space-y-1.5 ${isLight ? 'border-stone-200' : 'border-stone-800'}`}>
              {capacity && <SummaryRow label="Base" value={formatPrice(capacity.price)} isLight={isLight} />}
              {shape && shape.extra > 0 && (
                <SummaryRow label={`Forma ${shape.label}`} value={`+ ${formatPrice(shape.extra)}`} isLight={isLight} />
              )}
              {color && color.extra > 0 && (
                <SummaryRow label={`Color ${color.label}`} value={`+ ${formatPrice(color.extra)}`} isLight={isLight} />
              )}
              {intensity && intensity.extra > 0 && (
                <SummaryRow
                  label={`Intensidad ${intensity.label}`}
                  value={`+ ${formatPrice(intensity.extra)}`}
                  isLight={isLight}
                />
              )}
            </div>

            <div className={`mt-4 pt-3 border-t flex items-end justify-between ${isLight ? 'border-stone-200' : 'border-stone-800'}`}>
              <span className={`text-xs font-bold uppercase tracking-wider ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
                Total
              </span>
              <span className={`text-2xl font-extrabold ${isLight ? 'text-[#926615]' : 'text-[#F0D080]'}`}>
                {formatPrice(total)}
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
