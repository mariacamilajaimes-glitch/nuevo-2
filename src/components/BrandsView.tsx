import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Camera,
  Check,
  EyeOff,
  Link2,
  Pencil,
  Search,
  Sparkles,
  Trash2
} from 'lucide-react';
import { CatalogFragrance } from '../data/fraganzaCatalog';
import { getCustomizedCatalog } from '../services/catalogStore';
import {
  getBrandLogo,
  loadAppSettings,
  saveBrandLogo
} from '../services/appSettingsStore';
import { BRAND_CONFIGS } from '../data/fragranceVisuals';
import { getDefaultBrandLogo } from '../data/brandLogos';
import { includesNormalized } from '../utils/textNormalize';

interface BrandsViewProps {
  theme?: 'light' | 'dark';
  isAdmin?: boolean;
  onOpenCatalog: (brand: string) => void;
}

interface BrandGroup {
  brand: string;
  total: number;
  inspiraciones: number;
  originales: number;
  disponibles: number;
}

function buildBrandGroups(catalog: CatalogFragrance[]): BrandGroup[] {
  const map = new Map<string, BrandGroup>();
  for (const fragrance of catalog) {
    const brand = (fragrance.brand || '').trim();
    if (!brand) continue;
    let group = map.get(brand);
    if (!group) {
      group = { brand, total: 0, inspiraciones: 0, originales: 0, disponibles: 0 };
      map.set(brand, group);
    }
    const area = fragrance.area || 'inspiracion';
    group.total += 1;
    if (area === 'inspiracion' || area === 'ambos') group.inspiraciones += 1;
    if (area === 'original' || area === 'ambos') group.originales += 1;
    if (fragrance.isActive !== false) group.disponibles += 1;
  }
  return Array.from(map.values());
}

function compressLogo(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        try {
          const max = 320;
          let width = img.naturalWidth || img.width;
          let height = img.naturalHeight || img.height;
          if (width <= 0 || height <= 0) {
            resolve(src);
            return;
          }
          if (width > max || height > max) {
            const ratio = Math.min(max / width, max / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(src);
            return;
          }
          // Fondo blanco para que los logos con transparencia se vean bien
          // sobre la tarjeta clara y no se conviertan en negro al comprimir.
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        } catch {
          resolve(src);
        }
      };
      img.onerror = () => resolve(src);
      img.src = src;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

const BrandWordmark: React.FC<{ brand: string; logo?: string }> = ({ brand, logo }) => {
  if (logo) {
    return (
      <img
        src={logo}
        alt={`Logo de ${brand}`}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="max-h-20 w-auto max-w-full object-contain"
      />
    );
  }

  const cfg = BRAND_CONFIGS[brand];
  if (cfg) {
    return (
      <span
        className={`${cfg.fontClass} text-center leading-tight break-words`}
        style={{ color: cfg.textColor }}
      >
        {cfg.label}
      </span>
    );
  }

  const label = brand.toUpperCase();
  return (
    <span className="font-serif-luxury tracking-[0.18em] font-bold text-[#3f2d1a] text-center leading-tight break-words">
      {label}
    </span>
  );
};

export const BrandsView: React.FC<BrandsViewProps> = ({
  theme = 'dark',
  isAdmin = false,
  onOpenCatalog
}) => {
  const isLight =
    theme === 'light' ||
    (typeof document !== 'undefined' && document.documentElement.classList.contains('theme-light'));

  const [catalog, setCatalog] = useState<CatalogFragrance[]>(() =>
    getCustomizedCatalog({ includeInactive: isAdmin })
  );
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<'count' | 'az'>('count');
  const [logoVersion, setLogoVersion] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [uploadTarget, setUploadTarget] = useState<string | null>(null);
  const [uploadingBrand, setUploadingBrand] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const refresh = () => {
      setCatalog(getCustomizedCatalog({ includeInactive: isAdmin }));
    };
    refresh();
    window.addEventListener('fraganza_catalog_updated', refresh);
    return () => window.removeEventListener('fraganza_catalog_updated', refresh);
  }, [isAdmin]);

  useEffect(() => {
    let mounted = true;
    loadAppSettings()
      .then(() => {
        if (mounted) setLogoVersion((v) => v + 1);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const groups = useMemo(() => buildBrandGroups(catalog), [catalog]);

  const filteredGroups = useMemo(() => {
    const q = query.trim();
    const list = q
      ? groups.filter((group) => includesNormalized(group.brand, q))
      : [...groups];

    if (sortMode === 'az') {
      list.sort((a, b) => a.brand.localeCompare(b.brand, 'es'));
    } else {
      list.sort(
        (a, b) => b.total - a.total || a.brand.localeCompare(b.brand, 'es')
      );
    }
    return list;
  }, [groups, query, sortMode]);

  const summary = useMemo(() => {
    const totalBrands = groups.length;
    const totalPerfumes = groups.reduce((sum, group) => sum + group.total, 0);
    return { totalBrands, totalPerfumes };
  }, [groups]);

  const flash = (message: string) => {
    setStatus(message);
    window.setTimeout(() => setStatus(null), 3200);
  };

  const handlePickLogo = (brand: string) => {
    setUploadTarget(brand);
    fileInputRef.current?.click();
  };

  const handleLogoFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    const target = uploadTarget;
    event.target.value = '';
    setUploadTarget(null);
    if (!file || !target) return;

    setUploadingBrand(target);
    try {
      const dataUrl = await compressLogo(file);
      if (!dataUrl) {
        flash('No se pudo leer la imagen. Intenta con otro archivo.');
        return;
      }
      const ok = await saveBrandLogo(target, dataUrl);
      if (ok) {
        setLogoVersion((v) => v + 1);
        flash(`Logo de ${target} guardado.`);
      } else {
        flash('No se pudo guardar el logo en Supabase.');
      }
    } finally {
      setUploadingBrand(null);
    }
  };

  const handleRemoveLogo = async (brand: string) => {
    if (!confirm(`¿Quitar el logo guardado de ${brand}?`)) return;
    const ok = await saveBrandLogo(brand, '');
    if (ok) {
      setLogoVersion((v) => v + 1);
      flash(`Logo de ${brand} eliminado.`);
    } else {
      flash('No se pudo eliminar el logo en Supabase.');
    }
  };

  // Permite pegar la dirección de una imagen ya alojada en internet.
  const handleLogoUrl = async (brand: string) => {
    const entered = window.prompt(
      `Pega la URL del logo de ${brand} (debe empezar por http:// o https://)`,
      getBrandLogo(brand)?.startsWith('http') ? getBrandLogo(brand) : ''
    );
    if (entered === null) return;
    const url = entered.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) {
      flash('La dirección debe empezar por http:// o https://');
      return;
    }
    const ok = await saveBrandLogo(brand, url);
    if (ok) {
      setLogoVersion((v) => v + 1);
      flash(`Logo de ${brand} actualizado desde la URL.`);
    } else {
      flash('No se pudo guardar el logo en Supabase.');
    }
  };

  return (
    <section className="space-y-8">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleLogoFile}
      />

      {/* Encabezado */}
      <div
        className={`rounded-3xl border p-6 sm:p-8 ${
          isLight
            ? 'bg-gradient-to-br from-amber-50 via-white to-stone-100 border-stone-200'
            : 'bg-gradient-to-br from-[#141414] via-[#0f0f0f] to-black border-[#C9A84C]/30'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <span
              className={`text-[11px] uppercase tracking-[0.25em] font-bold flex items-center gap-2 ${
                isLight ? 'text-[#926615]' : 'text-[#F0D080]'
              }`}
            >
              <Building2 className="w-4 h-4" />
              Directorio de casas
            </span>
            <h1
              className={`text-3xl sm:text-4xl font-bold font-serif-luxury mt-2 ${
                isLight ? 'text-[#09090b]' : 'text-stone-100'
              }`}
            >
              Casas & Marcas
            </h1>
            <p className={`text-sm mt-2 ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
              Todas las casas de perfumería presentes en el catálogo, con su logo y el
              número de perfumes disponibles.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <div
              className={`px-4 py-2.5 rounded-2xl border text-center ${
                isLight
                  ? 'bg-white border-stone-200 text-stone-800'
                  : 'bg-black/50 border-stone-800 text-stone-200'
              }`}
            >
              <span className="block text-2xl font-bold font-mono leading-none">
                {summary.totalBrands}
              </span>
              <span className="text-[10px] uppercase tracking-wider opacity-70">Casas</span>
            </div>
            <div
              className={`px-4 py-2.5 rounded-2xl border text-center ${
                isLight
                  ? 'bg-white border-stone-200 text-stone-800'
                  : 'bg-black/50 border-stone-800 text-stone-200'
              }`}
            >
              <span className="block text-2xl font-bold font-mono leading-none">
                {summary.totalPerfumes}
              </span>
              <span className="text-[10px] uppercase tracking-wider opacity-70">Perfumes</span>
            </div>
          </div>
        </div>
      </div>

      {/* Buscador y orden */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-96">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-500" />
          <input
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar una casa o marca..."
            className={`w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm focus:outline-none ${
              isLight
                ? 'bg-white border-stone-200 text-stone-900 placeholder:text-stone-400 focus:border-amber-500'
                : 'bg-[#121212] border-stone-800 text-stone-100 placeholder:text-stone-500 focus:border-[#C9A84C]'
            }`}
          />
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSortMode('count')}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
              sortMode === 'count'
                ? 'bg-[#C9A84C] text-stone-950 border-[#C9A84C]'
                : isLight
                ? 'bg-white text-stone-500 border-stone-200 hover:text-stone-900'
                : 'bg-stone-900 text-stone-400 border-stone-700 hover:text-stone-200'
            }`}
          >
            Más perfumes
          </button>
          <button
            type="button"
            onClick={() => setSortMode('az')}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
              sortMode === 'az'
                ? 'bg-[#C9A84C] text-stone-950 border-[#C9A84C]'
                : isLight
                ? 'bg-white text-stone-500 border-stone-200 hover:text-stone-900'
                : 'bg-stone-900 text-stone-400 border-stone-700 hover:text-stone-200'
            }`}
          >
            A – Z
          </button>
        </div>
      </div>

      {status && (
        <div className="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold bg-emerald-500/10 border-emerald-500/40 text-emerald-300">
          <Check className="w-4 h-4" />
          <span>{status}</span>
        </div>
      )}

      {isAdmin && (
        <p className={`text-[11px] flex items-center gap-1.5 ${isLight ? 'text-stone-500' : 'text-stone-500'}`}>
          <Sparkles className="w-3.5 h-3.5 text-[#C9A84C]" />
          Haz clic sobre el logo (o usa la cámara) para subirlo o cambiarlo. También puedes pegar la URL de una imagen. Se guarda en Supabase y se ve en todos los dispositivos.
        </p>
      )}

      {filteredGroups.length === 0 ? (
        <div
          className={`rounded-3xl border p-12 text-center ${
            isLight ? 'bg-white border-stone-200' : 'bg-[#0e0e0e] border-stone-800'
          }`}
        >
          <Building2 className="w-12 h-12 mx-auto text-stone-500/40" />
          <p className={`mt-3 text-sm font-semibold ${isLight ? 'text-stone-700' : 'text-stone-300'}`}>
            No hay casas que coincidan con la búsqueda.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredGroups.map((group) => {
            const storedLogo = logoVersion >= 0 ? getBrandLogo(group.brand) : undefined;
            const logo = storedLogo || getDefaultBrandLogo(group.brand);
            const isUploading = uploadingBrand === group.brand;
            return (
              <article
                key={group.brand}
                className={`group rounded-3xl border overflow-hidden transition-all shadow-sm hover:shadow-xl ${
                  isLight
                    ? 'bg-white border-stone-200 hover:border-amber-400'
                    : 'bg-[#0e0e0e] border-stone-800 hover:border-[#C9A84C]/40'
                }`}
              >
                <div className="relative h-32 bg-[#fffdf7] flex items-center justify-center px-5 py-4">
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => handlePickLogo(group.brand)}
                      title={`Cambiar el logo de ${group.brand}`}
                      aria-label={`Cambiar el logo de ${group.brand}`}
                      className="group/logo w-full h-full flex items-center justify-center px-2 py-1 rounded-2xl border border-transparent hover:border-amber-300 hover:bg-amber-50/60 transition cursor-pointer"
                    >
                      <BrandWordmark brand={group.brand} logo={logo} />
                      <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/95 border border-stone-200 text-[10px] font-bold text-stone-600 opacity-0 group-hover/logo:opacity-100 transition">
                        <Pencil className="w-3 h-3" />
                        Editar logo
                      </span>
                    </button>
                  ) : (
                    <BrandWordmark brand={group.brand} logo={logo} />
                  )}

                  {isAdmin && (
                    <div className="absolute top-2 right-2 flex items-center gap-1">
                      {storedLogo && (
                        <button
                          type="button"
                          onClick={() => handleRemoveLogo(group.brand)}
                          title="Quitar logo"
                          aria-label={`Quitar logo de ${group.brand}`}
                          className="p-1.5 rounded-lg bg-white/90 text-rose-600 border border-stone-200 hover:bg-rose-50 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleLogoUrl(group.brand)}
                        title="Usar una URL de logo"
                        aria-label={`Usar URL del logo de ${group.brand}`}
                        className="p-1.5 rounded-lg bg-white/90 text-stone-700 border border-stone-200 hover:bg-amber-50 transition"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePickLogo(group.brand)}
                        disabled={isUploading}
                        title="Subir logo de la casa"
                        aria-label={`Subir logo de ${group.brand}`}
                        className="p-1.5 rounded-lg bg-white/90 text-stone-700 border border-stone-200 hover:bg-amber-50 transition disabled:opacity-50"
                      >
                        <Camera className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {isUploading && (
                    <div className="absolute inset-0 bg-white/80 flex items-center justify-center text-[11px] font-bold text-stone-700">
                      Guardando logo…
                    </div>
                  )}
                </div>

                <div className="p-4 space-y-3">
                  <div>
                    <h3
                      className={`text-base font-bold font-serif-luxury break-words ${
                        isLight ? 'text-[#09090b]' : 'text-stone-100'
                      }`}
                    >
                      {group.brand}
                    </h3>
                    <p className={`text-xs mt-0.5 ${isLight ? 'text-stone-500' : 'text-stone-400'}`}>
                      {group.total} {group.total === 1 ? 'perfume' : 'perfumes'} en el catálogo
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                    <span className="px-2 py-1 rounded-full border border-[#C9A84C]/40 bg-[#C9A84C]/10 text-[#926615]">
                      {group.inspiraciones} inspiraciones
                    </span>
                    <span className="px-2 py-1 rounded-full border border-sky-500/40 bg-sky-500/10 text-sky-700">
                      {group.originales} originales
                    </span>
                    {isAdmin && group.disponibles !== group.total && (
                      <span className="px-2 py-1 rounded-full border border-rose-500/40 bg-rose-500/10 text-rose-600">
                        {group.disponibles} disponibles
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenCatalog(group.brand)}
                    className={`w-full py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 border ${
                      isLight
                        ? 'bg-stone-100 text-stone-800 hover:bg-amber-500 hover:text-stone-950 border-stone-200'
                        : 'bg-[#181818] group-hover:bg-[#C9A84C] group-hover:text-stone-950 text-stone-200 border-stone-800'
                    }`}
                  >
                    <span>Ver perfumes</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {isAdmin && (
        <p className={`text-[11px] flex items-center gap-1.5 ${isLight ? 'text-stone-500' : 'text-stone-500'}`}>
          <EyeOff className="w-3.5 h-3.5" />
          Puedes ocultar este rubro a los clientes desde Panel Admin → Rubros &amp; Stock.
        </p>
      )}
    </section>
  );
};
