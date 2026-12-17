import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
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
}

function buildBrandGroups(catalog: CatalogFragrance[]): BrandGroup[] {
  const map = new Map<string, BrandGroup>();
  for (const fragrance of catalog) {
    const brand = (fragrance.brand || '').trim();
    if (!brand) continue;
    const group = map.get(brand);
    if (group) {
      group.total += 1;
    } else {
      map.set(brand, { brand, total: 1 });
    }
  }
  return Array.from(map.values());
}

/**
 * Convierte el logo elegido en una marca blanca sobre fondo transparente,
 * como en los directorios de marcas (logo claro sobre tarjeta oscura).
 * Los logos oscuros sobre blanco se invierten automáticamente.
 */
function compressLogo(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        try {
          const max = 260;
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
          ctx.clearRect(0, 0, width, height);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, width, height);

          const imageData = ctx.getImageData(0, 0, width, height);
          const pixels = imageData.data;

          let opaque = 0;
          let transparent = 0;
          let luminanceSum = 0;
          for (let i = 0; i < pixels.length; i += 4) {
            const a = pixels[i + 3];
            if (a < 16) {
              transparent += 1;
            } else {
              opaque += 1;
              luminanceSum +=
                0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
            }
          }

          const averageLuminance = opaque > 0 ? luminanceSum / opaque : 255;
          const transparentBackground = transparent > opaque;
          const darkBackground = !transparentBackground && averageLuminance < 128;

          for (let i = 0; i < pixels.length; i += 4) {
            const a = pixels[i + 3];
            if (a < 8) {
              pixels[i + 3] = 0;
              continue;
            }
            const luminance =
              0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
            let alpha: number;
            if (transparentBackground) {
              alpha = averageLuminance < 128 ? a * (1 - luminance / 255) : a;
            } else if (darkBackground) {
              alpha = a * (luminance / 255);
            } else {
              alpha = a * (1 - luminance / 255);
            }
            pixels[i] = 255;
            pixels[i + 1] = 255;
            pixels[i + 2] = 255;
            pixels[i + 3] = Math.max(0, Math.min(255, Math.round(alpha)));
          }

          ctx.putImageData(imageData, 0, 0);
          // WebP con transparencia pesa mucho menos que PNG y mantiene la
          // nitidez; así el ajuste global no crece de más con 80 logos.
          resolve(canvas.toDataURL('image/webp', 0.9));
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

const BrandLogo: React.FC<{ brand: string; logo?: string }> = ({ brand, logo }) => {
  if (logo) {
    // Los logos antiguos se guardaron como JPEG con fondo blanco.
    const legacyJpeg = logo.startsWith('data:image/jpeg');
    // Todos los logos se muestran en un solo color que contraste con la
    // tarjeta: blanco en modo noche y negro en modo día. El CSS se encarga
    // del cambio de tema sin importar el color original del logo.
    return (
      <img
        src={logo}
        alt={`Logo de ${brand}`}
        loading="lazy"
        referrerPolicy="no-referrer"
        className={`${legacyJpeg ? 'brand-logo-legacy' : 'brand-logo-img'} max-h-14 sm:max-h-16 w-auto max-w-full object-contain`}
      />
    );
  }

  const cfg = BRAND_CONFIGS[brand];
  const words = brand.split(/\s+/).filter((w) => w && w !== '&' && w.length > 1);
  const initials = (words.length > 1 ? words.slice(0, 2) : words).map((w) => w[0]).join('').toUpperCase() || '?';
  return (
    <span className="flex flex-col items-center justify-center gap-1.5">
      <span className="w-10 h-10 sm:w-12 sm:h-12 rounded-full border border-[#C9A84C]/45 bg-[#C9A84C]/10 flex items-center justify-center font-serif-luxury text-sm sm:text-base font-bold tracking-[0.06em] text-[#F0D080]">
        {initials}
      </span>
      <span className="sr-only">{cfg ? cfg.label : brand}</span>
    </span>
  );
};

export const BrandsView: React.FC<BrandsViewProps> = ({
  isAdmin = false,
  onOpenCatalog
}) => {
  const [catalog, setCatalog] = useState<CatalogFragrance[]>(() =>
    getCustomizedCatalog({ includeInactive: isAdmin })
  );
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<'count' | 'az'>('count');
  const [logoVersion, setLogoVersion] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [uploadingBrand, setUploadingBrand] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetRef = useRef<string | null>(null);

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
      list.sort((a, b) => b.total - a.total || a.brand.localeCompare(b.brand, 'es'));
    }
    return list;
  }, [groups, query, sortMode]);

  const summary = useMemo(
    () => ({
      brands: groups.length,
      perfumes: groups.reduce((sum, group) => sum + group.total, 0)
    }),
    [groups]
  );

  const flash = (message: string) => {
    setStatus(message);
    window.setTimeout(() => setStatus(null), 3200);
  };

  const handlePickLogo = (brand: string) => {
    uploadTargetRef.current = brand;
    fileInputRef.current?.click();
  };

  const handleLogoFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    const target = uploadTargetRef.current;
    event.target.value = '';
    uploadTargetRef.current = null;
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

  const handleLogoUrl = async (brand: string) => {
    const current = getBrandLogo(brand);
    const entered = window.prompt(
      `Pega la URL del logo de ${brand} (debe empezar por http:// o https://)`,
      current && current.startsWith('http') ? current : ''
    );
    if (entered === null) return;
    const url = entered.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) {
      flash('La dirección debe empezar por http:// o https://');
      return;
    }
    // Intenta descargar el logo para quitarle el fondo y normalizarlo a
    // blanco transparente. Si el servidor externo no permite CORS, se guarda
    // la URL tal cual y el CSS igual le aplica el color del tema.
    let logoSave = url;
    setUploadingBrand(brand);
    try {
      const res = await fetch(url, { mode: 'cors' });
      if (res.ok) {
        const blob = await res.blob();
        if (/^image\//i.test(blob.type || '')) {
          const file = new File([blob], 'brand-logo', { type: blob.type });
          const processed = await compressLogo(file);
          if (processed && processed.startsWith('data:image/')) {
            logoSave = processed;
          }
        }
      }
    } catch {
      // Sin CORS: se conserva la URL original.
    } finally {
      setUploadingBrand(null);
    }
    const ok = await saveBrandLogo(brand, logoSave);
    if (ok) {
      setLogoVersion((v) => v + 1);
      flash(
        logoSave === url
          ? `Logo de ${brand} actualizado desde la URL.`
          : `Logo de ${brand} descargado, sin fondo y guardado.`
      );
    } else {
      flash('No se pudo guardar el logo en Supabase.');
    }
  };

  return (
    <section className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleLogoFile}
      />

      <div className="overflow-hidden rounded-[2rem] border brands-showcase">
        {/* Encabezado */}
        <div className="px-5 pt-10 pb-7 sm:pt-12 text-center">
          <div className="flex items-center justify-center gap-3 sm:gap-5 text-stone-500">
            <span className="h-px w-10 sm:w-16 bg-stone-700" />
            <span className="text-[9px] sm:text-[10px] uppercase tracking-[0.32em] font-semibold">
              Lo que manejamos
            </span>
            <span className="h-px w-10 sm:w-16 bg-stone-700" />
          </div>

          <h1 className="mt-4 text-[26px] leading-tight sm:text-4xl md:text-5xl font-serif-luxury font-medium uppercase tracking-[0.14em] text-stone-100">
            Marcas destacadas
          </h1>
          <p className="mt-3 text-[10px] sm:text-[11px] uppercase tracking-[0.18em] text-stone-400 max-w-xl mx-auto">
            Toca una marca para ver sus perfumes en el catálogo
          </p>

          <div className="mt-7 max-w-md mx-auto relative">
            <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-stone-500" />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="BUSCAR MARCA..."
              className="w-full pl-11 pr-4 py-3 rounded-full border border-stone-700 bg-transparent text-stone-100 text-[11px] sm:text-xs uppercase tracking-[0.16em] placeholder:text-stone-500 focus:outline-none focus:border-[#C9A84C]/70 transition"
            />
          </div>

          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setSortMode('count')}
              className={`px-3.5 py-1.5 rounded-full text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.14em] border transition ${
                sortMode === 'count'
                  ? 'bg-[#C9A84C] text-stone-950 border-[#C9A84C]'
                  : 'bg-transparent text-stone-400 border-stone-700 hover:text-stone-100'
              }`}
            >
              Más perfumes
            </button>
            <button
              type="button"
              onClick={() => setSortMode('az')}
              className={`px-3.5 py-1.5 rounded-full text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.14em] border transition ${
                sortMode === 'az'
                  ? 'bg-[#C9A84C] text-stone-950 border-[#C9A84C]'
                  : 'bg-transparent text-stone-400 border-stone-700 hover:text-stone-100'
              }`}
            >
              A – Z
            </button>
          </div>

          <p className="mt-4 text-[9px] sm:text-[10px] uppercase tracking-[0.22em] text-stone-500">
            {summary.brands} casas · {summary.perfumes} perfumes
          </p>

          {status && (
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[10px] font-semibold bg-emerald-500/10 border-emerald-500/30 text-emerald-300">
              <Check className="w-3.5 h-3.5" />
              <span>{status}</span>
            </div>
          )}

          {isAdmin && (
            <p className="mt-5 text-[10px] text-stone-500 flex items-center justify-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#C9A84C]" />
              Toca el lápiz de una marca para subir o cambiar su logo. Se guarda en Supabase.
            </p>
          )}
        </div>

        {/* Cuadrícula de marcas */}
        <div className="px-3 sm:px-6 lg:px-8 pb-8 sm:pb-10">
          {filteredGroups.length === 0 ? (
            <div className="py-14 text-center">
              <Search className="w-10 h-10 mx-auto text-stone-700" />
              <p className="mt-3 text-xs uppercase tracking-[0.18em] text-stone-500">
                No hay marcas que coincidan con la búsqueda
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 gap-2 sm:gap-3">
              {filteredGroups.map((group) => {
                const storedLogo = logoVersion >= 0 ? getBrandLogo(group.brand) : undefined;
                const logo = storedLogo || getDefaultBrandLogo(group.brand);
                const isUploading = uploadingBrand === group.brand;
                return (
                  <div
                    key={group.brand}
                    className="relative rounded-xl sm:rounded-2xl border brand-tile shadow-sm"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenCatalog(group.brand)}
                      title={`Ver los perfumes de ${group.brand}`}
                      className="w-full aspect-[1/1.12] flex flex-col items-center justify-between px-2 pt-4 pb-3 text-center cursor-pointer"
                    >
                      <span className="flex-1 w-full flex items-center justify-center px-1">
                        <BrandLogo brand={group.brand} logo={logo} />
                      </span>
                      <span className="w-full block">
                        <span className="brand-name block text-[9px] sm:text-[10px] font-serif-luxury font-bold uppercase tracking-[0.06em] text-stone-100 leading-tight break-words line-clamp-2">
                          {group.brand}
                        </span>
                        <span className="block text-[8px] sm:text-[9px] uppercase tracking-[0.12em] text-stone-500 mt-1">
                          {group.total} {group.total === 1 ? 'perfume' : 'perfumes'}
                        </span>
                      </span>
                    </button>

                    {isAdmin && (
                      <div className="absolute top-1 right-1 flex items-center gap-1">
                        {storedLogo && (
                          <button
                            type="button"
                            onClick={() => handleRemoveLogo(group.brand)}
                            title="Quitar logo"
                            aria-label={`Quitar logo de ${group.brand}`}
                            className="p-1 rounded-md bg-black/70 text-rose-400 border border-white/10 hover:bg-rose-950/70 transition"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleLogoUrl(group.brand)}
                          title="Usar una URL de logo"
                          aria-label={`Usar URL del logo de ${group.brand}`}
                          className="p-1 rounded-md bg-black/70 text-stone-300 border border-white/10 hover:bg-[#C9A84C]/20 hover:text-[#F0D080] transition"
                        >
                          <Link2 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePickLogo(group.brand)}
                          disabled={isUploading}
                          title="Subir o cambiar logo"
                          aria-label={`Subir logo de ${group.brand}`}
                          className="p-1 rounded-md bg-black/70 text-stone-300 border border-white/10 hover:bg-[#C9A84C]/20 hover:text-[#F0D080] transition disabled:opacity-50"
                        >
                          {isUploading ? (
                            <Camera className="w-3 h-3 animate-pulse" />
                          ) : (
                            <Pencil className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {isAdmin && (
        <p className="text-[11px] flex items-center gap-1.5 text-stone-500">
          <EyeOff className="w-3.5 h-3.5" />
          Puedes ocultar este rubro a los clientes desde Panel Admin → Rubros &amp; Stock.
        </p>
      )}
    </section>
  );
};
