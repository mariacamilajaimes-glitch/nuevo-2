import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { CatalogFragrance, CATALOG } from '../data/fraganzaCatalog';
import { getPerfumeBottlePhoto, getRealNotePhoto } from '../data/fragranceVisuals';
import { getCustomizedCatalog } from '../services/catalogStore';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { includesNormalized } from '../utils/textNormalize';
import { getFamilyLabel } from '../utils/familyLabels';
import { SmartBottleImage } from './SmartBottleImage';
import { AdminFragranceEditorModal } from './AdminFragranceEditorModal';
import {
  Search,
  Filter,
  Sparkles,
  Heart,
  ChevronRight,
  SlidersHorizontal,
  X,
  Droplet,
  Layers,
  Flame,
  Check,
  Edit3,
  Camera,
  Lock,
  ArrowLeft
} from 'lucide-react';

interface OfficialCatalogViewProps {
  onSelectFragrance: (fragrance: CatalogFragrance) => void;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  isAdmin?: boolean;
  onRequireAdminAuth?: () => void;
  theme?: 'light' | 'dark';
  initialSearchTerm?: string;
  initialFamilyFilter?: string;
  initialBrandFilter?: string;
  catalogArea?: 'inspiracion' | 'original';
  /** Vuelve al directorio de "Casas & Marcas" cuando el catálogo se abrió desde una marca. */
  onBackToBrands?: () => void;
}

export type GenderFilter = 'Todos' | 'Dama' | 'Caballero' | 'Unisex';

export const OfficialCatalogView: React.FC<OfficialCatalogViewProps> = ({
  onSelectFragrance,
  favorites,
  onToggleFavorite,
  isAdmin = false,
  onRequireAdminAuth,
  theme = 'dark',
  initialSearchTerm = '',
  initialFamilyFilter,
  initialBrandFilter = '',
  catalogArea = 'inspiracion',
  onBackToBrands,
}) => {
  const isLight = theme === 'light' || (typeof document !== 'undefined' && document.documentElement.classList.contains('theme-light'));
  const [selectedGender, setSelectedGender] = useState<GenderFilter>('Todos');
  const [searchTerm, setSearchTerm] = useState(initialSearchTerm);
  const [selectedFamily, setSelectedFamily] = useState<string>(initialFamilyFilter || 'Todas');
  const [selectedIntensity, setSelectedIntensity] = useState<string>('Todas');
  const [selectedBrand, setSelectedBrand] = useState<string>(initialBrandFilter || '');
  const [activeNotePopup, setActiveNotePopup] = useState<string | null>(null);

  // La ficha de nota tapa el resto de la página: bloquea el scroll de fondo.
  useBodyScrollLock(Boolean(activeNotePopup));

  useEffect(() => {
    if (initialSearchTerm !== undefined) {
      setSearchTerm(initialSearchTerm);
    }
  }, [initialSearchTerm]);

  useEffect(() => {
    if (initialFamilyFilter !== undefined) {
      setSelectedFamily(initialFamilyFilter);
    }
  }, [initialFamilyFilter]);

  useEffect(() => {
    setSelectedBrand(initialBrandFilter || '');
  }, [initialBrandFilter]);

  // Admin edit modal state
  const [editingFragrance, setEditingFragrance] = useState<CatalogFragrance | null>(null);

  // Dynamic catalog containing admin overrides
  const [catalogList, setCatalogList] = useState<CatalogFragrance[]>(() =>
    getCustomizedCatalog({ area: catalogArea, includeInactive: isAdmin })
  );

  useEffect(() => {
    const handleUpdate = () => {
      setCatalogList(getCustomizedCatalog({ area: catalogArea, includeInactive: isAdmin }));
    };
    window.addEventListener('fraganza_catalog_updated', handleUpdate);
    return () => window.removeEventListener('fraganza_catalog_updated', handleUpdate);
  }, [catalogArea, isAdmin]);

  // Extract all unique olfactory families
  const allFamilies = useMemo(() => {
    const set = new Set<string>();
    catalogList.forEach((f) => {
      if (f.family) set.add(f.family);
      if (f.subfamily) set.add(f.subfamily);
    });
    return ['Todas', ...Array.from(set).sort()];
  }, [catalogList]);

  // Counts for gender tabs
  const counts = useMemo(() => {
    const total = catalogList.length;
    const dama = catalogList.filter((f) => f.gender === 'Dama').length;
    const caballero = catalogList.filter((f) => f.gender === 'Caballero').length;
    const unisex = catalogList.filter((f) => f.gender === 'Unisex').length;
    return { total, dama, caballero, unisex };
  }, [catalogList]);

  // Filtered fragrances
  const filteredFragrances = useMemo(() => {
    return catalogList.filter((fragrance) => {
      // Brand filter (comes from "Casas & Marcas")
      if (selectedBrand.trim() !== '' && !includesNormalized(fragrance.brand, selectedBrand)) {
        return false;
      }

      // Gender filter
      if (selectedGender !== 'Todos' && fragrance.gender !== selectedGender) {
        return false;
      }

      // Family filter
      if (selectedFamily !== 'Todas') {
        const matchesFamily =
          includesNormalized(fragrance.family, selectedFamily) ||
          (fragrance.subfamily ? includesNormalized(fragrance.subfamily, selectedFamily) : false);
        if (!matchesFamily) return false;
      }

      // Intensity filter
      if (selectedIntensity !== 'Todas' && fragrance.intensity !== selectedIntensity) {
        return false;
      }

      // Search term
      if (searchTerm.trim() !== '') {
        const q = searchTerm.trim();
        const matchesCode = includesNormalized(fragrance.code, q);
        const matchesName = includesNormalized(fragrance.name, q);
        const matchesBrand = includesNormalized(fragrance.brand, q);
        const matchesFamily = includesNormalized(fragrance.family, q);
        const matchesNotes = (fragrance.allNotes || []).some((n) => includesNormalized(n, q));
        const matchesSensation = includesNormalized(fragrance.sensation || '', q);

        if (!matchesCode && !matchesName && !matchesBrand && !matchesFamily && !matchesNotes && !matchesSensation) {
          return false;
        }
      }

      return true;
    });
  }, [catalogList, selectedGender, selectedFamily, selectedIntensity, searchTerm, selectedBrand]);

  const hasActiveFilters =
    selectedGender !== 'Todos' ||
    selectedFamily !== 'Todas' ||
    selectedIntensity !== 'Todas' ||
    selectedBrand.trim() !== '' ||
    searchTerm.trim() !== '';

  const clearAllFilters = () => {
    setSelectedGender('Todos');
    setSelectedFamily('Todas');
    setSelectedIntensity('Todas');
    setSelectedBrand('');
    setSearchTerm('');
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header section */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-800 pb-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1e1708] border border-[#C9A84C]/40 text-[#F0D080] text-xs font-semibold mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {catalogArea === 'original'
                ? `Originales Fraganza · ${counts.total} Fragancias`
                : `Colección Oficial Fraganza · ${counts.total} Fragancias`}
            </span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold font-serif-luxury text-stone-100 tracking-tight">
            {catalogArea === 'original' ? 'Catálogo de Originales' : 'Catálogo General de Inspiraciones'}
          </h2>
          <p className="text-stone-400 text-sm mt-1 max-w-2xl break-words whitespace-normal">
            {catalogArea === 'original'
              ? 'Fragancias originales disponibles. Solo catálogo, con sus notas, familias y frascos auténticos.'
              : 'Explora nuestras inspiraciones clasificadas por género, familias olfativas, notas de pirámide con fotografías botánicas y frascos auténticos.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className={`text-xs px-4 py-2.5 rounded-2xl border shadow ${
            isLight
              ? 'bg-white text-stone-800 border-stone-200'
              : 'text-stone-300 bg-[#121212] border-stone-800'
          }`}>
            Mostrando <span className={`font-bold font-mono text-sm ${isLight ? 'text-[#926615]' : 'text-[#F0D080]'}`}>{filteredFragrances.length}</span> de {catalogList.length}
          </div>
          {hasActiveFilters && (
            <button
              onClick={clearAllFilters}
              className={`px-3 py-2 rounded-xl border text-xs transition flex items-center gap-1.5 ${
                isLight
                  ? 'bg-stone-100 hover:bg-stone-200 border-stone-300 text-stone-800'
                  : 'bg-stone-900 border-stone-700 hover:border-stone-500 text-stone-300 hover:text-white'
              }`}
            >
              <X className="w-3.5 h-3.5" />
              <span>Limpiar Filtros</span>
            </button>
          )}
        </div>
      </div>

      {/* Admin Notice & Quick Action Banner (Only visible when admin is logged in) */}
      {isAdmin && (
        <div className="bg-gradient-to-r from-[#A07830]/20 via-[#C9A84C]/20 to-[#A07830]/20 border border-[#C9A84C]/60 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#C9A84C] text-stone-950 flex items-center justify-center font-bold shrink-0">
              <Camera className="w-5 h-5 text-stone-950" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-[#F0D080] flex items-center gap-2">
                <span>Modo Administrador Activo</span>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2 py-0.5 rounded-full font-mono font-semibold">Autorizado</span>
              </h4>
              <p className="text-xs text-stone-300 mt-0.5">
                Para cambiar la foto real o las notas de cualquier fragancia, haz clic en el botón dorado con el icono de cámara en su tarjeta o dentro de su ficha técnica.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* GENDER TABS */}
      <div className="space-y-3">
        <label className={`text-xs uppercase tracking-wider font-bold block ${isLight ? 'text-stone-700' : 'text-stone-400'}`}>
          Filtrar por Género:
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {/* Todos */}
          <button
            type="button"
            onClick={() => setSelectedGender('Todos')}
            className={`p-3.5 rounded-2xl border text-left transition-all duration-200 flex flex-col justify-between ${
              selectedGender === 'Todos'
                ? isLight
                  ? 'bg-amber-100/90 border-[#C9A84C] text-amber-950 font-bold shadow-md ring-1 ring-[#C9A84C]'
                  : 'bg-gradient-to-br from-[#1e1708] to-[#121212] border-[#C9A84C] text-[#F0D080] shadow-lg shadow-[#C9A84C]/10 ring-1 ring-[#C9A84C]/50'
                : isLight
                ? 'bg-white border-stone-200 text-stone-700 hover:border-stone-300 hover:bg-stone-50'
                : 'bg-[#121212] border-stone-800 text-stone-300 hover:border-stone-700 hover:bg-[#161616]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-xs font-bold uppercase tracking-wider ${isLight && selectedGender === 'Todos' ? 'text-amber-950 font-black' : ''}`}>
                Ver Todos
              </span>
              {selectedGender === 'Todos' && <Check className={`w-4 h-4 ${isLight ? 'text-amber-900' : 'text-[#F0D080]'}`} />}
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className={`text-xl font-extrabold font-serif-luxury ${
                selectedGender === 'Todos'
                  ? isLight
                    ? 'text-amber-950 font-black'
                    : 'text-[#F0D080]'
                  : isLight
                  ? 'text-[#09090b]'
                  : 'text-stone-100'
              }`}>
                {counts.total}
              </span>
              <span className={`text-[10px] font-medium ${
                selectedGender === 'Todos'
                  ? isLight
                    ? 'text-amber-900/80 font-bold'
                    : 'text-[#F0D080]/80'
                  : isLight
                  ? 'text-stone-600'
                  : 'text-stone-400'
              }`}>Total general</span>
            </div>
          </button>

          {/* Solo Dama */}
          <button
            type="button"
            onClick={() => setSelectedGender('Dama')}
            className={`p-3.5 rounded-2xl border text-left transition-all duration-200 flex flex-col justify-between ${
              selectedGender === 'Dama'
                ? isLight
                  ? 'bg-rose-100/90 border-rose-400 text-rose-950 font-bold shadow-md ring-1 ring-rose-400'
                  : 'bg-gradient-to-br from-rose-950/60 to-[#121212] border-rose-500/80 text-rose-200 shadow-lg shadow-rose-950/40 ring-1 ring-rose-500/40'
                : isLight
                ? 'bg-white border-stone-200 text-stone-700 hover:border-rose-300 hover:bg-stone-50'
                : 'bg-[#121212] border-stone-800 text-stone-300 hover:border-rose-900/60 hover:bg-[#161616]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-xs font-bold uppercase tracking-wider ${
                selectedGender === 'Dama'
                  ? isLight
                    ? 'text-rose-950 font-black'
                    : 'text-rose-200 font-black'
                  : isLight
                  ? 'text-rose-900 font-semibold'
                  : 'text-rose-300'
              }`}>Solo Dama</span>
              {selectedGender === 'Dama' && <Check className="w-4 h-4 text-rose-600 dark:text-rose-300" />}
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className={`text-xl font-extrabold font-serif-luxury ${
                selectedGender === 'Dama'
                  ? isLight
                    ? 'text-rose-950 font-black'
                    : 'text-rose-200 font-black'
                  : isLight
                  ? 'text-[#09090b]'
                  : 'text-stone-100'
              }`}>
                {counts.dama}
              </span>
              <span className={`text-[10px] font-medium ${
                selectedGender === 'Dama'
                  ? isLight
                    ? 'text-rose-900/80 font-bold'
                    : 'text-rose-300/80'
                  : isLight
                  ? 'text-stone-600'
                  : 'text-stone-400'
              }`}>Damas</span>
            </div>
          </button>

          {/* Solo Caballero */}
          <button
            type="button"
            onClick={() => setSelectedGender('Caballero')}
            className={`p-3.5 rounded-2xl border text-left transition-all duration-200 flex flex-col justify-between ${
              selectedGender === 'Caballero'
                ? isLight
                  ? 'bg-blue-100/90 border-blue-400 text-blue-950 font-bold shadow-md ring-1 ring-blue-400'
                  : 'bg-gradient-to-br from-blue-950/60 to-[#121212] border-blue-500/80 text-blue-200 shadow-lg shadow-blue-950/40 ring-1 ring-blue-500/40'
                : isLight
                ? 'bg-white border-stone-200 text-stone-700 hover:border-blue-300 hover:bg-stone-50'
                : 'bg-[#121212] border-stone-800 text-stone-300 hover:border-blue-900/60 hover:bg-[#161616]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-xs font-bold uppercase tracking-wider ${
                selectedGender === 'Caballero'
                  ? isLight
                    ? 'text-blue-950 font-black'
                    : 'text-blue-200 font-black'
                  : isLight
                  ? 'text-blue-900 font-semibold'
                  : 'text-blue-300'
              }`}>Solo Caballero</span>
              {selectedGender === 'Caballero' && <Check className="w-4 h-4 text-blue-600 dark:text-blue-300" />}
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className={`text-xl font-extrabold font-serif-luxury ${
                selectedGender === 'Caballero'
                  ? isLight
                    ? 'text-blue-950 font-black'
                    : 'text-blue-200 font-black'
                  : isLight
                  ? 'text-[#09090b]'
                  : 'text-stone-100'
              }`}>
                {counts.caballero}
              </span>
              <span className={`text-[10px] font-medium ${
                selectedGender === 'Caballero'
                  ? isLight
                    ? 'text-blue-900/80 font-bold'
                    : 'text-blue-300/80'
                  : isLight
                  ? 'text-stone-600'
                  : 'text-stone-400'
              }`}>Caballeros</span>
            </div>
          </button>

          {/* Solo Unisex */}
          <button
            type="button"
            onClick={() => setSelectedGender('Unisex')}
            className={`p-3.5 rounded-2xl border text-left transition-all duration-200 flex flex-col justify-between ${
              selectedGender === 'Unisex'
                ? isLight
                  ? 'bg-amber-100/90 border-amber-400 text-amber-950 font-bold shadow-md ring-1 ring-amber-400'
                  : 'bg-gradient-to-br from-amber-950/60 to-[#121212] border-amber-500/80 text-amber-200 shadow-lg shadow-amber-950/40 ring-1 ring-amber-500/40'
                : isLight
                ? 'bg-white border-stone-200 text-stone-700 hover:border-amber-300 hover:bg-stone-50'
                : 'bg-[#121212] border-stone-800 text-stone-300 hover:border-amber-900/60 hover:bg-[#161616]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className={`text-xs font-bold uppercase tracking-wider ${
                selectedGender === 'Unisex'
                  ? isLight
                    ? 'text-amber-950 font-black'
                    : 'text-amber-200 font-black'
                  : isLight
                  ? 'text-amber-900 font-semibold'
                  : 'text-amber-300'
              }`}>Solo Unisex</span>
              {selectedGender === 'Unisex' && <Check className="w-4 h-4 text-amber-600 dark:text-amber-300" />}
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className={`text-xl font-extrabold font-serif-luxury ${
                selectedGender === 'Unisex'
                  ? isLight
                    ? 'text-amber-950 font-black'
                    : 'text-amber-200 font-black'
                  : isLight
                  ? 'text-[#09090b]'
                  : 'text-stone-100'
              }`}>
                {counts.unisex}
              </span>
              <span className={`text-[10px] font-medium ${
                selectedGender === 'Unisex'
                  ? isLight
                    ? 'text-amber-900/80 font-bold'
                    : 'text-amber-300/80'
                  : isLight
                  ? 'text-stone-600'
                  : 'text-stone-400'
              }`}>Unisex</span>
            </div>
          </button>
        </div>
      </div>

      {/* FILTER CONTROLS & SEARCH */}
      <div className={`p-4 sm:p-5 rounded-3xl border space-y-4 ${
        isLight ? 'bg-white border-stone-200 shadow-md' : 'bg-[#101010] border-stone-800 shadow-xl'
      }`}>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
          {/* Search Input */}
          <div className="sm:col-span-6 relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por código (D-008, C-015), perfume, marca (Escada, Dior) o nota..."
              className={`w-full pl-10 pr-16 py-2.5 rounded-xl text-sm focus:outline-none transition border ${
                isLight
                  ? 'bg-stone-50 border-stone-300 text-stone-900 placeholder-stone-500 focus:border-amber-500'
                  : 'bg-black/70 border-stone-800 focus:border-[#C9A84C] text-stone-100 placeholder-stone-500'
              }`}
            />
            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              {searchTerm && (
                <img
                  src="./assets/aistudio/fraganza_logo_d0313cc4.png"
                  alt="Fraganza"
                  className="h-5 w-auto object-contain drop-shadow opacity-90 animate-in fade-in duration-200"
                  title="Fraganza"
                />
              )}
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="text-stone-400 hover:text-stone-700 p-0.5 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Family Filter Dropdown */}
          <div className="sm:col-span-3">
            <select
              value={selectedFamily}
              onChange={(e) => setSelectedFamily(e.target.value)}
              className={`w-full py-2.5 px-3 rounded-xl text-sm focus:outline-none border ${
                isLight
                  ? 'bg-stone-50 border-stone-300 text-stone-900 focus:border-amber-500'
                  : 'bg-black/70 border-stone-800 text-stone-200 focus:border-[#C9A84C]'
              }`}
            >
              <option value="Todas">Todas las Familias</option>
              {allFamilies.filter((f) => f !== 'Todas').map((fam) => (
                <option key={fam} value={fam}>{getFamilyLabel(fam)}</option>
              ))}
            </select>
          </div>

          {/* Intensity Filter Dropdown */}
          <div className="sm:col-span-3">
            <select
              value={selectedIntensity}
              onChange={(e) => setSelectedIntensity(e.target.value)}
              className={`w-full py-2.5 px-3 rounded-xl text-sm focus:outline-none border ${
                isLight
                  ? 'bg-stone-50 border-stone-300 text-stone-900 focus:border-amber-500'
                  : 'bg-black/70 border-stone-800 text-stone-200 focus:border-[#C9A84C]'
              }`}
            >
              <option value="Todas">Todas las Intensidades</option>
              <option value="Suave">Suave (Íntima)</option>
              <option value="Moderada">Moderada (Elegante)</option>
              <option value="Intensa">Intensa (Notable)</option>
              <option value="Envolvente">Envolvente (Monumental)</option>
            </select>
          </div>
        </div>
      </div>

      {/* ACTIVE BRAND FILTER CHIP */}
      {selectedBrand.trim() !== '' && (
        <div className={`p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2 sm:gap-3 ${
          isLight
            ? 'bg-amber-50/90 border-amber-300/80 text-stone-900'
            : 'bg-[#161208] border-[#C9A84C]/50 text-stone-100'
        }`}>
          <div className={`text-xs font-semibold flex items-center gap-2 flex-wrap ${isLight ? 'text-[#926615]' : 'text-[#F0D080]'}`}>
            <Layers className="w-4 h-4" />
            <span>Marca:</span>
            <span className="font-bold">{selectedBrand}</span>
            <span className={`font-normal ${isLight ? 'text-stone-500' : 'text-stone-400'}`}>
              ({filteredFragrances.length} {filteredFragrances.length === 1 ? 'perfume' : 'perfumes'})
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {onBackToBrands && (
              <button
                type="button"
                onClick={onBackToBrands}
                className={`text-xs px-3 py-1.5 rounded-xl border transition flex items-center gap-1.5 font-bold cursor-pointer shrink-0 ${
                  isLight
                    ? 'border-amber-300 bg-white hover:bg-amber-100 text-[#926615]'
                    : 'border-[#C9A84C]/60 bg-stone-900 hover:bg-stone-800 text-[#F0D080]'
                }`}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Volver a Casas &amp; Marcas</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedBrand('')}
              className={`text-xs px-3 py-1.5 rounded-xl border transition flex items-center gap-1.5 font-bold cursor-pointer shrink-0 ${
                isLight
                  ? 'border-amber-300 bg-white hover:bg-amber-100 text-[#926615]'
                  : 'border-[#C9A84C]/60 bg-stone-900 hover:bg-stone-800 text-[#F0D080]'
              }`}
            >
              <X className="w-3.5 h-3.5" />
              <span>Ver todas las marcas</span>
            </button>
          </div>
        </div>
      )}

      {/* ACTIVE SEARCH LOGO BANNER (Visible whenever a search query is active) */}
      {searchTerm.trim() && (
        <div className={`p-4 rounded-2xl border flex items-center justify-between gap-4 transition-all animate-in fade-in slide-in-from-top-1 ${
          isLight
            ? 'bg-amber-50/90 border-amber-300/80 shadow-xs text-stone-900'
            : 'bg-gradient-to-r from-black via-[#161208] to-black border-[#C9A84C]/50 text-stone-100 shadow-xl'
        }`}>
          <div className="flex items-center gap-3 sm:gap-4">
            <img
              src="./assets/aistudio/fraganza_logo_d0313cc4.png"
              alt="Fraganza Logo"
              className="h-10 sm:h-12 w-auto object-contain drop-shadow-[0_0_8px_rgba(201,168,76,0.35)] shrink-0"
            />
            <div>
              <h4 className={`text-xs font-bold uppercase tracking-wider font-serif-luxury flex items-center gap-2 ${
                isLight ? 'text-[#926615]' : 'text-[#F0D080]'
              }`}>
                <span>Búsqueda Oficial Fraganza</span>
                <span className="text-[10px] px-2 py-0.2 rounded-full font-mono font-bold bg-[#C9A84C]/20 border border-[#C9A84C]/40">
                  {filteredFragrances.length} resultado{filteredFragrances.length === 1 ? '' : 's'}
                </span>
              </h4>
              <p className={`text-xs mt-0.5 ${isLight ? 'text-stone-700 font-medium' : 'text-stone-300'}`}>
                Resultados para el término <span className="font-bold underline">"{searchTerm}"</span> en nombres, marcas y notas.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSearchTerm('')}
            className={`text-xs px-3 py-1.5 rounded-xl border transition flex items-center gap-1.5 font-bold cursor-pointer shrink-0 ${
              isLight
                ? 'border-amber-300 bg-white hover:bg-amber-100 text-[#926615]'
                : 'border-[#C9A84C]/60 bg-stone-900 hover:bg-stone-800 text-[#F0D080]'
            }`}
          >
            <X className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Limpiar Búsqueda</span>
          </button>
        </div>
      )}

      {/* CATALOG GRID */}
      {filteredFragrances.length === 0 ? (
        <div className={`p-12 text-center rounded-3xl border space-y-4 ${
          isLight ? 'bg-white border-stone-200 text-[#09090b]' : 'bg-[#0f0f0f] border-stone-800 text-stone-200'
        }`}>
          <img
            src="./assets/aistudio/fraganza_logo_d0313cc4.png"
            alt="Fraganza Logo"
            className="h-16 w-auto mx-auto object-contain drop-shadow-[0_0_12px_rgba(201,168,76,0.35)] opacity-90"
          />
          <h3 className={`text-lg font-bold font-serif-luxury ${isLight ? 'text-[#09090b]' : 'text-stone-100'}`}>
            No se encontraron perfumes para tu búsqueda
          </h3>
          <p className={`text-xs max-w-sm mx-auto ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
            Ninguna fragancia coincide con los filtros aplicados o término de búsqueda. Intenta con otro nombre, marca o código.
          </p>
          <button
            onClick={clearAllFilters}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#A07830] to-[#C9A84C] text-stone-950 font-bold text-xs uppercase shadow hover:brightness-110 cursor-pointer"
          >
            Restablecer Filtros
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredFragrances.map((perfume) => {
            const isFav = favorites.includes(perfume.id);
            const bottlePhoto = getPerfumeBottlePhoto(perfume.name, perfume.gender, perfume.image, perfume.code);

            return (
              <div
                key={perfume.id}
                onClick={() => onSelectFragrance(perfume)}
                style={{ contentVisibility: 'auto', containIntrinsicSize: '520px' }}
                className={`rounded-3xl border transition-all p-5 flex flex-col justify-between space-y-4 cursor-pointer group relative overflow-hidden ${
                  isLight
                    ? 'bg-white border-stone-200 text-[#09090b] shadow-md hover:shadow-xl hover:border-amber-400'
                    : 'bg-[#0e0e0e] border-stone-800/90 text-stone-100 hover:border-[#C9A84C]/60 shadow-xl hover:shadow-2xl hover:shadow-[#C9A84C]/10'
                }`}
              >
                {/* Bottle Showcase Header */}
                <div className={`relative w-full h-56 rounded-2xl overflow-hidden border p-3 flex items-center justify-center ${
                  isLight
                    ? 'bg-stone-50 border-stone-200'
                    : 'bg-gradient-to-b from-stone-900 via-[#101010] to-black border-stone-800/80'
                }`}>
                  <SmartBottleImage
                    src={bottlePhoto}
                    alt={perfume.name}
                    isLight={isLight}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain group-hover:scale-108 transition-transform duration-500 drop-shadow-[0_8px_16px_rgba(0,0,0,0.2)]"
                    loading="lazy"
                  />
                  {!isLight && (
                    <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent opacity-80" />
                  )}

                  {/* Code Tag badge */}
                  <div className={`absolute top-2.5 left-2.5 backdrop-blur-md px-3 py-1 rounded-xl text-xs font-mono font-bold shadow ${
                    isLight
                      ? 'bg-white/95 text-[#09090b] border border-stone-300'
                      : 'bg-black/90 text-[#F0D080] border border-[#C9A84C]/50'
                  }`}>
                    {perfume.code}
                  </div>

                  {/* Top-right action buttons */}
                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingFragrance(perfume);
                        }}
                        className="p-2 rounded-xl bg-[#C9A84C] text-stone-950 font-bold hover:brightness-110 shadow-lg transition"
                        title="Administrador: Modificar datos y foto real"
                      >
                        <Camera className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(perfume.id);
                      }}
                      className={`p-2 rounded-xl backdrop-blur-md border transition ${
                        isLight
                          ? 'bg-white/95 border-stone-300 text-stone-600 hover:text-rose-500 shadow-sm'
                          : 'bg-black/80 border-stone-700 text-stone-300 hover:text-rose-400'
                      }`}
                      aria-label="Guardar en favoritos"
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`} />
                    </button>
                  </div>

                  {/* Gender Badge */}
                  <span className={`absolute bottom-2.5 right-2.5 text-[10px] px-2.5 py-1 rounded-lg font-bold uppercase tracking-wider ${
                    perfume.gender === 'Dama'
                      ? 'bg-rose-950/90 text-rose-200 border border-rose-800'
                      : perfume.gender === 'Caballero'
                      ? 'bg-blue-950/90 text-blue-200 border border-blue-800'
                      : 'bg-amber-950/90 text-amber-200 border border-amber-800'
                  }`}>
                    {perfume.gender}
                  </span>
                </div>

                {/* Brand and Name with clear Code Tag and full text */}
                <div className="space-y-1 pt-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className={`text-[11px] uppercase tracking-wider font-serif-luxury font-bold ${
                      isLight ? 'text-[#926615]' : 'text-[#C9A84C]'
                    }`}>
                      {perfume.brand}
                    </span>
                    <span className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-lg border shadow-xs ${
                      isLight
                        ? 'bg-amber-50 text-[#926615] border-amber-300'
                        : 'bg-black/80 text-[#F0D080] border-[#C9A84C]/50 shadow-sm'
                    }`}>
                      {perfume.code}
                    </span>
                  </div>
                  <h4 className={`text-base sm:text-lg font-bold font-serif-luxury break-words whitespace-normal transition-colors leading-snug ${
                    isLight ? 'text-[#09090b] group-hover:text-[#926615]' : 'text-stone-100 group-hover:text-[#F0D080]'
                  }`}>
                    {perfume.name}
                  </h4>
                </div>

                {/* Details & Olfactory Notes Preview */}
                <div className="space-y-3">
                  {/* Family & Intensity Chips */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-semibold border ${
                      isLight
                        ? 'bg-stone-100 text-stone-900 border-stone-200'
                        : 'bg-stone-900 text-stone-300 border-stone-800'
                    }`}>
                      {getFamilyLabel(perfume.family)}
                    </span>
                    {perfume.subfamily && (
                      <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-semibold border ${
                        isLight
                          ? 'bg-amber-50 text-[#926615] border-amber-200'
                          : 'bg-stone-900/80 text-[#F0D080] border-stone-800'
                      }`}>
                        {perfume.subfamily}
                      </span>
                    )}
                    <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-semibold border ${
                      isLight
                        ? 'bg-amber-100/70 text-[#926615] border-amber-300'
                        : 'bg-[#1e1708] text-[#F0D080] border-[#C9A84C]/30'
                    }`}>
                      {perfume.intensity}
                    </span>
                  </div>

                  {/* Notes Preview Chips */}
                  <div className={`p-2.5 rounded-2xl border space-y-1.5 ${
                    isLight
                      ? 'bg-stone-50 border-stone-200'
                      : 'bg-[#141414] border-stone-800/80'
                  }`}>
                    <span className={`text-[10px] uppercase tracking-wider font-mono block ${
                      isLight ? 'text-stone-600' : 'text-stone-400'
                    }`}>
                      Notas Principales:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(perfume.allNotes || []).slice(0, 4).map((note) => {
                        const noteVisual = getRealNotePhoto(note);
                        return (
                          <div
                            key={note}
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveNotePopup(note);
                            }}
                            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-xl text-[11px] transition cursor-pointer border ${
                              isLight
                                ? 'bg-amber-50/80 border-amber-300/80 hover:border-amber-500 text-[#926615] font-medium shadow-xs'
                                : 'bg-[#1a1408] border-[#C9A84C]/40 hover:border-[#F0D080] text-[#F0D080]'
                            }`}
                            title={`Ingrediente: ${note}`}
                          >
                            <img
                              src={noteVisual.photoUrl}
                              alt={note}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              decoding="async"
                              className="w-4 h-4 rounded-full object-cover shrink-0"
                            />
                            <span className="capitalize break-words">{note}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Card Footer: Skin compat & Action */}
                <div className={`pt-3 border-t flex flex-col gap-2 ${
                  isLight ? 'border-stone-200' : 'border-stone-800/80'
                }`}>
                  <div className="flex justify-between items-center text-xs gap-2">
                    <span className={`text-[11px] break-words ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
                      {perfume.skinCompat}
                    </span>
                    <span className={`font-semibold flex items-center gap-1 group-hover:translate-x-1 transition-transform shrink-0 ${
                      isLight ? 'text-[#926615]' : 'text-[#F0D080]'
                    }`}>
                      Ver Pirámide y Similares <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingFragrance(perfume);
                      }}
                      className={`w-full mt-1 py-1.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition border ${
                        isLight
                          ? 'bg-amber-100 hover:bg-amber-200 border-amber-300 text-[#926615]'
                          : 'bg-[#C9A84C]/20 hover:bg-[#C9A84C]/35 border-[#C9A84C]/50 text-[#F0D080]'
                      }`}
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Editar Ficha y Notas</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Note Detail Modal */}
      {activeNotePopup && createPortal((() => {
        const noteVisual = getRealNotePhoto(activeNotePopup);
        return (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md overflow-y-auto animate-in fade-in duration-150"
            onClick={() => setActiveNotePopup(null)}
          >
            <div
              className={`relative w-full max-w-sm rounded-3xl p-6 my-4 max-h-[92vh] overflow-y-auto shadow-2xl space-y-4 border ${
                isLight
                  ? 'bg-white border-stone-200 text-[#09090b]'
                  : 'bg-[#121212] border-[#C9A84C]/50 text-stone-100'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setActiveNotePopup(null)}
                className={`absolute top-4 right-4 p-1.5 rounded-full border transition ${
                  isLight
                    ? 'bg-stone-100 text-stone-700 hover:text-stone-950 border-stone-300'
                    : 'text-stone-400 hover:text-stone-100 bg-stone-900 border-stone-800'
                }`}
              >
                <X className="w-4 h-4" />
              </button>

              <div className="w-24 h-24 mx-auto rounded-2xl bg-white p-1.5 shadow-xl overflow-hidden border border-[#C9A84C]/40">
                <img
                  src={noteVisual.photoUrl}
                  alt={noteVisual.name || activeNotePopup}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover rounded-xl"
                />
              </div>

              <div className="text-center space-y-1">
                <h4 className={`text-xl font-bold font-serif-luxury capitalize break-words ${
                  isLight ? 'text-[#09090b]' : 'text-stone-100'
                }`}>
                  {noteVisual.name || activeNotePopup}
                </h4>
                {noteVisual.botanicalName && (
                  <p className={`text-xs italic ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
                    {noteVisual.botanicalName}
                  </p>
                )}
                <p className={`text-[10px] uppercase font-mono tracking-wider font-bold ${
                  isLight ? 'text-[#926615]' : 'text-[#F0D080]'
                }`}>
                  Grupo: {noteVisual.category.toUpperCase()}
                </p>
              </div>

              <div className={`p-3.5 rounded-2xl border text-xs leading-relaxed text-left space-y-1 ${
                isLight
                  ? 'bg-stone-50 border-stone-200 text-stone-800'
                  : 'bg-black/50 border-stone-800 text-stone-300'
              }`}>
                <span className={`font-bold text-[11px] block uppercase tracking-wide ${
                  isLight ? 'text-[#926615]' : 'text-[#F0D080]'
                }`}>
                  Perfil Aromático:
                </span>
                <p>{noteVisual.description}</p>
              </div>

              <button
                type="button"
                onClick={() => setActiveNotePopup(null)}
                className="w-full py-2 rounded-xl bg-gradient-to-r from-[#A07830] to-[#C9A84C] text-stone-950 font-bold text-xs uppercase tracking-wider hover:brightness-110 transition shadow-md"
              >
                Cerrar Ficha
              </button>
            </div>
          </div>
        );
      })(), document.body)}

      {/* Admin Quick Editor Modal */}
      {isAdmin && (
        <AdminFragranceEditorModal
          fragrance={editingFragrance}
          isOpen={Boolean(editingFragrance)}
          onClose={() => setEditingFragrance(null)}
          onSaved={() => {
            setCatalogList(getCustomizedCatalog({ area: catalogArea, includeInactive: isAdmin }));
          }}
        />
      )}
    </div>
  );
};
