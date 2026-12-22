import React, { useState, useEffect, useRef } from 'react';
import { getSupabaseConfig, SUPABASE_SQL_SCHEMA, insertFragranceInSupabase, replaceFragranceInSupabase } from '../services/supabase';
import { CATALOG, CatalogFragrance } from '../data/fraganzaCatalog';
import { getPerfumeBottlePhoto, getAccordColor } from '../data/fragranceVisuals';
import { getCustomizedFragrance, saveAdminFragranceUpdate, getCustomizedCatalog, syncRemoteCatalogOverrides, canonicalizeNoteGroups, findFragranceByCode, normalizeFragranceCode, isDefaultMainCategory, fallbackMainCategoryForEnum } from '../services/catalogStore';
import { saveCatalogEntryMeta, getCustomAccordNames, saveCustomAccordNames } from '../services/appSettingsStore';
import { getCachedQuizConfig } from '../services/quizConfigStore';
import { getQuizFamilies } from '../data/quizConfig';
import { getFamilyLabel } from '../utils/familyLabels';
import { AdminQuizEditor } from './AdminQuizEditor';
import { AdminVisibilityManager } from './AdminVisibilityManager';
import { CodeConflictModal } from './CodeConflictModal';
import {
  Database,
  X,
  Copy,
  Check,
  Download,
  Server,
  FileCode,
  Layers,
  Sparkles,
  Search,
  ExternalLink,
  PlusCircle,
  HelpCircle,
  BookOpen,
  Send,
  Camera,
  Upload,
  Edit3,
  ListChecks,
  Image as ImageIcon
} from 'lucide-react';

interface SupabaseDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SupabaseDrawer: React.FC<SupabaseDrawerProps> = ({ isOpen, onClose }) => {
  const [copiedSchema, setCopiedSchema] = useState(false);
  const [copiedInsert, setCopiedInsert] = useState(false);
  const [copiedUpdate, setCopiedUpdate] = useState(false);
  const [activeTab, setActiveTab] = useState<'edit_existing' | 'quiz_editor' | 'visibility' | 'tutorial' | 'add_colonia' | 'schema' | 'architecture'>('edit_existing');
  const config = getSupabaseConfig();

  // State for Editing Existing Perfume (Identification, Photo & Notes)
  const [selectedFragranceCode, setSelectedFragranceCode] = useState<string>('D-001');
  const [editName, setEditName] = useState<string>('');
  const [editCode, setEditCode] = useState<string>('');
  const [editBrand, setEditBrand] = useState<string>('');
  const [editImageUrl, setEditImageUrl] = useState<string>('');
  const [editTopNotes, setEditTopNotes] = useState<string>('');
  const [editHeartNotes, setEditHeartNotes] = useState<string>('');
  const [editBaseNotes, setEditBaseNotes] = useState<string>('');
  const [editDescription, setEditDescription] = useState<string>('');
  const [editStatus, setEditStatus] = useState<string | null>(null);

  // Form state for adding new perfume
  const [formCode, setFormCode] = useState('C-075');
  const [formName, setFormName] = useState('');
  const [formBrand, setFormBrand] = useState('');
  const [formGender, setFormGender] = useState<'Caballero' | 'Dama' | 'Unisex'>('Caballero');
  const [formFamily, setFormFamily] = useState('Amaderada');
  const [formSubfamily, setFormSubfamily] = useState('Oriental Amaderada');
  const [formMainCat, setFormMainCat] = useState<string>('Amaderado / Oriental');
  const [formIntensity, setFormIntensity] = useState<'Suave' | 'Moderada' | 'Intensa' | 'Envolvente'>('Intensa');
  const [formTopNotes, setFormTopNotes] = useState('Bergamota, Pimienta Rosa, Cardamomo');
  const [formHeartNotes, setFormHeartNotes] = useState('Iris, Lavanda, Ámbar');
  const [formBaseNotes, setFormBaseNotes] = useState('Cedro, Vainilla, Cuero');
  const [formAccords, setFormAccords] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=600&q=80');
  const [formArea, setFormArea] = useState<'inspiracion' | 'original' | 'ambos'>('inspiracion');
  const [formAvailable, setFormAvailable] = useState(true);
  const [insertStatus, setInsertStatus] = useState<string | null>(null);

  // Aviso de código repetido (reemplazar ficha existente o reintentar).
  const [codeConflict, setCodeConflict] = useState<{
    mode: 'insert' | 'edit';
    code: string;
    existingCode: string;
    existingName: string;
    existingBrand?: string;
  } | null>(null);
  const [isResolvingConflict, setIsResolvingConflict] = useState(false);
  const formCodeRef = useRef<HTMLInputElement | null>(null);
  const editCodeRef = useRef<HTMLInputElement | null>(null);

  // Sync edit form with selected fragrance
  useEffect(() => {
    const f = getCustomizedFragrance(selectedFragranceCode);
    if (f) {
      setEditName(f.name || '');
      setEditCode(f.code || selectedFragranceCode);
      setEditBrand(f.brand || '');
      setEditImageUrl(f.image || '');
      setEditTopNotes((f.pyramid.top || []).join(', '));
      setEditHeartNotes((f.pyramid.heart || []).join(', '));
      setEditBaseNotes((f.pyramid.base || []).join(', '));
      setEditDescription(f.description || '');
      setEditStatus(null);
    }
  }, [selectedFragranceCode, isOpen]);

  if (!isOpen) return null;

  const handleCopySchema = () => {
    navigator.clipboard.writeText(SUPABASE_SQL_SCHEMA);
    setCopiedSchema(true);
    setTimeout(() => setCopiedSchema(false), 2000);
  };

  const handleDownloadFile = (filename: string, content: string, type: string) => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadJSON = () => {
    handleDownloadFile(
      'fraganza_catalog_207_perfumes.json',
      JSON.stringify(getCustomizedCatalog(), null, 2),
      'application/json'
    );
  };

  const handleDownloadSchemaSQL = () => {
    handleDownloadFile('fraganza_supabase_schema.sql', SUPABASE_SQL_SCHEMA, 'text/plain');
  };

  const parseFormAccords = () => {
    return formAccords
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean)
      .map((name, index) => {
        const palette = getAccordColor(name);
        return {
          name: name.toLowerCase(),
          color: palette.color,
          textColor: palette.textColor,
          percentage: Math.max(40, 100 - index * 10)
        };
      });
  };

  const generatedSQLInsert = `INSERT INTO public.fragrances (
    code, name, brand, gender, family, subfamily, main_category, intensity, 
    top_notes, heart_notes, base_notes, all_notes, description, image_url, main_accords, appearance
) VALUES (
    '${formCode}',
    '${formName.replace(/'/g, "''") || 'Nuevo Perfume'}',
    '${formBrand.replace(/'/g, "''") || 'Marca'}',
    '${formGender}'::public.gender_type,
    '${formFamily}',
    '${formSubfamily}',
    '${isDefaultMainCategory(formMainCat) ? formMainCat : fallbackMainCategoryForEnum(formMainCat)}'::public.main_category_type,
    '${formIntensity}'::public.intensity_level,
    '{${formTopNotes.split(',').map(s => `"${s.trim()}"`).join(',')}}'::text[],
    '{${formHeartNotes.split(',').map(s => `"${s.trim()}"`).join(',')}}'::text[],
    '{${formBaseNotes.split(',').map(s => `"${s.trim()}"`).join(',')}}'::text[],
    '{${[...formTopNotes.split(','), ...formHeartNotes.split(','), ...formBaseNotes.split(',')].map(s => `"${s.trim()}"`).join(',')}}'::text[],
    '${formDescription.replace(/'/g, "''") || 'Descripción sensorial del perfume.'}',
    '${formImageUrl}',
    '${JSON.stringify(parseFormAccords())}'::jsonb,
    '${JSON.stringify(isDefaultMainCategory(formMainCat) ? {} : { customMainCategory: formMainCat })}'::jsonb
);`;

  const handleCopyInsert = () => {
    navigator.clipboard.writeText(generatedSQLInsert);
    setCopiedInsert(true);
    setTimeout(() => setCopiedInsert(false), 2000);
  };

  const buildColoniaPayload = (code: string): Record<string, any> => {
    // Unifica las grafías antes de guardar para no crear notas repetidas.
    const [topNotes, heartNotes, baseNotes] = canonicalizeNoteGroups([
      formTopNotes.split(',').map((s) => s.trim()),
      formHeartNotes.split(',').map((s) => s.trim()),
      formBaseNotes.split(',').map((s) => s.trim())
    ]);
    const payload: Record<string, any> = {
      code,
      name: formName,
      brand: formBrand,
      gender: formGender,
      family: formFamily,
      subfamily: formSubfamily,
      // El enum de Supabase solo admite las cuatro familias históricas; las
      // nuevas se guardan en `appearance.customMainCategory`.
      main_category: isDefaultMainCategory(formMainCat)
        ? formMainCat
        : fallbackMainCategoryForEnum(formMainCat),
      intensity: formIntensity,
      top_notes: topNotes,
      heart_notes: heartNotes,
      base_notes: baseNotes,
      all_notes: Array.from(new Set([...topNotes, ...heartNotes, ...baseNotes])),
      description: formDescription,
      image_url: formImageUrl
    };
    if (!isDefaultMainCategory(formMainCat)) {
      payload.appearance = { customMainCategory: formMainCat };
    }

    const accordPayload = parseFormAccords();
    if (accordPayload.length > 0) {
      payload.main_accords = accordPayload;
      const merged = Array.from(
        new Set([...getCustomAccordNames(), ...accordPayload.map((acc) => acc.name)])
      );
      saveCustomAccordNames(merged).catch(() => {});
    }
    return payload;
  };

  const saveColonia = async (
    mode: 'insert' | 'replace',
    code: string,
    existingCode?: string
  ) => {
    if (config.isConfigured) {
      setInsertStatus('Guardando en Supabase...');
      try {
        const payload = buildColoniaPayload(code);
        const ok =
          mode === 'replace' && existingCode
            ? await replaceFragranceInSupabase(existingCode, payload)
            : await insertFragranceInSupabase(payload);

        if (ok) {
          await saveCatalogEntryMeta(code, {
            area: formArea,
            available: formAvailable
          });
          await syncRemoteCatalogOverrides();
          window.dispatchEvent(new CustomEvent('fraganza_catalog_updated'));
          setInsertStatus(
            mode === 'replace'
              ? `¡Perfume con código ${code} reemplazado con éxito en Supabase y en toda la web!`
              : '¡Perfume guardado exitosamente en Supabase y agregado al área seleccionada!'
          );
        } else {
          setInsertStatus('No se pudo guardar en Supabase. Inicia sesión como administrador y revisa la consola; también puedes usar el comando SQL generado abajo.');
        }
      } catch (err) {
        setInsertStatus('Error de conexión con Supabase. Usa el comando SQL generado abajo.');
      }
    } else {
      setInsertStatus('Supabase no está configurado en .env. Puedes copiar el comando SQL abajo y pegarlo en app.supabase.com');
    }
  };

  const handleSaveColonia = async () => {
    if (!formName.trim() || !formBrand.trim()) {
      alert('Por favor ingresa al menos el Nombre y la Marca del perfume.');
      return;
    }

    const code = normalizeFragranceCode(formCode);
    if (!code) {
      alert('Por favor ingresa el Código del perfume.');
      return;
    }

    // El código no puede repetirse: si ya existe se pregunta si reemplazar o
    // reintentar con otro código.
    const conflict = findFragranceByCode(code);
    if (conflict) {
      setCodeConflict({
        mode: 'insert',
        code,
        existingCode: conflict.code,
        existingName: conflict.name,
        existingBrand: conflict.brand
      });
      return;
    }

    await saveColonia('insert', code);
  };

  const catalogList = getCustomizedCatalog();
  const currentEditFragrance = getCustomizedFragrance(selectedFragranceCode);

  const handleEditFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEditImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const applyExistingFragranceSave = async (targetCode: string, codeValue: string) => {
    const cleanArray = (str: string) =>
      str.split(',').map((s) => s.trim()).filter((s) => s.length > 0);
    const top = cleanArray(editTopNotes);
    const heart = cleanArray(editHeartNotes);
    const base = cleanArray(editBaseNotes);
    const all = Array.from(new Set([...top, ...heart, ...base]));

    await saveAdminFragranceUpdate(targetCode, {
      name: editName.trim() || undefined,
      code: codeValue,
      brand: editBrand.trim() || undefined,
      image: editImageUrl.trim() || undefined,
      pyramid: { top, heart, base },
      allNotes: all,
      description: editDescription.trim() || undefined,
    });

    // `saveAdminFragranceUpdate` ya empuja el cambio a Supabase a través de la
    // Edge Function `catalog-admin`. Antes había aquí un PATCH directo con la
    // clave anónima que RLS rechazaba en silencio.

    setEditStatus(`¡Nombre, casa, código y notas del perfume ${editName || targetCode} guardados con éxito en la subbase y en toda la web!`);
    setTimeout(() => setEditStatus(null), 3500);
  };

  const handleSaveExistingFragrance = async () => {
    const currentCode = normalizeFragranceCode(selectedFragranceCode);
    const nextCode = normalizeFragranceCode(editCode) || currentCode;

    if (nextCode !== currentCode) {
      const conflict = findFragranceByCode(nextCode, currentCode);
      if (conflict) {
        setCodeConflict({
          mode: 'edit',
          code: nextCode,
          existingCode: conflict.code,
          existingName: conflict.name,
          existingBrand: conflict.brand
        });
        return;
      }
    }

    await applyExistingFragranceSave(selectedFragranceCode, nextCode);
  };

  const handleRetryCodeConflict = () => {
    const mode = codeConflict?.mode;
    setCodeConflict(null);
    setTimeout(() => {
      const ref = mode === 'edit' ? editCodeRef : formCodeRef;
      ref.current?.focus();
      ref.current?.select();
    }, 30);
  };

  const handleReplaceCodeConflict = async () => {
    if (!codeConflict || isResolvingConflict) return;
    const conflict = codeConflict;
    setIsResolvingConflict(true);
    try {
      setCodeConflict(null);
      if (conflict.mode === 'edit') {
        setEditCode(conflict.code);
        await applyExistingFragranceSave(conflict.existingCode, conflict.code);
      } else {
        setFormCode(conflict.code);
        await saveColonia('replace', conflict.code, conflict.existingCode);
      }
    } finally {
      setIsResolvingConflict(false);
    }
  };

  const generatedSQLUpdate = `UPDATE public.fragrances
SET 
  name = '${editName.replace(/'/g, "''")}',
  brand = '${editBrand.replace(/'/g, "''")}',
  code = '${editCode.replace(/'/g, "''")}',
  image_url = '${editImageUrl || (currentEditFragrance ? getPerfumeBottlePhoto(currentEditFragrance.name, currentEditFragrance.gender, currentEditFragrance.image, currentEditFragrance.code) : '')}',
  top_notes = '{${editTopNotes.split(',').map((s) => `"${s.trim()}"`).filter(Boolean).join(',')}}'::text[],
  heart_notes = '{${editHeartNotes.split(',').map((s) => `"${s.trim()}"`).filter(Boolean).join(',')}}'::text[],
  base_notes = '{${editBaseNotes.split(',').map((s) => `"${s.trim()}"`).filter(Boolean).join(',')}}'::text[],
  all_notes = '{${[...editTopNotes.split(','), ...editHeartNotes.split(','), ...editBaseNotes.split(',')].map((s) => `"${s.trim()}"`).filter(Boolean).join(',')}}'::text[]
WHERE code = '${selectedFragranceCode}';`;

  const handleCopyUpdate = () => {
    navigator.clipboard.writeText(generatedSQLUpdate);
    setCopiedUpdate(true);
    setTimeout(() => setCopiedUpdate(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-4xl bg-[#0e0e0e] border border-[#C9A84C]/40 rounded-3xl shadow-2xl p-4 sm:p-6 md:p-8 space-y-6 max-h-[calc(100dvh-1.5rem)] sm:max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-3 right-3 sm:top-4 sm:right-4 p-2 text-stone-400 hover:text-stone-100 bg-black rounded-full border border-stone-800 transition-colors z-10"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="flex items-start gap-3 pr-10">
          <div className="w-10 h-10 rounded-xl bg-[#C9A84C]/20 border border-[#C9A84C]/40 flex items-center justify-center text-[#F0D080] shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl md:text-2xl font-bold font-serif-luxury text-stone-100 leading-tight">
              Gestor de Base de Datos Supabase (Fraganza)
            </h3>
            <p className="text-[11px] sm:text-xs text-stone-400 leading-relaxed">
              Acceso a tu panel, tutorial para añadir colonias nuevas y esquema relacional
            </p>
          </div>
        </div>

        {/* Status card */}
        <div className="p-4 rounded-2xl bg-[#141414] border border-stone-800 space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="text-xs uppercase tracking-wider text-stone-400 font-bold flex items-center gap-2">
              <Server className="w-4 h-4 text-[#C9A84C]" /> Estado de Conexión:
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                config.isConfigured
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                  : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
              }`}
            >
              {config.isConfigured ? 'Conectado en Vivo a Supabase' : 'Catálogo Local Activo (207 Perfumes)'}
            </span>
          </div>
          <p className="text-xs text-stone-300">
            {config.isConfigured
              ? `Conectado al proyecto: ${config.url}`
              : 'La aplicación opera con los 207 perfumes del catálogo base en memoria. Para conectar tu base de datos de producción, añade VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY.'}
          </p>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-stone-800 pb-2">
          <button
            onClick={() => setActiveTab('edit_existing')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'edit_existing'
                ? 'bg-[#C9A84C] text-stone-950 shadow-md'
                : 'text-stone-400 hover:text-stone-200 bg-stone-900/60'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Colocar Fotos & Notas (Catálogo)</span>
          </button>

          <button
            onClick={() => setActiveTab('quiz_editor')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'quiz_editor'
                ? 'bg-[#C9A84C] text-stone-950 shadow-md'
                : 'text-stone-400 hover:text-stone-200 bg-stone-900/60'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5" />
            <span>Editar Test Inteligente</span>
          </button>

          <button
            onClick={() => setActiveTab('visibility')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'visibility'
                ? 'bg-[#C9A84C] text-stone-950 shadow-md'
                : 'text-stone-400 hover:text-stone-200 bg-stone-900/60'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Rubros & Stock</span>
          </button>

          <button
            onClick={() => setActiveTab('tutorial')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'tutorial'
                ? 'bg-[#C9A84C] text-stone-950 shadow-md'
                : 'text-stone-400 hover:text-stone-200 bg-stone-900/60'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Tutorial: ¿Cómo acceder a Supabase?</span>
          </button>

          <button
            onClick={() => setActiveTab('add_colonia')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'add_colonia'
                ? 'bg-[#C9A84C] text-stone-950 shadow-md'
                : 'text-stone-400 hover:text-stone-200 bg-stone-900/60'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Agregar Nueva Colonia (Formulario)</span>
          </button>

          <button
            onClick={() => setActiveTab('schema')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'schema'
                ? 'bg-[#C9A84C] text-stone-950 shadow-md'
                : 'text-stone-400 hover:text-stone-200 bg-stone-900/60'
            }`}
          >
            <FileCode className="w-3.5 h-3.5" />
            <span>Script SQL (schema.sql)</span>
          </button>

          <button
            onClick={() => setActiveTab('architecture')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'architecture'
                ? 'bg-[#C9A84C] text-stone-950 shadow-md'
                : 'text-stone-400 hover:text-stone-200 bg-stone-900/60'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Estructura de Tablas</span>
          </button>
        </div>

        {/* TAB: EDITAR TEST INTELIGENTE (PREGUNTAS Y OPCIONES) */}
        {activeTab === 'quiz_editor' && <AdminQuizEditor />}

        {/* TAB: RUBROS, PESTAÑAS Y STOCK */}
        {activeTab === 'visibility' && <AdminVisibilityManager />}

        {/* TAB: COLOCAR FOTOS Y NOTAS (ADMINISTRADOR) */}
        {activeTab === 'edit_existing' && (
          <div className="space-y-5 animate-in fade-in duration-200">
            <div className="p-4 rounded-2xl bg-[#141414] border border-[#C9A84C]/30 space-y-1">
              <h4 className="text-sm font-bold text-stone-100 flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#F0D080]" />
                <span>Gestor de Fotos Reales y Notas para Perfumes Existentes</span>
              </h4>
              <p className="text-xs text-stone-400">
                Selecciona cualquier perfume del catálogo para subir su foto real y editar las notas de su pirámide olfativa. Los cambios se sincronizan en vivo y generan el comando de actualización para Supabase.
              </p>
            </div>

            {/* Perfume Selector */}
            <div className="p-4 rounded-2xl bg-[#121212] border border-stone-800 space-y-2">
              <label className="text-xs font-semibold text-[#F0D080] block">
                Selecciona la Fragancia a Modificar:
              </label>
              <select
                value={selectedFragranceCode}
                onChange={(e) => setSelectedFragranceCode(e.target.value)}
                className="w-full bg-black/80 border border-stone-700 text-stone-100 rounded-xl p-3 text-xs focus:border-[#C9A84C] focus:outline-none"
              >
                {catalogList.map((f) => (
                  <option key={f.code} value={f.code}>
                    {f.code} - {f.name} ({f.brand} · {f.gender})
                  </option>
                ))}
              </select>
            </div>

            {currentEditFragrance && (
              <div className="p-5 rounded-2xl bg-[#141414] border border-stone-800 space-y-5">
                {/* Perfume Identification (Name, Original House/Brand, Code) */}
                <div className="p-4 rounded-xl bg-stone-900/60 border border-stone-800 space-y-3">
                  <div className="flex items-center gap-2">
                    <Edit3 className="w-4 h-4 text-[#F0D080]" />
                    <span className="text-xs font-bold text-stone-200">
                      Identificación Oficial (Nombre, Casa Perfumera y Código)
                    </span>
                  </div>
                  <p className="text-[11px] text-stone-400">
                    Fraganza es la tienda que los distribuye. Aquí puedes cambiar el nombre real del perfume (ej. <span className="text-stone-300">Nitro Intense</span>), la casa que lo originó (ej. <span className="text-[#F0D080]">Dumont</span>, <span className="text-[#F0D080]">Dior</span>, <span className="text-[#F0D080]">Creed</span>) y el código.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div>
                      <label className="text-[11px] text-[#F0D080] font-semibold block mb-1">
                        Nombre de la Fragancia:
                      </label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Ej. Nitro Intense"
                        className="w-full bg-black/80 border border-stone-700 rounded-xl px-3 py-2 text-xs text-stone-100 focus:outline-none focus:border-[#C9A84C]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-[#F0D080] font-semibold block mb-1">
                        Casa Perfumera / Creador:
                      </label>
                      <input
                        type="text"
                        value={editBrand}
                        onChange={(e) => setEditBrand(e.target.value)}
                        placeholder="Ej. Dumont, Carolina Herrera, Creed"
                        className="w-full bg-black/80 border border-stone-700 rounded-xl px-3 py-2 text-xs text-stone-100 focus:outline-none focus:border-[#C9A84C]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-[#F0D080] font-semibold block mb-1">
                        Código Fraganza:
                      </label>
                      <input
                        ref={editCodeRef}
                        type="text"
                        value={editCode}
                        onChange={(e) => setEditCode(e.target.value.toUpperCase())}
                        placeholder="Ej. C-015, D-008"
                        className="w-full bg-black/80 border border-stone-700 rounded-xl px-3 py-2 text-xs font-mono font-bold text-stone-100 focus:outline-none focus:border-[#C9A84C]"
                      />
                    </div>
                  </div>
                </div>

                {/* Photo Upload & Preview */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                  <div className="sm:col-span-4 relative aspect-square rounded-2xl overflow-hidden bg-white dark:bg-black border border-[#C9A84C]/40 p-2 flex items-center justify-center">
                    <img
                      src={
                        editImageUrl ||
                        getPerfumeBottlePhoto(
                          currentEditFragrance.name,
                          currentEditFragrance.gender,
                          currentEditFragrance.image,
                          currentEditFragrance.code
                        )
                      }
                      alt={currentEditFragrance.name}
                      className="w-full h-full object-contain mix-blend-multiply dark:mix-blend-normal"
                    />
                    <span className="absolute bottom-1.5 left-1.5 right-1.5 bg-black/80 text-[9px] text-stone-300 py-0.5 text-center rounded font-mono">
                      Foto Actual
                    </span>
                  </div>

                  <div className="sm:col-span-8 space-y-3">
                    <div>
                      <label className="block text-[11px] text-stone-300 font-semibold mb-1">
                        Subir foto real desde tu dispositivo:
                      </label>
                      <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-stone-900 border border-stone-700 hover:border-[#C9A84C] text-xs text-stone-200 hover:text-white transition w-full justify-center">
                        <Upload className="w-4 h-4 text-[#F0D080]" />
                        <span>Elegir Foto Real (PNG, JPG, WEBP)</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleEditFileUpload}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div>
                      <label className="block text-[11px] text-stone-300 font-semibold mb-1">
                        O ingresar URL directa de la fotografía:
                      </label>
                      <input
                        type="text"
                        value={editImageUrl}
                        onChange={(e) => setEditImageUrl(e.target.value)}
                        placeholder="https://ejemplo.com/foto-real.jpg"
                        className="w-full bg-black/80 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 placeholder-stone-600 focus:outline-none focus:border-[#C9A84C]"
                      />
                    </div>
                  </div>
                </div>

                {/* Notes editing */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
                  <div>
                    <label className="text-[#F0D080] font-semibold block mb-1">
                      Salida (Top Notes):
                    </label>
                    <input
                      type="text"
                      value={editTopNotes}
                      onChange={(e) => setEditTopNotes(e.target.value)}
                      placeholder="Bergamota, Mandarina"
                      className="w-full bg-black/80 border border-stone-800 rounded-xl p-2.5 text-stone-100 focus:border-[#C9A84C] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-rose-300 font-semibold block mb-1">
                      Corazón (Heart Notes):
                    </label>
                    <input
                      type="text"
                      value={editHeartNotes}
                      onChange={(e) => setEditHeartNotes(e.target.value)}
                      placeholder="Rosa, Jazmín"
                      className="w-full bg-black/80 border border-stone-800 rounded-xl p-2.5 text-stone-100 focus:border-rose-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="text-amber-300 font-semibold block mb-1">
                      Fondo (Base Notes):
                    </label>
                    <input
                      type="text"
                      value={editBaseNotes}
                      onChange={(e) => setEditBaseNotes(e.target.value)}
                      placeholder="Vainilla, Ámbar"
                      className="w-full bg-black/80 border border-stone-800 rounded-xl p-2.5 text-stone-100 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Description */}
                <div className="space-y-1.5 text-xs">
                  <label className="text-stone-300 font-semibold block">
                    Descripción Sensorial:
                  </label>
                  <textarea
                    rows={2}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="w-full bg-black/80 border border-stone-800 rounded-xl p-2.5 text-stone-100 focus:border-[#C9A84C] focus:outline-none resize-none"
                  />
                </div>

                {/* Save button & Status */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleSaveExistingFragrance}
                    className="w-full sm:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-[#C9A84C] to-[#F0D080] text-stone-950 font-bold text-xs uppercase tracking-wider shadow hover:brightness-110 transition flex items-center justify-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    <span>Guardar Foto & Notas ({selectedFragranceCode})</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyUpdate}
                    className="w-full sm:w-auto px-4 py-3 rounded-xl bg-stone-900 border border-stone-700 text-stone-300 hover:text-white text-xs font-semibold flex items-center justify-center gap-2 transition"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#F0D080]" />
                    <span>{copiedUpdate ? '¡SQL Copiado!' : 'Copiar Comando SQL para Supabase'}</span>
                  </button>
                </div>

                {editStatus && (
                  <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/50 text-emerald-200 text-xs font-semibold flex items-center gap-2">
                    <Check className="w-4 h-4 text-emerald-400" />
                    <span>{editStatus}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 1: TUTORIAL PASO A PASO */}
        {activeTab === 'tutorial' && (
          <div className="space-y-4 text-xs text-stone-300 animate-in fade-in duration-200">
            <div className="p-4 rounded-2xl bg-[#141414] border border-[#C9A84C]/30 space-y-3">
              <h4 className="text-sm font-bold font-serif-luxury text-[#F0D080] flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                <span>Paso a Paso para Administrar tus Perfumes en Supabase</span>
              </h4>
              <p className="leading-relaxed">
                Supabase te proporciona una base de datos PostgreSQL en la nube con una interfaz visual similar a Excel y una consola SQL. Sigue estos 4 pasos para gestionar o agregar colonias nuevas:
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Step 1 */}
              <div className="p-4 rounded-2xl bg-[#121212] border border-stone-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#C9A84C]/20 text-[#F0D080] font-mono font-bold text-[10px]">
                    PASO 1
                  </span>
                  <a
                    href="https://supabase.com/dashboard"
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] text-[#C9A84C] hover:underline flex items-center gap-1"
                  >
                    <span>Ir a Supabase</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <h5 className="font-bold text-stone-100 text-sm">Entrar a tu Dashboard</h5>
                <p className="text-stone-400 text-[11px] leading-relaxed">
                  Ingresa en <strong className="text-stone-200">supabase.com/dashboard</strong> e inicia sesión con tu cuenta de GitHub o tu correo institucional (<code>mariacamila.jaimes@unet.edu.ve</code>). Selecciona o crea tu proyecto "Fraganza".
                </p>
              </div>

              {/* Step 2 */}
              <div className="p-4 rounded-2xl bg-[#121212] border border-stone-800 space-y-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#C9A84C]/20 text-[#F0D080] font-mono font-bold text-[10px]">
                  PASO 2
                </span>
                <h5 className="font-bold text-stone-100 text-sm">Crear las Tablas con el SQL Editor</h5>
                <p className="text-stone-400 text-[11px] leading-relaxed">
                  En el menú lateral izquierdo de Supabase, haz clic en el icono <strong>SQL Editor (&gt;_)</strong>. Pega el contenido de la pestaña <strong>"Script SQL (schema.sql)"</strong> y pulsa el botón verde <strong>"Run"</strong>.
                </p>
              </div>

              {/* Step 3 */}
              <div className="p-4 rounded-2xl bg-[#121212] border border-stone-800 space-y-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#C9A84C]/20 text-[#F0D080] font-mono font-bold text-[10px]">
                  PASO 3
                </span>
                <h5 className="font-bold text-stone-100 text-sm">Agregar Colonias en el Table Editor</h5>
                <p className="text-stone-400 text-[11px] leading-relaxed">
                  En la barra lateral izquierda, abre el <strong>Table Editor</strong> (icono de tabla) y haz clic sobre la tabla <code>fragrances</code>. Verás todas las filas. Para agregar una colonia nueva, haz clic en <strong>"Insert row"</strong>, escribe los datos y guarda.
                </p>
              </div>

              {/* Step 4 */}
              <div className="p-4 rounded-2xl bg-[#121212] border border-stone-800 space-y-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[#C9A84C]/20 text-[#F0D080] font-mono font-bold text-[10px]">
                  PASO 4
                </span>
                <h5 className="font-bold text-stone-100 text-sm">Vincular con tu Página Web</h5>
                <p className="text-stone-400 text-[11px] leading-relaxed">
                  En Supabase ve a <strong>Project Settings &gt; API</strong>. Copia la <code>URL</code> y la <code>anon public key</code>. Añádelas en el archivo <code>.env</code> de tu app para que la web lea y escriba en vivo.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: FORMULARIO AGREGAR COLONIA */}
        {activeTab === 'add_colonia' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <div className="p-4 rounded-2xl bg-[#141414] border border-[#C9A84C]/30 space-y-1">
              <h4 className="text-sm font-bold text-stone-100">
                Formulario de Nueva Fragancia para Catálogo
              </h4>
              <p className="text-xs text-stone-400">
                Rellena los datos para generar el comando SQL o insertarlo directamente si Supabase está conectado.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-stone-400 font-semibold block mb-1">Código del Catálogo</label>
                <input
                  ref={formCodeRef}
                  type="text"
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                  placeholder="Ej: C-075, D-106, U-029"
                  className="w-full bg-[#121212] border border-stone-800 rounded-xl p-2.5 text-stone-100 focus:border-[#C9A84C] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-stone-400 font-semibold block mb-1">Nombre del Perfume</label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Ej: Grand Soir, Hacivat, Delina Exclusif"
                  className="w-full bg-[#121212] border border-stone-800 rounded-xl p-2.5 text-stone-100 focus:border-[#C9A84C] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-stone-400 font-semibold block mb-1">Marca / Diseñador</label>
                <input
                  type="text"
                  value={formBrand}
                  onChange={(e) => setFormBrand(e.target.value)}
                  placeholder="Ej: Maison Francis Kurkdjian, Nishane"
                  className="w-full bg-[#121212] border border-stone-800 rounded-xl p-2.5 text-stone-100 focus:border-[#C9A84C] focus:outline-none"
                />
              </div>

              <div>
                <label className="text-stone-400 font-semibold block mb-1">Género</label>
                <select
                  value={formGender}
                  onChange={(e) => setFormGender(e.target.value as any)}
                  className="w-full bg-[#121212] border border-stone-800 rounded-xl p-2.5 text-stone-100 focus:border-[#C9A84C] focus:outline-none"
                >
                  <option value="Caballero">Caballero</option>
                  <option value="Dama">Dama</option>
                  <option value="Unisex">Unisex</option>
                </select>
              </div>

              <div>
                <label className="text-stone-400 font-semibold block mb-1">Familia Principal</label>
                <select
                  value={formMainCat}
                  onChange={(e) => setFormMainCat(e.target.value)}
                  className="w-full bg-[#121212] border border-stone-800 rounded-xl p-2.5 text-stone-100 focus:border-[#C9A84C] focus:outline-none"
                >
                  {getQuizFamilies(getCachedQuizConfig()).map((family) => (
                    <option key={family.id} value={family.id}>
                      {getFamilyLabel(family.id)}
                    </option>
                  ))}
                  {!getQuizFamilies(getCachedQuizConfig()).some(
                    (family) => family.id === formMainCat
                  ) && (
                    <option value={formMainCat}>{getFamilyLabel(formMainCat)}</option>
                  )}
                </select>
              </div>

              <div>
                <label className="text-stone-400 font-semibold block mb-1">Intensidad</label>
                <select
                  value={formIntensity}
                  onChange={(e) => setFormIntensity(e.target.value as any)}
                  className="w-full bg-[#121212] border border-stone-800 rounded-xl p-2.5 text-stone-100 focus:border-[#C9A84C] focus:outline-none"
                >
                  <option value="Suave">Suave</option>
                  <option value="Moderada">Moderada</option>
                  <option value="Intensa">Intensa</option>
                  <option value="Envolvente">Envolvente</option>
                </select>
              </div>

              <div>
                <label className="text-stone-400 font-semibold block mb-1">Área del Catálogo</label>
                <select
                  value={formArea}
                  onChange={(e) => setFormArea(e.target.value as 'inspiracion' | 'original' | 'ambos')}
                  className="w-full bg-[#121212] border border-stone-800 rounded-xl p-2.5 text-stone-100 focus:border-[#C9A84C] focus:outline-none"
                >
                  <option value="inspiracion">Inspiraciones (con test)</option>
                  <option value="ambos">Ambas (Inspiraciones y Originales)</option>
                  <option value="original">Originales (solo catálogo)</option>
                </select>
              </div>

              <div>
                <label className="text-stone-400 font-semibold block mb-1">Disponibilidad</label>
                <select
                  value={formAvailable ? 'si' : 'no'}
                  onChange={(e) => setFormAvailable(e.target.value === 'si')}
                  className="w-full bg-[#121212] border border-stone-800 rounded-xl p-2.5 text-stone-100 focus:border-[#C9A84C] focus:outline-none"
                >
                  <option value="si">Disponible (visible al cliente)</option>
                  <option value="no">Agotado (oculto al cliente)</option>
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="text-stone-400 font-semibold block mb-1">
                  Notas de Salida (separadas por comas)
                </label>
                <input
                  type="text"
                  value={formTopNotes}
                  onChange={(e) => setFormTopNotes(e.target.value)}
                  className="w-full bg-[#121212] border border-stone-800 rounded-xl p-2.5 text-stone-100 focus:border-[#C9A84C] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="text-stone-400 font-semibold block mb-1">
                  Notas de Corazón (separadas por comas)
                </label>
                <input
                  type="text"
                  value={formHeartNotes}
                  onChange={(e) => setFormHeartNotes(e.target.value)}
                  className="w-full bg-[#121212] border border-stone-800 rounded-xl p-2.5 text-stone-100 focus:border-[#C9A84C] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="text-stone-400 font-semibold block mb-1">
                  Notas de Fondo (separadas por comas)
                </label>
                <input
                  type="text"
                  value={formBaseNotes}
                  onChange={(e) => setFormBaseNotes(e.target.value)}
                  className="w-full bg-[#121212] border border-stone-800 rounded-xl p-2.5 text-stone-100 focus:border-[#C9A84C] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="text-stone-400 font-semibold block mb-1">
                  Acordes Principales (separados por comas, opcional)
                </label>
                <input
                  type="text"
                  value={formAccords}
                  onChange={(e) => setFormAccords(e.target.value)}
                  placeholder="Ej: amaderado, cálido especiado, dulce, cítrico"
                  className="w-full bg-[#121212] border border-stone-800 rounded-xl p-2.5 text-stone-100 placeholder-stone-600 focus:border-[#C9A84C] focus:outline-none"
                />
                <p className="text-[11px] text-stone-500 mt-1">
                  Si los dejas vacío, se calculan automáticamente a partir de las notas.
                </p>
              </div>

              <div className="sm:col-span-3">
                <label className="text-stone-400 font-semibold block mb-1">
                  Descripción Sensorial (¿A qué huele?)
                </label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Ej: Perfume amaderado oriental con estela opulenta de ámbar cálido y vainilla dorada..."
                  className="w-full bg-[#121212] border border-stone-800 rounded-xl p-2.5 text-stone-100 focus:border-[#C9A84C] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="text-stone-400 font-semibold block mb-1">URL de la Foto del Frasco</label>
                <input
                  type="text"
                  value={formImageUrl}
                  onChange={(e) => setFormImageUrl(e.target.value)}
                  className="w-full bg-[#121212] border border-stone-800 rounded-xl p-2.5 text-stone-100 focus:border-[#C9A84C] focus:outline-none text-xs"
                />
              </div>
            </div>

            {insertStatus && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs">
                {insertStatus}
              </div>
            )}

            {/* Actions & Generated SQL */}
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={handleSaveColonia}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#C9A84C] to-[#F0D080] text-stone-950 font-bold text-xs shadow-lg hover:brightness-110 flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Guardar en Supabase</span>
              </button>

              <button
                type="button"
                onClick={handleCopyInsert}
                className="px-4 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 font-bold text-xs transition-colors flex items-center gap-1.5 border border-stone-700"
              >
                {copiedInsert ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5 text-[#C9A84C]" />}
                <span>{copiedInsert ? '¡Copiado!' : 'Copiar Sentencia SQL (INSERT)'}</span>
              </button>
            </div>

            <div className="relative rounded-2xl bg-black border border-stone-800 p-3 font-mono text-[11px] text-stone-400 overflow-x-auto max-h-36">
              <pre>{generatedSQLInsert}</pre>
            </div>
          </div>
        )}

        {/* TAB 3: SCHEMA SQL */}
        {activeTab === 'schema' && (
          <div className="space-y-3 animate-in fade-in duration-200">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs uppercase tracking-widest text-[#F0D080] font-bold">
                Ejecutar en Supabase SQL Editor
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleDownloadSchemaSQL}
                  className="px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-medium flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-[#C9A84C]" />
                  <span>Descargar schema.sql</span>
                </button>
                <button
                  onClick={handleCopySchema}
                  className="px-3 py-1.5 rounded-lg bg-[#C9A84C] text-stone-950 font-bold text-xs flex items-center gap-1.5 shadow-lg hover:bg-[#F0D080] transition-colors"
                >
                  {copiedSchema ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSchema ? 'Copiado!' : 'Copiar SQL'}</span>
                </button>
              </div>
            </div>
            <div className="relative rounded-2xl bg-black border border-stone-800 p-4 font-mono text-xs text-stone-300 overflow-x-auto max-h-64">
              <pre>{SUPABASE_SQL_SCHEMA}</pre>
            </div>
          </div>
        )}

        {/* TAB 4: ARCHITECTURE */}
        {activeTab === 'architecture' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs animate-in fade-in duration-200">
            <div className="p-4 rounded-2xl bg-[#141414] border border-[#C9A84C]/30 space-y-2">
              <div className="flex items-center gap-2 text-[#F0D080] font-bold">
                <Sparkles className="w-4 h-4" />
                <span>1. fragrances</span>
              </div>
              <p className="text-stone-400 text-[11px] leading-relaxed">
                Catálogo maestro de 207 perfumes. Contiene código único, nombre, marca, género, familia, subfamilia, intensidad y arrays desnormalizados GIN-indexados (<code className="text-stone-300">top_notes</code>, <code className="text-stone-300">heart_notes</code>, <code className="text-stone-300">base_notes</code>).
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#141414] border border-[#C9A84C]/30 space-y-2">
              <div className="flex items-center gap-2 text-[#F0D080] font-bold">
                <Search className="w-4 h-4" />
                <span>2. notes</span>
              </div>
              <p className="text-stone-400 text-[11px] leading-relaxed">
                Catálogo canónico de las 247 notas olfativas para el buscador visual de notas. Incluye trigramas (<code className="text-stone-300">pg_trgm</code>) para autocompletar al instante mientras el usuario escribe.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[#141414] border border-[#C9A84C]/30 space-y-2">
              <div className="flex items-center gap-2 text-[#F0D080] font-bold">
                <Layers className="w-4 h-4" />
                <span>3. fragrance_notes</span>
              </div>
              <p className="text-stone-400 text-[11px] leading-relaxed">
                Tabla de unión N:M que enlaza cada perfume con sus notas exactas y su posición en la pirámide olfativa (<code className="text-stone-300">'salida'</code>, <code className="text-stone-300">'corazon'</code>, <code className="text-stone-300">'fondo'</code>).
              </p>
            </div>
          </div>
        )}

        {/* Export JSON dataset */}
        <div className="p-4 rounded-2xl bg-[#141414] border border-stone-800 flex items-center justify-between flex-wrap gap-3">
          <div>
            <h4 className="text-sm font-bold text-stone-200">
              Exportar los 207 Perfumes de Fraganza (JSON)
            </h4>
            <p className="text-xs text-stone-400">
              Descarga el archivo completo estructurado con las pirámides y familias para importar en cualquier base de datos.
            </p>
          </div>
          <button
            onClick={handleDownloadJSON}
            className="px-4 py-2.5 rounded-xl bg-stone-800 hover:bg-[#C9A84C] hover:text-stone-950 text-stone-200 font-bold text-xs transition-all flex items-center gap-2 border border-stone-700"
          >
            <Download className="w-4 h-4" />
            <span>Descargar JSON</span>
          </button>
        </div>

        <div className="flex justify-end pt-2 border-t border-stone-800">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 text-xs font-semibold"
          >
            Cerrar
          </button>
        </div>
      </div>

      <CodeConflictModal
        isOpen={Boolean(codeConflict)}
        code={codeConflict?.code || ''}
        existingName={codeConflict?.existingName}
        existingBrand={codeConflict?.existingBrand}
        busy={isResolvingConflict}
        onReplace={handleReplaceCodeConflict}
        onRetry={handleRetryCodeConflict}
      />
    </div>
  );
};
