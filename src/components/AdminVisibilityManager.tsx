import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Eye,
  EyeOff,
  Layers,
  Package,
  RefreshCw,
  Search,
  Sparkles
} from 'lucide-react';
import { CatalogFragrance } from '../data/fraganzaCatalog';
import { getFamilyLabel } from '../utils/familyLabels';
import { getCustomizedCatalog } from '../services/catalogStore';
import {
  getSectionVisibility,
  isSectionVisible,
  loadAppSettings,
  saveCatalogEntryMeta,
  saveSectionVisibility,
  VisibilityKey
} from '../services/appSettingsStore';

interface SectionGroup {
  title: string;
  description: string;
  items: Array<{ id: VisibilityKey; label: string }>;
}

const SECTION_GROUPS: SectionGroup[] = [
  {
    title: 'Líneas principales',
    description: 'Si apagas una línea, los clientes dejan de verla en la navegación. Tú la sigues viendo.',
    items: [
      { id: 'perfumes', label: 'Perfumes' },
      { id: 'brands', label: 'Casas & Marcas' },
      { id: 'diffusers', label: 'Difusores' },
      { id: 'essences', label: 'Esencias de humidificadores' },
      { id: 'ambients', label: 'Ambientadores' },
      { id: 'special', label: 'Líneas especiales' }
    ]
  },
  {
    title: 'Perfumes · Inspiraciones',
    description: 'Pestañas internas del área de inspiraciones (incluye el test inteligente).',
    items: [
      { id: 'quiz', label: 'Test Inteligente' },
      { id: 'search', label: 'Buscador por Notas' },
      { id: 'families', label: 'Familias Olfativas' },
      { id: 'catalog', label: 'Catálogo de Inspiraciones' },
      { id: 'atelier', label: 'Arma tu perfume' }
    ]
  },
  {
    title: 'Perfumes · Originales',
    description: 'Área de originales. Los clientes solo ven el catálogo de originales activos.',
    items: [{ id: 'originals', label: 'Originales' }]
  }
];

function ToggleSwitch({
  checked,
  onChange,
  label,
  disabled = false
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors disabled:opacity-50 disabled:cursor-wait ${
        checked
          ? 'bg-emerald-500/90 border-emerald-400'
          : 'bg-stone-800 border-stone-700'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export const AdminVisibilityManager: React.FC = () => {
  const [visibility, setVisibility] = useState<Record<string, boolean>>(() => getSectionVisibility());
  const [catalog, setCatalog] = useState<CatalogFragrance[]>(() =>
    getCustomizedCatalog({ includeInactive: true })
  );
  const [query, setQuery] = useState('');
  const [areaFilter, setAreaFilter] = useState<'todos' | 'inspiracion' | 'original' | 'ambos'>('todos');
  const [availabilityFilter, setAvailabilityFilter] = useState<'todos' | 'disponible' | 'agotado'>('todos');
  const [status, setStatus] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isReady, setIsReady] = useState(false);

  const refreshCatalog = () => {
    setCatalog(getCustomizedCatalog({ includeInactive: true }));
  };

  useEffect(() => {
    let mounted = true;
    loadAppSettings().then(() => {
      if (!mounted) return;
      setVisibility(getSectionVisibility());
      setIsReady(true);
      refreshCatalog();
    });
    const onCatalogUpdate = () => refreshCatalog();
    const onSettingsUpdate = () => setVisibility(getSectionVisibility());
    window.addEventListener('fraganza_catalog_updated', onCatalogUpdate);
    window.addEventListener('fraganza_app_settings_updated', onSettingsUpdate);
    return () => {
      mounted = false;
      window.removeEventListener('fraganza_catalog_updated', onCatalogUpdate);
      window.removeEventListener('fraganza_app_settings_updated', onSettingsUpdate);
    };
  }, []);

  const flash = (ok: boolean, message: string) => {
    setStatus({ type: ok ? 'ok' : 'error', text: message });
    window.setTimeout(() => setStatus(null), 3200);
  };

  const handleToggle = async (key: VisibilityKey, label: string) => {
    // Se calcula sobre la copia persistida (no sobre el estado visual) para
    // evitar inversiones si la nube aún estaba cargando.
    const next = !isSectionVisible(key);
    setVisibility((prev) => ({ ...prev, [key]: next }));
    const ok = await saveSectionVisibility({ [key]: next });
    flash(ok, ok ? `${label}: ${next ? 'visible para clientes' : 'oculto para clientes'}` : 'No se pudo guardar en Supabase.');
  };

  const handleMeta = async (
    fragrance: CatalogFragrance,
    patch: { area?: 'inspiracion' | 'original' | 'ambos'; available?: boolean }
  ) => {
    setCatalog((prev) =>
      prev.map((item) =>
        item.code === fragrance.code
          ? { ...item, area: patch.area ?? item.area, isActive: patch.available ?? item.isActive }
          : item
      )
    );
    const ok = await saveCatalogEntryMeta(fragrance.code, patch);
    if (ok) {
      window.dispatchEvent(new CustomEvent('fraganza_catalog_updated', { detail: { code: fragrance.code } }));
    }
    const labels: string[] = [];
    if (patch.area) {
      labels.push(
        patch.area === 'original'
          ? 'Original'
          : patch.area === 'ambos'
          ? 'Inspiración y Original'
          : 'Inspiración'
      );
    }
    if (patch.available !== undefined) labels.push(patch.available ? 'Disponible' : 'Agotado / oculto');
    flash(ok, ok ? `${fragrance.name}: ${labels.join(' · ')}` : 'No se pudo guardar el cambio en Supabase.');
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadAppSettings();
    setVisibility(getSectionVisibility());
    refreshCatalog();
    setIsRefreshing(false);
    flash(true, 'Ajustes actualizados.');
  };

  const stats = useMemo(() => {
    const total = catalog.length;
    const inspiraciones = catalog.filter((f) => f.area === 'inspiracion' || f.area === 'ambos').length;
    const originales = catalog.filter((f) => f.area === 'original' || f.area === 'ambos').length;
    const ambos = catalog.filter((f) => f.area === 'ambos').length;
    const agotados = catalog.filter((f) => f.isActive === false).length;
    return { total, inspiraciones, originales, ambos, agotados };
  }, [catalog]);

  const filteredCatalog = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((f) => {
      if (areaFilter === 'inspiracion' && f.area !== 'inspiracion' && f.area !== 'ambos') return false;
      if (areaFilter === 'original' && f.area !== 'original' && f.area !== 'ambos') return false;
      if (areaFilter === 'ambos' && f.area !== 'ambos') return false;
      if (availabilityFilter === 'disponible' && f.isActive === false) return false;
      if (availabilityFilter === 'agotado' && f.isActive !== false) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.brand.toLowerCase().includes(q) ||
        f.code.toLowerCase().includes(q)
      );
    });
  }, [catalog, query, areaFilter, availabilityFilter]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div className="p-4 rounded-2xl bg-[#141414] border border-[#C9A84C]/30 space-y-1">
        <h4 className="text-sm font-bold text-stone-100 flex items-center gap-2">
          <Eye className="w-4 h-4 text-[#F0D080]" />
          <span>Rubros, pestañas y disponibilidad</span>
        </h4>
        <p className="text-xs text-stone-400 leading-relaxed">
          Activa o desactiva rubros completos y pestañas internas. Los clientes no verán lo que apagues;
          tú sí lo sigues viendo, marcado como oculto. Todo se guarda en Supabase y se comparte entre dispositivos.
        </p>
      </div>

      {status && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
            status.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/40 text-rose-300'
          }`}
        >
          {status.type === 'ok' ? <Check className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{status.text}</span>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          <span className="px-2.5 py-1 rounded-full border border-stone-700 bg-stone-900 text-stone-300">
            {stats.total} perfumes
          </span>
          <span className="px-2.5 py-1 rounded-full border border-[#C9A84C]/40 bg-[#C9A84C]/10 text-[#F0D080]">
            {stats.inspiraciones} inspiraciones
          </span>
          <span className="px-2.5 py-1 rounded-full border border-sky-500/40 bg-sky-500/10 text-sky-300">
            {stats.originales} originales
          </span>
          <span className="px-2.5 py-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 text-emerald-300">
            {stats.ambos} en ambas
          </span>
          <span className="px-2.5 py-1 rounded-full border border-rose-500/40 bg-rose-500/10 text-rose-300">
            {stats.agotados} agotados/ocultos
          </span>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          className="px-3 py-1.5 rounded-xl border border-stone-700 bg-stone-900 hover:bg-stone-800 text-stone-300 text-xs font-bold flex items-center gap-1.5 transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>Recargar ajustes</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {SECTION_GROUPS.map((group) => (
          <section key={group.title} className="rounded-2xl border border-stone-800 bg-[#121212] p-4 space-y-3">
            <div>
              <h5 className="text-xs font-bold text-[#F0D080] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                {group.title}
              </h5>
              <p className="text-[11px] text-stone-500 mt-1 leading-relaxed">{group.description}</p>
            </div>
            <div className="space-y-2">
              {group.items.map((item) => {
                const checked = visibility[item.id] !== false;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-stone-800 bg-black/30 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-stone-200 break-words">{item.label}</p>
                      <p className={`text-[10px] font-bold ${checked ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {checked ? 'Visible para clientes' : 'Oculto para clientes'}
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={checked}
                      onChange={() => handleToggle(item.id, item.label)}
                      label={item.label}
                      disabled={!isReady}
                    />
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <section className="rounded-2xl border border-stone-800 bg-[#121212] p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h5 className="text-sm font-bold text-stone-100 flex items-center gap-2">
              <Package className="w-4 h-4 text-[#F0D080]" />
              <span>Perfumes: área y stock</span>
            </h5>
            <p className="text-[11px] text-stone-500 mt-1">
              Marca si cada perfume es Inspiración, Original o Ambas, y si está disponible para clientes.
            </p>
          </div>
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nombre, marca o código..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-black/60 border border-stone-700 text-xs text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-[#C9A84C]"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'todos', label: 'Todas' },
              { id: 'inspiracion', label: 'Inspiraciones' },
              { id: 'original', label: 'Originales' },
              { id: 'ambos', label: 'En ambas' }
            ] as const
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setAreaFilter(option.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                areaFilter === option.id
                  ? 'bg-[#C9A84C] text-stone-950 border-[#C9A84C]'
                  : 'bg-stone-900 text-stone-400 border-stone-700 hover:text-stone-200'
              }`}
            >
              {option.label}
            </button>
          ))}
          <span className="w-px bg-stone-800 mx-1" />
          {(
            [
              { id: 'todos', label: 'Todo el stock' },
              { id: 'disponible', label: 'Disponibles' },
              { id: 'agotado', label: 'Agotados / ocultos' }
            ] as const
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setAvailabilityFilter(option.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                availabilityFilter === option.id
                  ? 'bg-stone-200 text-stone-950 border-stone-200'
                  : 'bg-stone-900 text-stone-400 border-stone-700 hover:text-stone-200'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="max-h-[30rem] overflow-y-auto rounded-xl border border-stone-800 divide-y divide-stone-800/70">
          {filteredCatalog.length === 0 ? (
            <div className="p-6 text-center text-xs text-stone-500">
              No hay perfumes que coincidan con la búsqueda.
            </div>
          ) : (
            filteredCatalog.map((fragrance) => {
              const isOriginal = fragrance.area === 'original';
              const isInspiration = fragrance.area === 'inspiracion';
              const isBoth = fragrance.area === 'ambos';
              const isAvailable = fragrance.isActive !== false;
              return (
                <div
                  key={fragrance.code}
                  className="flex flex-col md:flex-row md:items-center gap-3 p-3 bg-black/20 hover:bg-black/40 transition"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border border-amber-400/40 bg-amber-500/15 text-[#F0D080]">
                        {fragrance.code}
                      </span>
                      <span className="text-xs font-bold text-stone-100 truncate">{fragrance.name}</span>
                      {!isAvailable && (
                        <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/40">
                          Oculto
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-stone-500 truncate mt-0.5">
                      {fragrance.brand} · {fragrance.gender} · {getFamilyLabel(fragrance.family)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="inline-flex rounded-lg border border-stone-700 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => handleMeta(fragrance, { area: 'inspiracion' })}
                        className={`px-2.5 py-1.5 text-[10px] font-bold transition ${
                          isInspiration
                            ? 'bg-[#C9A84C] text-stone-950'
                            : 'bg-stone-900 text-stone-400 hover:text-stone-200'
                        }`}
                      >
                        Inspiración
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMeta(fragrance, { area: 'ambos' })}
                        className={`px-2.5 py-1.5 text-[10px] font-bold transition border-l border-stone-700 ${
                          isBoth
                            ? 'bg-emerald-500 text-stone-950'
                            : 'bg-stone-900 text-stone-400 hover:text-stone-200'
                        }`}
                        title="Mostrar en Inspiraciones y en Originales"
                      >
                        Ambas
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMeta(fragrance, { area: 'original' })}
                        className={`px-2.5 py-1.5 text-[10px] font-bold transition border-l border-stone-700 ${
                          isOriginal
                            ? 'bg-sky-500 text-stone-950'
                            : 'bg-stone-900 text-stone-400 hover:text-stone-200'
                        }`}
                      >
                        Original
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleMeta(fragrance, { available: !isAvailable })}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[10px] font-bold transition ${
                        isAvailable
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                          : 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                      }`}
                      title={isAvailable ? 'Ocultar para clientes (agotado)' : 'Volver a mostrar a clientes'}
                    >
                      {isAvailable ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{isAvailable ? 'Disponible' : 'Agotado'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <p className="text-[11px] text-stone-500 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#C9A84C]" />
          Los perfumes agotados se ocultan a los clientes, pero el administrador los sigue viendo en todas las vistas.
        </p>
      </section>
    </div>
  );
};
