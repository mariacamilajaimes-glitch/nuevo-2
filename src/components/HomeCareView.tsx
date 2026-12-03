import React, { useEffect, useMemo, useState } from 'react';
import { AtelierBuilder } from './AtelierBuilder';
import { HomeCareAdminModal } from './HomeCareAdminModal';
import {
  HomeCareLine,
  HomeCareProduct,
  HOME_CARE_LINES,
  createEmptyProduct,
  deleteHomeCareProduct,
  loadHomeCareProducts,
  saveHomeCareProduct
} from '../services/homeCareStore';
import { formatMoney } from '../services/currencyStore';
import { useCurrency } from '../hooks/useCurrency';
import { AromaOption } from '../data/atelierConfig';
import { Plus, Pencil, Sparkles, PackageOpen, ShieldCheck } from 'lucide-react';

interface HomeCareViewProps {
  line: HomeCareLine;
  theme?: 'light' | 'dark';
  isAdmin?: boolean;
  onRequireAdminAuth?: () => void;
  onGoToQuiz?: () => void;
}

const ATELIER_LINE: Record<string, 'perfume' | 'diffuser' | 'ambient' | 'essence'> = {
  diffuser: 'diffuser',
  essence: 'essence',
  ambient: 'ambient'
};

export const HomeCareView: React.FC<HomeCareViewProps> = ({
  line,
  theme = 'dark',
  isAdmin = false,
  onRequireAdminAuth,
  onGoToQuiz
}) => {
  const isLight = theme === 'light';
  const meta = HOME_CARE_LINES.find((item) => item.id === line);
  const { currency, settings } = useCurrency();
  const [products, setProducts] = useState<HomeCareProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<HomeCareProduct | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);

  const refresh = async () => {
    setLoading(true);
    const all = await loadHomeCareProducts();
    setProducts(all);
    setLoading(false);
  };

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line]);

  const lineProducts = products.filter((product) => product.line === line);

  const aromas = useMemo<AromaOption[]>(
    () =>
      lineProducts.map((product) => ({
        id: product.id || `home-${product.name}`,
        label: product.name,
        family: product.family || meta?.title || '',
        notes: product.notes || []
      })),
    [lineProducts, meta?.title]
  );

  const openNew = () => {
    if (!isAdmin) {
      onRequireAdminAuth?.();
      return;
    }
    setEditing(null);
    setIsEditorOpen(true);
  };

  const openEdit = (product: HomeCareProduct) => {
    if (!isAdmin) {
      onRequireAdminAuth?.();
      return;
    }
    setEditing(product);
    setIsEditorOpen(true);
  };

  const handleSave = async (product: HomeCareProduct) => {
    const ok = await saveHomeCareProduct(product);
    if (ok) await refresh();
    return ok;
  };

  const handleDelete = async (product: HomeCareProduct) => {
    if (!product.id) return false;
    const ok = await deleteHomeCareProduct(product.id);
    if (ok) await refresh();
    return ok;
  };

  const atelierLine = ATELIER_LINE[line];

  return (
    <div className="space-y-12">
      {atelierLine && (
        <AtelierBuilder
          line={atelierLine}
          theme={theme}
          isAdmin={isAdmin}
          onRequireAdminAuth={onRequireAdminAuth}
          onGoToQuiz={onGoToQuiz}
          aromas={aromas}
        />
      )}

      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-[11px] font-semibold uppercase tracking-widest mb-2 ${
                isLight
                  ? 'bg-amber-100 text-[#926615] border-amber-300'
                  : 'bg-[#C9A84C]/15 border-[#C9A84C]/40 text-[#F0D080]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#C9A84C]" />
              <span>Catálogo {meta?.title || ''}</span>
            </div>
            <h2
              className={`text-2xl md:text-3xl font-bold font-serif-luxury ${
                isLight ? 'text-[#09090b]' : 'text-stone-100'
              }`}
            >
              {meta?.title}
            </h2>
            <p className={`text-sm mt-1 ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
              {meta?.subtitle}
            </p>
          </div>

          {isAdmin ? (
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#A07830] via-[#C9A84C] to-[#A07830] text-stone-950 border border-amber-300 shadow hover:brightness-110"
            >
              <Plus className="w-4 h-4" />
              Agregar producto
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onRequireAdminAuth?.()}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-semibold border ${
                isLight
                  ? 'border-stone-200 text-stone-500 hover:bg-stone-100'
                  : 'border-stone-800 text-stone-400 hover:bg-stone-800'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Admin
            </button>
          )}
        </div>

        {loading ? (
          <div
            className={`rounded-3xl border p-10 text-center text-sm ${
              isLight ? 'bg-white border-stone-200 text-stone-500' : 'bg-[#0e0e0e] border-stone-800 text-stone-400'
            }`}
          >
            Cargando catálogo...
          </div>
        ) : lineProducts.length === 0 ? (
          <div
            className={`rounded-3xl border p-10 text-center space-y-3 ${
              isLight ? 'bg-white border-stone-200' : 'bg-[#0e0e0e] border-stone-800'
            }`}
          >
            <PackageOpen className={`w-10 h-10 mx-auto ${isLight ? 'text-stone-300' : 'text-stone-600'}`} />
            <p className={`text-sm font-semibold ${isLight ? 'text-stone-700' : 'text-stone-300'}`}>
              Catálogo vacío
            </p>
            <p className={`text-xs max-w-md mx-auto ${isLight ? 'text-stone-500' : 'text-stone-500'}`}>
              {meta?.emptyHint}
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={openNew}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#A07830] via-[#C9A84C] to-[#A07830] text-stone-950 border border-amber-300"
              >
                <Plus className="w-4 h-4" />
                Crear el primero
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {lineProducts.map((product) => (
              <article
                key={product.id}
                className={`rounded-3xl border overflow-hidden flex flex-col ${
                  isLight ? 'bg-white border-stone-200' : 'bg-[#0e0e0e] border-stone-800'
                }`}
              >
                <div className={`relative aspect-4/3 ${isLight ? 'bg-stone-100' : 'bg-black/40'}`}>
                  {product.image ? (
                    <img
                      src={product.image}
                      alt={product.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain p-3"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <PackageOpen className={`w-8 h-8 ${isLight ? 'text-stone-300' : 'text-stone-600'}`} />
                    </div>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => openEdit(product)}
                      title="Editar producto"
                      className="absolute top-2 right-2 p-2 rounded-xl bg-black/75 text-[#F0D080] border border-[#C9A84C]/40 hover:bg-[#C9A84C] hover:text-stone-950 transition"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="p-4 space-y-2 flex-1 flex flex-col">
                  <h3 className={`text-sm font-bold font-serif-luxury ${isLight ? 'text-[#09090b]' : 'text-stone-100'}`}>
                    {product.name}
                  </h3>
                  {product.family && (
                    <span className={`text-[11px] font-semibold ${isLight ? 'text-[#926615]' : 'text-[#F0D080]'}`}>
                      {product.family}
                    </span>
                  )}
                  {product.notes.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {product.notes.slice(0, 6).map((note) => (
                        <span
                          key={note}
                          className={`text-[10px] px-1.5 py-0.5 rounded-md border ${
                            isLight
                              ? 'bg-stone-100 border-stone-200 text-stone-600'
                              : 'bg-[#181818] border-stone-800 text-stone-400'
                          }`}
                        >
                          {note}
                        </span>
                      ))}
                    </div>
                  )}
                  {product.description && (
                    <p className={`text-[11px] leading-relaxed ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
                      {product.description}
                    </p>
                  )}
                  <div className="mt-auto pt-2 flex items-center justify-between gap-2">
                    <span className={`text-[11px] font-semibold ${isLight ? 'text-stone-500' : 'text-stone-500'}`}>
                      {product.capacity || ''}
                    </span>
                    {product.price != null && (
                      <span className={`text-sm font-extrabold ${isLight ? 'text-[#926615]' : 'text-[#F0D080]'}`}>
                        {formatMoney(product.price, currency, settings)}
                      </span>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <HomeCareAdminModal
        isOpen={isEditorOpen}
        line={line}
        lineTitle={meta?.title || ''}
        product={editing || createEmptyProduct(line)}
        theme={theme}
        onClose={() => setIsEditorOpen(false)}
        onSave={handleSave}
        onDelete={handleDelete}
      />
    </div>
  );
};
