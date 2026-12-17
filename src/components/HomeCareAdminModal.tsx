import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HomeCareLine, HomeCareProduct } from '../services/homeCareStore';
import { compressImage } from '../utils/imageCompressor';
import { removeUniformBackground } from '../utils/backgroundRemover';
import { X, Upload, Save, ImageIcon, Trash2, AlertCircle } from 'lucide-react';

interface HomeCareAdminModalProps {
  isOpen: boolean;
  line: HomeCareLine;
  lineTitle: string;
  product: HomeCareProduct | null;
  theme?: 'light' | 'dark';
  onClose: () => void;
  onSave: (product: HomeCareProduct) => Promise<boolean>;
  onDelete?: (product: HomeCareProduct) => Promise<boolean>;
}

export const HomeCareAdminModal: React.FC<HomeCareAdminModalProps> = ({
  isOpen,
  line,
  lineTitle,
  product,
  theme = 'dark',
  onClose,
  onSave,
  onDelete
}) => {
  const isLight = theme === 'light';
  const [name, setName] = useState('');
  const [family, setFamily] = useState('');
  const [notes, setNotes] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState('');
  const [price, setPrice] = useState('');
  const [capacity, setCapacity] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName(product?.name || '');
    setFamily(product?.family || '');
    setNotes((product?.notes || []).join(', '));
    setDescription(product?.description || '');
    setImage(product?.image || '');
    setPrice(product?.price != null ? String(product.price) : '');
    setCapacity(product?.capacity || '');
    setError(null);
  }, [isOpen, product]);

  if (!isOpen) return null;

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const reader = new FileReader();
      const raw = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const compressed = await compressImage(raw, 900, 900, 0.85);
      const cleaned = await removeUniformBackground(compressed || raw);
      setImage(cleaned || compressed || raw);
    } catch {
      setError('No se pudo procesar la imagen.');
    } finally {
      event.target.value = '';
    }
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      setError('Escribe el nombre del producto.');
      return;
    }
    setSaving(true);
    setError(null);

    const parsedPrice = price.trim() === '' ? null : Number(price.replace(/[^0-9.]/g, ''));
    const payload: HomeCareProduct = {
      id: product?.id || '',
      line,
      name: name.trim(),
      family: family.trim(),
      notes: notes
        .split(',')
        .map((note) => note.trim())
        .filter(Boolean),
      description: description.trim(),
      image: image.trim(),
      price: parsedPrice != null && Number.isFinite(parsedPrice) ? parsedPrice : null,
      capacity: capacity.trim()
    };

    const ok = await onSave(payload);
    setSaving(false);
    if (!ok) {
      setError('No se pudo guardar. Revisa tu sesión de administrador e intenta de nuevo.');
      return;
    }
    onClose();
  };

  const handleDelete = async () => {
    if (!product?.id || !onDelete) return;
    setSaving(true);
    const ok = await onDelete(product);
    setSaving(false);
    if (!ok) {
      setError('No se pudo eliminar el producto.');
      return;
    }
    onClose();
  };

  const inputClass = `w-full rounded-xl px-3 py-2 text-xs border focus:outline-none ${
    isLight
      ? 'bg-white border-stone-300 text-[#09090b] focus:border-amber-500'
      : 'bg-black/70 border-stone-700 text-stone-100 placeholder-stone-500 focus:border-[#C9A84C]'
  }`;
  const labelClass = `block text-[11px] font-bold uppercase tracking-wider mb-1 ${
    isLight ? 'text-stone-600' : 'text-[#F0D080]'
  }`;

  return createPortal(
    <div className="fixed inset-0 z-[130] flex items-center justify-center p-3 bg-black/80 backdrop-blur-md overflow-y-auto">
      <div
        className={`relative w-full max-w-lg rounded-3xl border shadow-2xl my-2 sm:my-6 flex flex-col max-h-[calc(100dvh-1.5rem)] ${
          isLight ? 'bg-white border-stone-200 text-[#09090b]' : 'bg-[#0c0c0c] border-stone-800 text-stone-100'
        }`}
        onClick={(event) => event.stopPropagation()}
      >
        <div
          className={`flex items-center justify-between px-5 py-4 border-b shrink-0 ${
            isLight ? 'border-stone-200' : 'border-stone-800'
          }`}
        >
          <div>
            <h3 className="text-sm font-bold font-serif-luxury">
              {product ? 'Editar producto' : 'Nuevo producto'}
            </h3>
            <p className={`text-[11px] ${isLight ? 'text-stone-500' : 'text-stone-400'}`}>{lineTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl border transition ${
              isLight
                ? 'border-stone-200 hover:bg-stone-100'
                : 'border-stone-800 hover:bg-stone-800'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className={labelClass}>Nombre</label>
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Ej: Vainilla & Ámbar"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Familia olfativa</label>
              <input
                type="text"
                value={family}
                onChange={(event) => setFamily(event.target.value)}
                placeholder="Ej: Dulce / Acaramelado"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Cantidad / presentación</label>
              <input
                type="text"
                value={capacity}
                onChange={(event) => setCapacity(event.target.value)}
                placeholder="Ej: 120 cc"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Precio base interno (COP)</label>
              <input
                type="text"
                inputMode="numeric"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                placeholder="Ej: 45000"
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label className={labelClass}>Notas (separadas por coma)</label>
              <input
                type="text"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="Ej: Vainilla, Ámbar, Sándalo"
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2">
              <label className={labelClass}>Descripción</label>
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={3}
                placeholder="Describe el aroma y su uso..."
                className={`${inputClass} resize-none`}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Foto</label>
            <div className="flex items-center gap-3">
              <div
                className={`w-20 h-20 rounded-2xl overflow-hidden border shrink-0 flex items-center justify-center ${
                  isLight ? 'bg-stone-100 border-stone-200' : 'bg-black/60 border-stone-700'
                }`}
              >
                {image ? (
                  <img src={image} alt="Producto" className="w-full h-full object-contain p-1" />
                ) : (
                  <ImageIcon className="w-6 h-6 text-stone-400" />
                )}
              </div>
              <div className="flex-1 space-y-2">
                <input
                  type="text"
                  value={image.startsWith('data:') ? '' : image}
                  onChange={(event) => setImage(event.target.value)}
                  placeholder="https://... o sube una imagen"
                  className={inputClass}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition ${
                      isLight
                        ? 'bg-stone-100 border-stone-200 hover:bg-stone-200'
                        : 'bg-stone-800 border-stone-700 hover:bg-stone-700'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5 text-[#C9A84C]" />
                    Subir imagen
                  </button>
                  {image && (
                    <button
                      type="button"
                      onClick={() => setImage('')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-red-500/30 text-red-400 hover:bg-red-500/10"
                    >
                      <X className="w-3 h-3" /> Quitar
                    </button>
                  )}
                </div>
                <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
              </div>
            </div>
          </div>

          {error && (
            <p className="flex items-center gap-1.5 text-[11px] text-rose-400">
              <AlertCircle className="w-3.5 h-3.5" />
              {error}
            </p>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            {product && onDelete ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold border border-red-500/40 text-red-400 hover:bg-red-500/10 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Eliminar
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className={`px-3 py-2 rounded-xl text-[11px] font-bold border ${
                  isLight ? 'border-stone-200 hover:bg-stone-100' : 'border-stone-700 hover:bg-stone-800'
                }`}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[11px] font-bold bg-gradient-to-r from-[#A07830] via-[#C9A84C] to-[#A07830] text-stone-950 border border-amber-300 shadow hover:brightness-110 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
