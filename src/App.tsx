import React, { useState, useEffect, useMemo, useRef } from 'react';
import { CatalogFragrance, CATALOG } from './data/fraganzaCatalog';
import { getCustomizedCatalog, syncRemoteCatalogOverrides, syncRemoteNoteDetails, syncRemoteFamilyPhotos } from './services/catalogStore';
import { syncQuizNotesWithCatalogAndSave } from './services/quizNoteSync';
import { getFamilyLabel } from './utils/familyLabels';
import { SmartQuiz } from './components/SmartQuiz';
import { AdminAuthModal } from './components/AdminAuthModal';

const SupabaseDrawer = React.lazy(() =>
  import('./components/SupabaseDrawer').then((m) => ({ default: m.SupabaseDrawer }))
);

// Las vistas secundarias se cargan bajo demanda para aligerar la primera carga.
const AdvancedSearch = React.lazy(() =>
  import('./components/AdvancedSearch').then((m) => ({ default: m.AdvancedSearch }))
);
const FamilyExplorer = React.lazy(() =>
  import('./components/FamilyExplorer').then((m) => ({ default: m.FamilyExplorer }))
);
const OfficialCatalogView = React.lazy(() =>
  import('./components/OfficialCatalogView').then((m) => ({ default: m.OfficialCatalogView }))
);
const BrandsView = React.lazy(() =>
  import('./components/BrandsView').then((m) => ({ default: m.BrandsView }))
);
const AtelierBuilder = React.lazy(() =>
  import('./components/AtelierBuilder').then((m) => ({ default: m.AtelierBuilder }))
);
const HomeCareView = React.lazy(() =>
  import('./components/HomeCareView').then((m) => ({ default: m.HomeCareView }))
);
const SpecialLinesView = React.lazy(() =>
  import('./components/SpecialLinesView').then((m) => ({ default: m.SpecialLinesView }))
);

// La ficha del perfume incluye gráficos (recharts) y editores de admin. Se carga
// solo cuando el visitante abre un perfume, para que la página inicial sea más rápida.
const FragranceModal = React.lazy(() =>
  import('./components/FragranceModal').then((m) => ({ default: m.FragranceModal }))
);
import { hasAdminSession, clearAdminSession } from './services/adminAuth';
import { loadAppSettings, getSectionVisibility } from './services/appSettingsStore';
import { getPerfumeBottlePhoto } from './data/fragranceVisuals';
import { includesNormalized } from './utils/textNormalize';
import {
  Sparkles,
  Search,
  Compass,
  Heart,
  Layers,
  Database,
  Flame,
  ChevronRight,
  Droplet,
  ArrowRight,
  Star,
  Lock,
  ShieldCheck,
  ShieldAlert,
  Sun,
  Moon,
  X,
  Wind,
  FlaskConical,
  Home,
  Palette,
  PawPrint,
  Gem,
  Building2,
  EyeOff
} from 'lucide-react';

type BusinessLine = 'perfumes' | 'brands' | 'diffusers' | 'essences' | 'ambients' | 'special';
type PerfumeArea = 'inspiracion' | 'original';

const BUSINESS_LINES = [
  { id: 'perfumes', label: 'Perfumes', Icon: Layers },
  { id: 'brands', label: 'Casas & Marcas', Icon: Building2 },
  { id: 'diffusers', label: 'Difusores', Icon: Wind },
  { id: 'essences', label: 'Esencias de humidificadores', Icon: FlaskConical },
  { id: 'ambients', label: 'Ambientadores', Icon: Home },
  { id: 'special', label: 'Líneas especiales', Icon: PawPrint }
] as const;

const PERFUME_TABS = [
  { id: 'quiz', label: 'Test Inteligente', Icon: Sparkles },
  { id: 'search', label: 'Buscador por Notas', Icon: Search },
  { id: 'families', label: 'Familias Olfativas', Icon: Compass },
  { id: 'catalog', label: 'Catálogo', Icon: Layers },
  { id: 'atelier', label: 'Arma tu perfume', Icon: Palette }
] as const;

export default function App() {
  const [activeLine, setActiveLine] = useState<BusinessLine>('perfumes');
  const [activeTab, setActiveTab] = useState<'quiz' | 'search' | 'families' | 'catalog' | 'favorites' | 'atelier'>('quiz');
  const [perfumeArea, setPerfumeArea] = useState<PerfumeArea>('inspiracion');
  const [settingsTick, setSettingsTick] = useState(0);
  const [atelierHasAroma, setAtelierHasAroma] = useState(false);
  const [selectedFragrance, setSelectedFragrance] = useState<CatalogFragrance | null>(null);
  const [isSupabaseDrawerOpen, setIsSupabaseDrawerOpen] = useState<boolean>(false);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState<boolean>(false);
  const [isAdmin, setIsAdmin] = useState<boolean>(() => hasAdminSession());

  // Global page theme (dark / light) adapted to phone/system OS settings
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem('fraganza_theme_mode');
      if (saved === 'light' || saved === 'dark') return saved;
      if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
        return 'light';
      }
    } catch {}
    return 'dark';
  });

  useEffect(() => {
    try {
      if (theme === 'light') {
        document.documentElement.classList.add('theme-light');
        document.documentElement.classList.remove('theme-dark');
      } else {
        document.documentElement.classList.add('theme-dark');
        document.documentElement.classList.remove('theme-light');
      }
    } catch {}
  }, [theme]);

  // Dynamic listener for phone / OS theme preference changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-color-scheme: light)');
    const handler = (e: MediaQueryListEvent) => {
      let userLocked: string | null = null;
      try {
        userLocked = localStorage.getItem('fraganza_theme_mode');
      } catch {}
      if (!userLocked) {
        setTheme(e.matches ? 'light' : 'dark');
      }
    };
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, []);

  const handleToggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        // Only persist when the user explicitly chooses a theme.
        // Without this key the app keeps following the OS light/dark setting.
        localStorage.setItem('fraganza_theme_mode', next);
      } catch {}
      showToast(next === 'light' ? 'Modo Día activado para toda la página' : 'Modo Noche activado para toda la página');
      return next;
    });
  };

  const goToQuiz = () => {
    setActiveLine('perfumes');
    setActiveTab('quiz');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Favorites state persisted in localStorage
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('fraganza_fav_codes');
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [logoClicks, setLogoClicks] = useState<number>(0);

  useEffect(() => {
    try {
      localStorage.setItem('fraganza_fav_codes', JSON.stringify(favorites));
    } catch {}
  }, [favorites]);

  // Secret admin shortcut (Ctrl + Shift + A or Alt + A)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') || (e.altKey && e.key.toLowerCase() === 'a')) {
        e.preventDefault();
        setIsAdminModalOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleBrandClick = () => {
    setActiveTab('quiz');
    const next = logoClicks + 1;
    setLogoClicks(next);
    if (next >= 3) {
      setIsAdminModalOpen(true);
      setLogoClicks(0);
    }
    setTimeout(() => {
      setLogoClicks(0);
    }, 1500);
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2500);
  };

  const handleToggleFavorite = (id: string) => {
    if (favorites.includes(id)) {
      setFavorites(favorites.filter((fId) => fId !== id));
      showToast('Eliminada de tus favoritos');
    } else {
      setFavorites([...favorites, id]);
      showToast('Añadida a tus favoritos');
    }
  };

  const [catalogList, setCatalogList] = useState<CatalogFragrance[]>(() => getCustomizedCatalog());

  // Persistent header quick-search state
  const [headerSearchQuery, setHeaderSearchQuery] = useState<string>('');
  const [isHeaderSearchFocused, setIsHeaderSearchFocused] = useState<boolean>(false);
  const [catalogSearchTerm, setCatalogSearchTerm] = useState<string>('');
  const [catalogFamilyFilter, setCatalogFamilyFilter] = useState<string>('Todas');
  const [catalogBrandFilter, setCatalogBrandFilter] = useState<string>('');
  const headerSearchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (headerSearchRef.current && !headerSearchRef.current.contains(e.target as Node)) {
        setIsHeaderSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const quickSearchResults = useMemo(() => {
    const q = headerSearchQuery.trim();
    if (!q) return [];
    const searchArea: PerfumeArea = activeLine === 'perfumes' ? perfumeArea : 'inspiracion';
    return catalogList.filter((f) => {
      // El cliente busca dentro del área activa; el admin busca en todo.
      // "Ambos" aparece en las dos áreas.
      if (!isAdmin && (f.area || 'inspiracion') !== searchArea && f.area !== 'ambos') return false;
      return (
        includesNormalized(f.name, q) ||
        includesNormalized(f.brand, q) ||
        includesNormalized(f.code, q) ||
        includesNormalized(f.subfamily || '', q)
      );
    });
  }, [catalogList, headerSearchQuery, activeLine, perfumeArea, isAdmin]);

  const handleSelectQuickSearchItem = (fragrance: CatalogFragrance) => {
    setSelectedFragrance(fragrance);
    setIsHeaderSearchFocused(false);
  };

  const handleOpenCatalogWithQuery = (query: string) => {
    setCatalogSearchTerm(query);
    setActiveTab('catalog');
    setIsHeaderSearchFocused(false);
  };

  // Abre el catálogo filtrado por una casa/marca desde "Casas & Marcas".
  const handleOpenBrandCatalog = (brand: string) => {
    const brandItems = catalogList.filter((f) => f.brand === brand);
    const hasInspiracion = brandItems.some((f) => (f.area || 'inspiracion') !== 'original');
    setActiveLine('perfumes');
    setCatalogSearchTerm('');
    setCatalogFamilyFilter('Todas');
    setCatalogBrandFilter(brand);
    setPerfumeArea(hasInspiracion ? 'inspiracion' : 'original');
    setActiveTab('catalog');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Vuelve al directorio de "Casas & Marcas" desde el catálogo filtrado por marca.
  const handleBackToBrands = () => {
    setCatalogBrandFilter('');
    setActiveLine('brands');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Si se sale del catálogo, el filtro por marca deja de estar activo.
  useEffect(() => {
    if (activeTab !== 'catalog') setCatalogBrandFilter('');
  }, [activeTab]);

  useEffect(() => {
    const handleUpdate = () => {
      setCatalogList(getCustomizedCatalog());
    };
    window.addEventListener('fraganza_catalog_updated', handleUpdate);
    return () => window.removeEventListener('fraganza_catalog_updated', handleUpdate);
  }, []);

  // Al abrir la app, trae las ediciones compartidas desde Supabase para que
  // todos los visitantes vean el catálogo actualizado.
  useEffect(() => {
    syncRemoteCatalogOverrides();
  }, []);

  // Cada vez que el administrador agrega una nota (o cambia el catálogo),
  // la colocamos en un acorde del test y guardamos el resultado en Supabase.
  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    let running = false;
    let pending = false;
    const run = () => {
      if (cancelled) return;
      if (running) {
        pending = true;
        return;
      }
      running = true;
      syncQuizNotesWithCatalogAndSave()
        .catch((err) => console.warn('No se pudieron sincronizar las notas del test:', err))
        .finally(() => {
          running = false;
          if (pending && !cancelled) {
            pending = false;
            run();
          }
        });
    };
    run();
    window.addEventListener('fraganza_catalog_updated', run);
    window.addEventListener('fraganza_notes_updated', run);
    return () => {
      cancelled = true;
      window.removeEventListener('fraganza_catalog_updated', run);
      window.removeEventListener('fraganza_notes_updated', run);
    };
  }, [isAdmin]);

  // Ajustes globales (rubros, pestañas, área y stock). Se comparten con todos
  // los dispositivos mediante Supabase.
  useEffect(() => {
    loadAppSettings().then(() => {
      setCatalogList(getCustomizedCatalog());
      setSettingsTick((tick) => tick + 1);
    });

    const handleSettingsUpdate = () => {
      setCatalogList(getCustomizedCatalog());
      setSettingsTick((tick) => tick + 1);
    };
    window.addEventListener('fraganza_app_settings_updated', handleSettingsUpdate);
    return () => window.removeEventListener('fraganza_app_settings_updated', handleSettingsUpdate);
  }, []);

  const visibility = useMemo(() => getSectionVisibility(), [settingsTick]);

  // Si el admin oculta el rubro o la pestaña activa, el cliente vuelve a una
  // sección visible sin ver un espacio vacío.
  useEffect(() => {
    if (isAdmin) return;
    if (visibility[activeLine] === false) {
      const fallback = BUSINESS_LINES.find((line) => visibility[line.id] !== false)?.id || 'perfumes';
      setActiveLine(fallback);
    }
  }, [isAdmin, visibility, activeLine]);

  useEffect(() => {
    if (isAdmin || activeLine !== 'perfumes') return;
    if (perfumeArea === 'original') {
      if (visibility.originals === false) setPerfumeArea('inspiracion');
      return;
    }
    const hasVisibleTab = PERFUME_TABS.some((tab) => visibility[tab.id] !== false);
    if (!hasVisibleTab) {
      if (visibility.originals !== false) setPerfumeArea('original');
      return;
    }
    if (visibility[activeTab] === false) {
      const fallback = PERFUME_TABS.find((tab) => visibility[tab.id] !== false)?.id || 'catalog';
      setActiveTab(fallback);
    }
  }, [isAdmin, visibility, activeLine, activeTab, perfumeArea]);

  // Fichas de notas y fotos de familias: se comparten con todos. Al iniciar
  // sesión de administrador también se suben las que ya existían en local.
  useEffect(() => {
    syncRemoteNoteDetails();
    syncRemoteFamilyPhotos();
  }, [isAdmin]);

  const savedFragrances = catalogList.filter((f) => favorites.includes(f.id));

  return (
    <div className={`relative min-h-screen ${theme === 'light' ? 'theme-light bg-white text-[#09090b]' : 'theme-dark bg-[#0a0a0a] text-stone-100'} flex flex-col selection:bg-[#C9A84C] selection:text-stone-950 font-sans transition-colors duration-300`}>
      {/* Luces doradas animadas de fondo */}
      <div className="golden-aurora" aria-hidden="true" />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#161616] border border-[#C9A84C]/50 text-stone-100 px-4 py-2.5 rounded-2xl shadow-2xl text-xs font-semibold flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <Sparkles className="w-3.5 h-3.5 text-[#F0D080]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Administrator Top Banner (Only visible when admin is logged in) */}
      {isAdmin && (
        <div className="relative z-50 bg-gradient-to-r from-[#A07830] via-[#C9A84C] to-[#A07830] text-stone-950 text-xs py-1.5 px-3 sm:px-4 font-bold flex flex-wrap items-center justify-between gap-1.5 shadow-lg">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-stone-950 shrink-0" />
            <span className="truncate">
              Panel Administrador Fraganza
              <span className="hidden sm:inline"> (mariacamila.jaimes@unet.edu.ve)</span>
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-4">
            <button
              onClick={() => setIsSupabaseDrawerOpen(true)}
              className="px-3 py-1 rounded-lg bg-stone-950 text-[#F0D080] text-xs font-bold hover:bg-stone-900 transition-colors flex items-center gap-1.5 shadow"
            >
              <Database className="w-3.5 h-3.5" />
              <span>Gestor Supabase & Agregar Perfume</span>
            </button>
            <button
              onClick={() => {
                clearAdminSession();
                setIsAdmin(false);
                showToast('Sesión de administrador cerrada');
              }}
              className="text-stone-950 hover:underline text-xs"
            >
              Cerrar Sesión
            </button>
          </div>
        </div>
      )}

      {/* Header with Official Fraganza Logo and Dedicated Navigation Bar */}
      <header className={`sticky top-0 z-40 ${
        theme === 'light'
          ? 'bg-white/95 border-stone-200 shadow-md'
          : 'bg-[#0a0a0a]/95 border-stone-800/80 shadow-xl'
      } backdrop-blur-md border-b transition-all`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Tier 1: Brand, Persistent Quick Search & Top Utilities */}
          <div className="flex flex-col md:flex-row items-center justify-between py-3 sm:py-4 border-b border-stone-800/40 gap-3 sm:gap-4">
            <div className="flex items-center justify-between w-full md:w-auto shrink-0">
              {/* Logo Brand (Clicking 3 times opens secret Admin Login) */}
              <div
                onClick={handleBrandClick}
                className="flex items-center gap-2.5 cursor-pointer group select-none shrink-0"
                title="FRAGANZA - Alta Perfumería"
              >
                <img
                  src={`${import.meta.env.BASE_URL}assets/aistudio/fraganza_logo_d0313cc4.png`}
                  alt="Fraganza — Alta Perfumería"
                  className="h-11 w-11 sm:h-16 sm:w-16 object-contain drop-shadow-[0_0_12px_rgba(201,168,76,0.25)] group-hover:drop-shadow-[0_0_16px_rgba(201,168,76,0.4)] transition-all"
                />
                <div className="flex flex-col justify-center min-w-0">
                  <span className="text-lg sm:text-2xl font-bold font-serif-luxury tracking-[0.18em] text-transparent bg-clip-text bg-gradient-to-r from-[#F0D080] via-[#C9A84C] to-[#A07830] leading-none">
                    FRAGANZA
                  </span>
                  <span className="text-[9px] sm:text-[10px] tracking-[0.25em] uppercase text-stone-400 font-medium mt-1">
                    Alta Perfumería
                  </span>
                </div>
              </div>

              {/* Mobile Right Quick Controls */}
              <div className="flex items-center gap-1.5 lg:hidden">
                <button
                  type="button"
                  onClick={() => {
                    setActiveLine('perfumes');
                    setPerfumeArea('inspiracion');
                    setActiveTab('favorites');
                  }}
                  title="Ver Favoritos Guardados"
                  className="p-2 rounded-xl border transition cursor-pointer text-stone-300 hover:text-stone-100 border-stone-800 bg-[#121212]"
                >
                  <Heart className={`w-4 h-4 ${activeTab === 'favorites' ? 'fill-rose-500 text-rose-500' : 'text-rose-400'}`} />
                </button>
                <button
                  type="button"
                  onClick={handleToggleTheme}
                  title="Cambiar Modo Día/Noche"
                  aria-label={theme === 'dark' ? 'Activar modo día' : 'Activar modo noche'}
                  aria-pressed={theme === 'light'}
                  className="p-2 rounded-xl border transition cursor-pointer text-stone-300 hover:text-stone-100 border-stone-800 bg-[#121212]"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-400" />}
                </button>
              </div>
            </div>

            {/* Persistent Real-Time Quick Search Bar */}
            <div ref={headerSearchRef} className="relative w-full min-w-0 md:max-w-md md:flex-1 mx-auto md:mx-4">
              <div className="relative">
                <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none ${
                  isHeaderSearchFocused ? 'text-[#C9A84C]' : 'text-stone-400'
                }`} />
                <input
                  type="text"
                  value={headerSearchQuery}
                  onChange={(e) => {
                    setHeaderSearchQuery(e.target.value);
                    setIsHeaderSearchFocused(true);
                  }}
                  onFocus={() => setIsHeaderSearchFocused(true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && headerSearchQuery.trim()) {
                      handleOpenCatalogWithQuery(headerSearchQuery.trim());
                    }
                  }}
                  placeholder="Buscar por nombre, marca o código (ej. Sauvage, Herrera, C-001)..."
                  className={`w-full pl-10 pr-14 py-2 rounded-2xl text-xs sm:text-sm border transition-all duration-200 outline-none ${
                    theme === 'light'
                      ? 'bg-stone-50 border-stone-300 text-[#09090b] placeholder:text-stone-400 focus:bg-white focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 shadow-xs'
                      : 'bg-[#141414] border-stone-800 text-stone-100 placeholder:text-stone-500 focus:bg-black focus:border-[#C9A84C] focus:ring-2 focus:ring-[#C9A84C]/25 shadow-inner'
                  }`}
                />
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5 pointer-events-auto">
                  {headerSearchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setHeaderSearchQuery('');
                        setIsHeaderSearchFocused(false);
                      }}
                      className="text-stone-400 hover:text-stone-200 cursor-pointer p-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Floating Quick Search Results Dropdown */}
              {isHeaderSearchFocused && headerSearchQuery.trim() && (
                <div className={`absolute top-full left-0 right-0 mt-2 rounded-2xl border shadow-2xl z-50 overflow-hidden backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-150 ${
                  theme === 'light'
                    ? 'bg-white border-stone-200 text-[#09090b] shadow-stone-900/15'
                    : 'bg-[#121212] border-stone-800 text-stone-100 shadow-[#C9A84C]/10'
                }`}>
                  <div className={`px-3.5 py-2.5 border-b flex justify-between items-center text-[11px] font-bold ${
                    theme === 'light' ? 'bg-stone-50 border-stone-200 text-stone-700' : 'bg-stone-950/80 border-stone-800 text-stone-400'
                  }`}>
                    <div className="flex items-center gap-2">
                      <span className="font-serif-luxury tracking-wide text-xs">
                        Búsqueda Oficial Fraganza ({quickSearchResults.length})
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-amber-500">Enter para ver catálogo</span>
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-stone-800/40">
                    {quickSearchResults.length === 0 ? (
                      <div className="p-6 text-center space-y-2.5">
                        <p className="text-xs text-stone-400 font-medium">
                          No se encontraron fragancias para "{headerSearchQuery}"
                        </p>
                      </div>
                    ) : (
                      quickSearchResults.slice(0, 6).map((fragrance) => (
                        <div
                          key={fragrance.id}
                          onClick={() => handleSelectQuickSearchItem(fragrance)}
                          className={`p-2.5 flex items-center gap-3 cursor-pointer transition ${
                            theme === 'light' ? 'hover:bg-amber-50/80' : 'hover:bg-stone-900/90'
                          }`}
                        >
                          <img
                            src={getPerfumeBottlePhoto(fragrance.name, fragrance.gender, fragrance.image, fragrance.code)}
                            alt={fragrance.name}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 object-contain rounded-lg bg-stone-950/20 p-1 border border-stone-800/40 shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                theme === 'light'
                                  ? 'bg-amber-100 text-[#926615] border-amber-300'
                                  : 'bg-amber-500/20 text-[#F0D080] border-amber-400/40'
                              }`}>
                                {fragrance.code}
                              </span>
                              <span className={`text-xs font-bold truncate ${
                                theme === 'light' ? 'text-[#09090b]' : 'text-stone-100'
                              }`}>
                                {fragrance.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-stone-400 truncate mt-0.5">
                              <span className={`font-semibold ${theme === 'light' ? 'text-stone-700' : 'text-stone-300'}`}>{fragrance.brand}</span>
                              <span>·</span>
                              <span>{fragrance.subfamily || getFamilyLabel(fragrance.family)}</span>
                            </div>
                          </div>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase shrink-0 ${
                            fragrance.gender === 'Dama'
                              ? 'bg-rose-950/60 text-rose-300 border border-rose-800/60'
                              : fragrance.gender === 'Caballero'
                              ? 'bg-blue-950/60 text-blue-300 border border-blue-800/60'
                              : 'bg-amber-950/60 text-amber-300 border border-amber-800/60'
                          }`}>
                            {fragrance.gender}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  {quickSearchResults.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleOpenCatalogWithQuery(headerSearchQuery.trim())}
                      className={`w-full py-2.5 px-3 text-xs font-bold text-center border-t transition flex items-center justify-center gap-1.5 cursor-pointer ${
                        theme === 'light'
                          ? 'bg-amber-50 hover:bg-amber-100 text-stone-900 border-stone-200'
                          : 'bg-black/90 hover:bg-[#181818] text-[#F0D080] border-stone-800'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5 text-amber-500" />
                      <span>Ver todos los resultados en el Catálogo ({quickSearchResults.length})</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Desktop Right-side quick controls */}
            <div className="hidden lg:flex items-center gap-2 shrink-0">
              {/* Favorites quick trigger */}
              <button
                type="button"
                onClick={() => {
                  setActiveLine('perfumes');
                  setPerfumeArea('inspiracion');
                  setActiveTab('favorites');
                }}
                title="Ver Favoritos Guardados"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all duration-200 cursor-pointer ${
                  activeTab === 'favorites'
                    ? 'bg-[#C9A84C] text-stone-950 border-[#C9A84C] font-bold shadow-md shadow-[#C9A84C]/20'
                    : theme === 'light'
                    ? 'text-stone-700 hover:text-stone-900 border-stone-300 bg-stone-100'
                    : 'text-stone-300 hover:text-stone-100 border-stone-800 hover:border-[#C9A84C]/40 bg-[#121212]'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${activeTab === 'favorites' ? 'fill-stone-950 text-stone-950' : 'text-rose-400'}`} />
                <span>Favoritos</span>
                {favorites.length > 0 && (
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    activeTab === 'favorites' ? 'bg-stone-950 text-[#F0D080]' : 'bg-rose-500 text-white'
                  }`}>
                    {favorites.length}
                  </span>
                )}
              </button>

              {/* Day / Night Global Theme Toggle */}
              <button
                type="button"
                onClick={handleToggleTheme}
                title={theme === 'dark' ? 'Cambiar a Modo Día (Blanco)' : 'Cambiar a Modo Noche (Oscuro)'}
                aria-label={theme === 'dark' ? 'Activar modo día' : 'Activar modo noche'}
                aria-pressed={theme === 'light'}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all duration-200 cursor-pointer ${
                  theme === 'light'
                    ? 'text-stone-700 hover:text-stone-900 border-stone-300 bg-stone-100'
                    : 'text-stone-300 hover:text-stone-100 border-stone-800 hover:border-[#C9A84C]/50 bg-[#121212]'
                }`}
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                    <span>Día</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Noche</span>
                  </>
                )}
              </button>

              {/* Admin Access Button (Only visible when admin is logged in) */}
              {isAdmin && (
                <button
                  onClick={() => setIsSupabaseDrawerOpen(true)}
                  title="Panel Administrador: Cambiar Fotos y Notas"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-[#F0D080] bg-[#C9A84C]/20 border border-[#C9A84C] hover:bg-[#C9A84C]/30 transition-colors shadow"
                >
                  <ShieldCheck className="w-4 h-4 text-[#F0D080]" />
                  <span>Panel Admin</span>
                </button>
              )}
            </div>
          </div>

          {/* Tier 2: Líneas de negocio */}
          <div className="py-2.5">
            <nav className="flex flex-wrap items-center justify-center gap-2 mx-auto">
              {BUSINESS_LINES
                .filter(({ id }) => isAdmin || visibility[id] !== false)
                .map(({ id, label, Icon }) => (
                <button
                  key={id}
                  onClick={() => {
                    setActiveLine(id);
                    if (id === 'perfumes') {
                      setPerfumeArea('inspiracion');
                      setActiveTab('quiz');
                    }
                    if (typeof window !== 'undefined') {
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                  }}
                  title={isAdmin && visibility[id] === false ? 'Oculto para clientes' : label}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold tracking-wide transition-all whitespace-nowrap ${
                    activeLine === id
                      ? 'bg-gradient-to-r from-[#C9A84C] to-[#F0D080] text-stone-950 font-bold shadow-lg shadow-[#C9A84C]/25 ring-1 ring-[#C9A84C]'
                      : theme === 'light'
                      ? 'text-stone-600 hover:text-stone-950 hover:bg-stone-100 border border-transparent hover:border-stone-200'
                      : 'text-stone-300 hover:text-stone-100 hover:bg-[#141414] border border-transparent hover:border-stone-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                  {isAdmin && visibility[id] === false && (
                    <EyeOff className="w-3 h-3 text-rose-400" aria-label="Oculto para clientes" />
                  )}
                </button>
              ))}
            </nav>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-10">
        <React.Suspense
          fallback={
            <div className="py-20 text-center text-sm font-semibold text-stone-500">
              Cargando…
            </div>
          }
        >
        {activeLine === 'perfumes' && (isAdmin || visibility.perfumes !== false) && (
          <div className="space-y-8">
            {/* Área de Perfumes: Inspiraciones (con test) / Originales (solo catálogo) */}
            <div className="flex justify-center">
              <div className={`inline-flex flex-wrap justify-center gap-2 rounded-2xl border p-1.5 ${
                theme === 'light' ? 'bg-stone-100 border-stone-200' : 'bg-[#0e0e0e] border-stone-800'
              }`}>
                {(
                  [
                    { id: 'inspiracion', label: 'Inspiraciones', hint: 'Test + catálogo', Icon: Sparkles },
                    { id: 'original', label: 'Originales', hint: 'Solo catálogo', Icon: Gem }
                  ] as const
                )
                  .filter(({ id }) =>
                    isAdmin ||
                    (id === 'inspiracion'
                      ? PERFUME_TABS.some((tab) => visibility[tab.id] !== false)
                      : visibility.originals !== false)
                  )
                  .map(({ id, label, hint, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setPerfumeArea(id);
                        if (id === 'inspiracion' && visibility[activeTab] === false && !isAdmin) {
                          setActiveTab('catalog');
                        }
                        if (typeof window !== 'undefined') {
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }
                      }}
                      className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs font-bold transition-all ${
                        perfumeArea === id
                          ? id === 'original'
                            ? 'bg-sky-500 text-stone-950 shadow-lg shadow-sky-500/20'
                            : 'bg-gradient-to-r from-[#C9A84C] to-[#F0D080] text-stone-950 shadow-lg shadow-[#C9A84C]/20'
                          : theme === 'light'
                          ? 'text-stone-600 hover:text-stone-950 hover:bg-white'
                          : 'text-stone-400 hover:text-stone-100 hover:bg-[#161616]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="flex flex-col items-start leading-tight">
                        <span>{label}</span>
                        <span className={`text-[9px] font-medium ${perfumeArea === id ? 'opacity-80' : 'opacity-60'}`}>
                          {hint}
                        </span>
                      </span>
                      {isAdmin && visibility[id] === false && (
                        <EyeOff className="w-3 h-3 text-rose-500" aria-label="Oculto para clientes" />
                      )}
                    </button>
                  ))}
              </div>
            </div>

            {perfumeArea === 'inspiracion' ? (
              <>
                {/* Perfumes sub-navigation */}
                <div className="flex justify-center">
                  <nav className="flex flex-wrap items-center justify-center gap-2 rounded-2xl p-1.5 w-full sm:w-auto">
                    {PERFUME_TABS
                      .filter(({ id }) => isAdmin || visibility[id] !== false)
                      .map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        onClick={() => setActiveTab(id)}
                        title={isAdmin && visibility[id] === false ? 'Oculto para clientes' : label}
                        className={`flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-semibold tracking-wide transition-all whitespace-nowrap min-w-0 ${
                          activeTab === id
                            ? 'bg-[#141414] text-[#F0D080] border border-[#C9A84C]/60 shadow'
                            : theme === 'light'
                            ? 'text-stone-600 hover:text-stone-950 hover:bg-stone-100 border border-transparent'
                            : 'text-stone-400 hover:text-stone-100 hover:bg-[#141414] border border-transparent'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{label}</span>
                        {isAdmin && visibility[id] === false && (
                          <EyeOff className="w-3 h-3 text-rose-400" aria-label="Oculto para clientes" />
                        )}
                      </button>
                    ))}
                  </nav>
                </div>

        {activeTab === 'quiz' && (isAdmin || visibility.quiz !== false) && (
          <SmartQuiz
            onSelectFragrance={(f) => setSelectedFragrance(f)}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
            theme={theme}
            onGoToAtelier={() => {
              setActiveTab('atelier');
              if (typeof window !== 'undefined') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
          />
        )}

        {activeTab === 'search' && (isAdmin || visibility.search !== false) && (
          <AdvancedSearch
            onSelectFragrance={(f) => setSelectedFragrance(f)}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
            theme={theme}
          />
        )}

        {activeTab === 'families' && (isAdmin || visibility.families !== false) && (
          <FamilyExplorer
            onSelectFragrance={(f) => setSelectedFragrance(f)}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
            theme={theme}
            isAdmin={isAdmin}
            onNavigateToCatalog={(family) => {
              setCatalogFamilyFilter(family);
              setCatalogSearchTerm('');
              setActiveTab('catalog');
              if (typeof window !== 'undefined') {
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
          />
        )}

        {/* Catalog Tab (All perfumes with Gender filtering and authentic bottle photos) */}
        {activeTab === 'catalog' && (isAdmin || visibility.catalog !== false) && (
          <OfficialCatalogView
            onSelectFragrance={(perfume) => setSelectedFragrance(perfume)}
            favorites={favorites}
            onToggleFavorite={handleToggleFavorite}
            isAdmin={isAdmin}
            onRequireAdminAuth={() => setIsAdminModalOpen(true)}
            theme={theme}
            initialSearchTerm={catalogSearchTerm}
            initialFamilyFilter={catalogFamilyFilter}
            initialBrandFilter={catalogBrandFilter}
            catalogArea="inspiracion"
            onBackToBrands={handleBackToBrands}
          />
        )}

        {/* Arma tu perfume (dentro de Perfumes) */}
        {activeTab === 'atelier' && (isAdmin || visibility.atelier !== false) && (
          <div className="space-y-10">
            <AtelierBuilder
              line="perfume"
              theme={theme}
              isAdmin={isAdmin}
              onRequireAdminAuth={() => setIsAdminModalOpen(true)}
              onGoToQuiz={goToQuiz}
              onAromaChange={(next) => setAtelierHasAroma(Boolean(next))}
            />

            {!atelierHasAroma && (
              <section className="space-y-5">
                <div className={`rounded-3xl border p-5 sm:p-6 ${
                  theme === 'light'
                    ? 'bg-white border-stone-200'
                    : 'bg-[#0e0e0e] border-stone-800'
                }`}>
                  <span className={`text-[11px] uppercase tracking-widest font-bold block mb-1 ${
                    theme === 'light' ? 'text-[#926615]' : 'text-[#F0D080]'
                  }`}>
                    Catálogo de perfumes
                  </span>
                  <h2 className={`text-2xl md:text-3xl font-bold font-serif-luxury ${
                    theme === 'light' ? 'text-[#09090b]' : 'text-stone-100'
                  }`}>
                    Explora antes de armar
                  </h2>
                  <p className={`text-sm mt-1 ${theme === 'light' ? 'text-stone-600' : 'text-stone-400'}`}>
                    Todavía no has elegido un aroma. Aquí tienes el catálogo completo para inspirarte.
                  </p>
                </div>
                <OfficialCatalogView
                  onSelectFragrance={(perfume) => setSelectedFragrance(perfume)}
                  favorites={favorites}
                  onToggleFavorite={handleToggleFavorite}
                  isAdmin={isAdmin}
                  onRequireAdminAuth={() => setIsAdminModalOpen(true)}
                  theme={theme}
                  initialSearchTerm={catalogSearchTerm}
                  initialFamilyFilter={catalogFamilyFilter}
                  catalogArea="inspiracion"
                />
              </section>
            )}
          </div>
        )}

        {/* Favorites Tab */}
        {activeTab === 'favorites' && (
          <div className="space-y-8">
            <div>
              <span className={`text-xs uppercase tracking-widest font-semibold block mb-1 ${
                theme === 'light' ? 'text-amber-800' : 'text-[#C9A84C]'
              }`}>
                Tu Selección Exclusiva
              </span>
              <h2 className={`text-3xl font-bold font-serif-luxury ${
                theme === 'light' ? 'text-[#09090b]' : 'text-stone-100'
              }`}>
                Fragancias Favoritas Guardadas
              </h2>
              <p className={`text-sm mt-1 ${theme === 'light' ? 'text-stone-600' : 'text-stone-400'}`}>
                Tus perfumes favoritos guardados para consulta y exploración olfativa.
              </p>
            </div>

            {savedFragrances.length === 0 ? (
              <div className={`border rounded-3xl p-12 text-center space-y-4 ${
                theme === 'light' ? 'bg-white border-stone-200' : 'bg-[#0e0e0e] border-stone-800'
              }`}>
                <Heart className="w-12 h-12 text-rose-500/40 mx-auto" />
                <h3 className={`text-lg font-bold font-serif-luxury ${
                  theme === 'light' ? 'text-stone-900' : 'text-stone-200'
                }`}>
                  Aún no has guardado ninguna fragancia
                </h3>
                <p className={`text-xs max-w-md mx-auto ${
                  theme === 'light' ? 'text-stone-500' : 'text-stone-400'
                }`}>
                  Explora el test inteligente o el catálogo y pulsa el corazón para guardar tus fragancias predilectas.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {savedFragrances.map((perfume) => (
                  <div
                    key={perfume.id}
                    onClick={() => setSelectedFragrance(perfume)}
                    className={`rounded-2xl border transition-all p-5 flex flex-col justify-between space-y-4 shadow-xl cursor-pointer group ${
                      theme === 'light'
                        ? 'bg-white border-stone-200 hover:border-amber-400 shadow-md'
                        : 'bg-[#0e0e0e] border-stone-800 hover:border-[#C9A84C]/40'
                    }`}
                  >
                    <div className={`relative w-full h-48 rounded-2xl overflow-hidden border p-2 flex items-center justify-center ${
                      theme === 'light'
                        ? 'bg-white border-stone-200'
                        : 'bg-gradient-to-b from-stone-900 to-black border-stone-800'
                    }`}>
                      <img
                        src={getPerfumeBottlePhoto(perfume.name, perfume.gender, perfume.image, perfume.code)}
                        alt={perfume.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className={`absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border ${
                        theme === 'light'
                          ? 'bg-amber-100 text-amber-950 border-amber-300'
                          : 'bg-black/80 text-[#F0D080] border-stone-800'
                      }`}>
                        {perfume.code}
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleFavorite(perfume.id);
                        }}
                        className={`absolute top-2.5 right-2.5 p-2 rounded-full border text-rose-500 ${
                          theme === 'light'
                            ? 'bg-white border-stone-200 shadow-sm'
                            : 'bg-black/80 border-stone-700'
                        }`}
                      >
                        <Heart className="w-3.5 h-3.5 fill-rose-500" />
                      </button>
                    </div>

                    <div>
                      <span className={`text-[10px] uppercase tracking-wider font-semibold block ${
                        theme === 'light' ? 'text-amber-800' : 'text-[#C9A84C]'
                      }`}>
                        {perfume.brand}
                      </span>
                      <h4 className={`text-base font-bold font-serif-luxury break-words whitespace-normal leading-snug ${
                        theme === 'light' ? 'text-[#09090b]' : 'text-stone-100 group-hover:text-[#F0D080]'
                      }`}>
                        {perfume.name}
                      </h4>
                      <span className={`text-xs block mt-0.5 ${
                        theme === 'light' ? 'text-stone-600' : 'text-stone-400'
                      }`}>{getFamilyLabel(perfume.family)}</span>
                    </div>

                    <button className={`w-full py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 border ${
                      theme === 'light'
                        ? 'bg-stone-100 text-stone-800 hover:bg-amber-500 hover:text-stone-950 border-stone-200'
                        : 'bg-[#181818] group-hover:bg-[#C9A84C] group-hover:text-stone-950 text-stone-200 border-stone-800'
                    }`}>
                      <span>Ver Ficha Completa</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
              </>
            ) : (
              <div className="space-y-6">
                <OfficialCatalogView
                  onSelectFragrance={(perfume) => setSelectedFragrance(perfume)}
                  favorites={favorites}
                  onToggleFavorite={handleToggleFavorite}
                  isAdmin={isAdmin}
                  onRequireAdminAuth={() => setIsAdminModalOpen(true)}
                  theme={theme}
                  initialSearchTerm={catalogSearchTerm}
                  initialFamilyFilter={catalogFamilyFilter}
                  initialBrandFilter={catalogBrandFilter}
                  catalogArea="original"
                  onBackToBrands={handleBackToBrands}
                />
              </div>
            )}
          </div>
        )}

        {/* Casas & Marcas (rubro propio con el directorio de marcas) */}
        {activeLine === 'brands' && (isAdmin || visibility.brands !== false) && (
          <BrandsView
            theme={theme}
            isAdmin={isAdmin}
            onOpenCatalog={handleOpenBrandCatalog}
          />
        )}

        {activeLine === 'diffusers' && (isAdmin || visibility.diffusers !== false) && (
          <HomeCareView
            line="diffuser"
            theme={theme}
            isAdmin={isAdmin}
            onRequireAdminAuth={() => setIsAdminModalOpen(true)}
            onGoToQuiz={goToQuiz}
          />
        )}

        {activeLine === 'essences' && (isAdmin || visibility.essences !== false) && (
          <HomeCareView
            line="essence"
            theme={theme}
            isAdmin={isAdmin}
            onRequireAdminAuth={() => setIsAdminModalOpen(true)}
            onGoToQuiz={goToQuiz}
          />
        )}

        {activeLine === 'ambients' && (isAdmin || visibility.ambients !== false) && (
          <HomeCareView
            line="ambient"
            theme={theme}
            isAdmin={isAdmin}
            onRequireAdminAuth={() => setIsAdminModalOpen(true)}
            onGoToQuiz={goToQuiz}
          />
        )}

        {activeLine === 'special' && (isAdmin || visibility.special !== false) && (
          <SpecialLinesView
            theme={theme}
            isAdmin={isAdmin}
            onRequireAdminAuth={() => setIsAdminModalOpen(true)}
          />
        )}
        </React.Suspense>
      </main>

      {/* Fragrance Modal (se carga bajo demanda) */}
      {selectedFragrance && (
        <React.Suspense
          fallback={
            <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 backdrop-blur-sm">
              <div className="px-5 py-3 rounded-2xl border border-[#C9A84C]/50 bg-[#121212] text-[#F0D080] text-sm font-semibold shadow-2xl">
                Cargando ficha…
              </div>
            </div>
          }
        >
          <FragranceModal
            fragrance={selectedFragrance}
            onClose={() => setSelectedFragrance(null)}
            isFavorite={selectedFragrance ? favorites.includes(selectedFragrance.id) : false}
            onToggleFavorite={handleToggleFavorite}
            onSelectAnother={(f) => setSelectedFragrance(f)}
            isAdmin={isAdmin}
            onRequireAdminAuth={() => setIsAdminModalOpen(true)}
            theme={theme}
          />
        </React.Suspense>
      )}

      {/* Supabase Drawer (Protected for Administrator only) */}
      {isSupabaseDrawerOpen && (
        <React.Suspense fallback={null}>
          <SupabaseDrawer
            isOpen={isSupabaseDrawerOpen}
            onClose={() => setIsSupabaseDrawerOpen(false)}
          />
        </React.Suspense>
      )}

      {/* Admin Authentication Modal */}
      <AdminAuthModal
        isOpen={isAdminModalOpen}
        onClose={() => setIsAdminModalOpen(false)}
        onAuthenticated={() => {
          setIsAdmin(true);
          setIsSupabaseDrawerOpen(true);
          showToast('Bienvenido al Panel de Administrador Fraganza');
        }}
      />

      {/* Luxury Footer */}
      <footer className="relative z-10 bg-[#080808] border-t border-stone-800/80 py-12 mt-16 text-center text-xs text-stone-500">
        <div className="max-w-7xl mx-auto px-4 space-y-5">
          <div className="flex items-center justify-center gap-3">
            <span className="font-serif-luxury text-stone-300 font-bold tracking-widest text-base">
              FRAGANZA
            </span>
          </div>

          <p className="max-w-xl mx-auto text-stone-400 leading-relaxed text-xs">
            Experiencia digital de recomendación olfativa para perfumería fina. Algoritmo inteligente con pirámides olfativas de salida, corazón y fondo, medidores de intensidad y compatibilidad dérmica.
          </p>

          {/* Admin Panel Link (Only visible when admin is logged in) */}
          {isAdmin && (
            <div className="pt-3 border-t border-stone-900/80 flex items-center justify-center gap-4">
              <button
                onClick={() => setIsSupabaseDrawerOpen(true)}
                className="text-[#C9A84C] hover:text-[#F0D080] text-[11px] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Panel Administrador Activo (Gestor Supabase)</span>
              </button>
            </div>
          )}

          <div className="text-[10px] text-stone-600 pt-1 flex items-center justify-center gap-1">
            <span>© {new Date().getFullYear()} Fraganza · Todos los derechos reservados · Proyecto Oficial de Perfumería</span>
            <button
              type="button"
              onClick={() => setIsAdminModalOpen(true)}
              className="text-stone-800 hover:text-stone-700 cursor-default select-none focus:outline-none"
              title=""
            >
              ·
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
