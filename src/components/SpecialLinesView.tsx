import React, { useEffect, useState } from 'react';
import { HomeCareAdminModal } from './HomeCareAdminModal';
import {
  HomeCareLine,
  HomeCareProduct,
  createEmptyProduct,
  deleteHomeCareProduct,
  loadHomeCareProducts,
  saveHomeCareProduct
} from '../services/homeCareStore';
import { formatMoney } from '../services/currencyStore';
import { useCurrency } from '../hooks/useCurrency';
import { Plus, Pencil, PackageOpen, ShieldCheck, Sparkles } from 'lucide-react';

interface SpecialLinesViewProps {
  theme?: 'light' | 'dark';
  isAdmin?: boolean;
  onRequireAdminAuth?: () => void;
}

const SPECIAL_LINES: Array<{ id: HomeCareLine; title: string; subtitle: string }> = [
  {
    id: 'textile',
    title: 'Perfumes para textiles',
    subtitle: 'Aromas para ropa, sábanas, cortinas y tapicería.'
  },
  {
    id: 'pet',
    title: 'Perfumes para mascotas',
    subtitle: 'Fragancias suaves para el cuidado y el aroma de tus mascotas.'
  },
  {
    id: 'barber',
    title: 'Barbería',
    subtitle: 'Aromas clásicos y frescos para el ritual de barbería.'
  }
];

export const SpecialLinesView: React.FC<SpecialLinesViewProps> = ({
  theme = 'dark',
  isAdmin = false,
  onRequireAdminAuth
}) => {
  const isLight = theme === 'light';
  const { currency, settings } = useCurrency();
  const [activeLine, setActiveLine] = useState<HomeCareLine>('textile');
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
  }, []);

  const meta = SPECIAL_LINES.find((item) => item.id === activeLine)!;
  const lineProducts = products.filter((product) => product.line === activeLine);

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

  return (
    <div className="space-y-8">
      <div className="text-center space-y-3">
        <div
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-semibold uppercase tracking-widest ${
            isLight
              ? 'bg-amber-100 text-[#926615] border-amber-300'
              : 'bg-[#C9A84C]/15 border-[#C9A84C]/40 text-[#F0D080]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-[#C9A84C]" />
          <span>Líneas Especiales</span>
        </div>
        <h1
          className={`text-3xl md:text-4xl font-extrabold font-serif-luxury tracking-tight ${
            isLight ? 'text-[#09090b]' : 'text-stone-100'
          }`}
        >
          Textiles, Mascotas y Barbería
        </h1>
        <p className={`max-w-2xl mx-auto text-sm ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>
          Catálogo y notas olfativas de cada línea especial. Elige una categoría para ver sus aromas.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        {SPECIAL_LINES.map((line) => (
          <button
            key={line.id}
            type="button"
            onClick={() => setActiveLine(line.id)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeLine === line.id
                ? 'bg-gradient-to-r from-[#C9A84C] to-[#F0D080] text-stone-950 font-bold shadow ring-1 ring-[#C9A84C]'
                : isLight
                ? 'bg-white border border-stone-200 text-stone-600 hover:border-amber-400'
                : 'bg-[#141414] border border-stone-800 text-stone-300 hover:border-[#C9A84C]/50'
            }`}
          >
            {line.title}
          </button>
        ))}
      </div>

      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className={`text-2xl font-bold font-serif-luxury ${isLight ? 'text-[#09090b]' : 'text-stone-100'}`}>
              {meta.title}
            </h2>
            <p className={`text-sm mt-1 ${isLight ? 'text-stone-600' : 'text-stone-400'}`}>{meta.subtitle}</p>
          </div>

          {isAdmin ? (
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#A07830] via-[#C9A84C] to-[#A07830] text-stone-950 border border-amber-300 shadow hover:brightness-110"
            >
              <Plus className="w-4 h-4" />
              Agregar perfume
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
              Aún no hay aromas publicados en esta línea. Agrégalos desde el panel de administrador.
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
                      {product.notes.slice(0, 8).map((note) => (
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
        line={activeLine}
        lineTitle={meta.title}
        product={editing || createEmptyProduct(activeLine)}
        theme={theme}
        onClose={() => setIsEditorOpen(false)}
        onSave={handleSave}
        onDelete={handleDelete}
      />
    </div>
  );
};
