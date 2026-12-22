import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CatalogFragrance, MainCategory, RadarAppearance } from '../data/fraganzaCatalog';
import { saveAdminFragranceUpdate, resetAdminFragranceUpdate, getStoredOverrides, getCustomizedCatalog, findFragranceByCode, normalizeFragranceCode, AccordItem } from '../services/catalogStore';
import { getCustomAccordNames, loadAppSettings, saveCustomAccordNames } from '../services/appSettingsStore';
import { getPerfumeBottlePhoto, computeFragranticaAccords, getAccordColor, resolveAccordColor, FRAGRANTICA_ACCORD_COLORS, syncAccordsWithNotes } from '../data/fragranceVisuals';
import { computeFragranceRadarData } from '../utils/fragranceRadar';
import { compressImage } from '../utils/imageCompressor';
import { removeUniformBackground } from '../utils/backgroundRemover';
import { includesNormalized } from '../utils/textNormalize';
import { getFamilyLabel } from '../utils/familyLabels';
import { getCachedQuizConfig } from '../services/quizConfigStore';
import { getQuizFamilies } from '../data/quizConfig';
import { GoogleImageUploadModal } from './GoogleImageUploadModal';
import { CodeConflictModal } from './CodeConflictModal';
import {
  X,
  Upload,
  Image as ImageIcon,
  Check,
  RotateCcw,
  Sparkles,
  ShieldCheck,
  AlertCircle,
  Layers,
  Save,
  Clipboard,
  Loader2,
  Sun,
  Moon,
  Plus,
  Trash2,
  Palette,
  Edit3,
  Search,
  Tag
} from 'lucide-react';

interface AdminFragranceEditorModalProps {
  fragrance: CatalogFragrance | null;
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (updatedFragrance: CatalogFragrance) => void;
}

const COMMON_FRAGRANTICA_ACCORDS = [
  'cítrico',
  'verde',
  'afrutados',
  'almizclado',
  'amaderado',
  'aromático',
  'atalcado',
  'fresco especiado',
  'fresco',
  'florales',
  'floral blanco',
  'dulce',
  'ámbar',
  'cuero',
  'acuático',
  'marino',
  'ozónico',
  'cálido especiado',
  'avainillado'
];

/**
 * Notas que existen realmente en el catálogo actual (después de los borrados y
 * fusiones del admin). Se usa en el constructor de la pirámide para que no
 * vuelvan a aparecer notas que ya fueron eliminadas.
 */
function collectCatalogNoteOptions(): string[] {
  const set = new Set<string>();
  try {
    getCustomizedCatalog().forEach((fragrance) => {
      (fragrance.allNotes || []).forEach((note) => {
        const clean = (note || '').trim();
        if (clean) set.add(clean);
      });
    });
  } catch {}
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
}

export const AdminFragranceEditorModal: React.FC<AdminFragranceEditorModalProps> = (props) => {
  if (!props.isOpen || !props.fragrance) return null;
  return <AdminFragranceEditorModalContent {...props} fragrance={props.fragrance} />;
};

const AdminFragranceEditorModalContent: React.FC<
  AdminFragranceEditorModalProps & { fragrance: CatalogFragrance }
> = ({ fragrance, onClose, onSaved }) => {
  const overrides = getStoredOverrides();
  const currentOverride = overrides[fragrance.code] || overrides[fragrance.id] || {};
  const familyOptions = getQuizFamilies(getCachedQuizConfig());

  // Basic identification info (Name, Code, Original Brand/House)
  const [fragranceName, setFragranceName] = useState<string>(
    currentOverride.name || fragrance.name || ''
  );
  const [fragranceCode, setFragranceCode] = useState<string>(
    currentOverride.code || fragrance.code || ''
  );
  const [fragranceBrand, setFragranceBrand] = useState<string>(
    currentOverride.brand || fragrance.brand || ''
  );
  const [fragranceFamily, setFragranceFamily] = useState<string>(
    currentOverride.family || fragrance.family || ''
  );
  const [fragranceSubfamily, setFragranceSubfamily] = useState<string>(
    currentOverride.subfamily || fragrance.subfamily || ''
  );
  const [fragranceMainCategory, setFragranceMainCategory] = useState<MainCategory>(
    (currentOverride.mainCategory as any) || fragrance.mainCategory || 'Floral'
  );

  const [imageUrl, setImageUrl] = useState<string>(
    currentOverride.image || fragrance.image || ''
  );
  const [topNotes, setTopNotes] = useState<string>(
    (currentOverride.pyramid?.top || fragrance.pyramid.top || []).join(', ')
  );
  const [heartNotes, setHeartNotes] = useState<string>(
    (currentOverride.pyramid?.heart || fragrance.pyramid.heart || []).join(', ')
  );
  const [baseNotes, setBaseNotes] = useState<string>(
    (currentOverride.pyramid?.base || fragrance.pyramid.base || []).join(', ')
  );
  const [description, setDescription] = useState<string>(
    currentOverride.description || fragrance.description || ''
  );
  const [sensation, setSensation] = useState<string>(
    currentOverride.sensation || fragrance.sensation || ''
  );

  // Note picker state for pyramid builder
  const [selectedPyramidTarget, setSelectedPyramidTarget] = useState<'top' | 'heart' | 'base'>('top');
  const [notePickerSearch, setNotePickerSearch] = useState<string>('');
  const [catalogNoteOptions, setCatalogNoteOptions] = useState<string[]>(() => collectCatalogNoteOptions());

  // Si el admin borra o fusiona notas mientras el editor está abierto, refresca
  // las opciones para no ofrecer notas que ya no existen en el catálogo.
  useEffect(() => {
    const refresh = () => setCatalogNoteOptions(collectCatalogNoteOptions());
    window.addEventListener('fraganza_catalog_updated', refresh);
    window.addEventListener('fraganza_notes_updated', refresh);
    return () => {
      window.removeEventListener('fraganza_catalog_updated', refresh);
      window.removeEventListener('fraganza_notes_updated', refresh);
    };
  }, []);

  // Recommended environment
  const [environment, setEnvironment] = useState<'Día' | 'Noche' | 'Indistinto'>(
    (currentOverride.environment as any) || fragrance.environment || 'Indistinto'
  );

  // Full fragrance profile (editable from the admin panel)
  const [gender, setGender] = useState<'Dama' | 'Caballero' | 'Unisex'>(
    (currentOverride.gender as any) || fragrance.gender || 'Unisex'
  );
  const [intensity, setIntensity] = useState<'Suave' | 'Moderada' | 'Intensa' | 'Envolvente'>(
    (currentOverride.intensity as any) || fragrance.intensity || 'Moderada'
  );
  const [sweetness, setSweetness] = useState<'Fresco' | 'Moderado' | 'Muy Dulce' | 'Seco'>(
    (currentOverride.sweetness as any) || fragrance.sweetness || 'Moderado'
  );
  const [skinCompat, setSkinCompat] = useState<
    'Piel Seca' | 'Piel Grasa' | 'Piel Mixta' | 'Versátil'
  >((currentOverride.skinCompat as any) || fragrance.skinCompat || 'Versátil');
  const [ageRange, setAgeRange] = useState<string>(
    currentOverride.ageRange || fragrance.ageRange || ''
  );
  const [personality, setPersonality] = useState<string>(
    currentOverride.personality || fragrance.personality || ''
  );
  const [occasion, setOccasion] = useState<string>(
    currentOverride.occasion || fragrance.occasion || ''
  );

  // Background of the fragrance card (ficha completa)
  const [backgroundImage, setBackgroundImage] = useState<string>(
    currentOverride.appearance?.backgroundImage || fragrance.appearance?.backgroundImage || ''
  );
  const [overlayOpacity, setOverlayOpacity] = useState<number>(
    currentOverride.appearance?.overlayOpacity ??
      fragrance.appearance?.overlayOpacity ??
      82
  );
  const [backgroundBlur, setBackgroundBlur] = useState<number>(
    currentOverride.appearance?.backgroundBlur ?? fragrance.appearance?.backgroundBlur ?? 2
  );

  // Accords editor state - always sorted from highest to lowest percentage.
  // Los acordes guardados por el admin mandan sobre cualquier cálculo automático;
  // un arreglo vacío también es una decisión válida ("sin acordes").
  const hasStoredAccords =
    Array.isArray(currentOverride.mainAccords) || Array.isArray(fragrance.mainAccords);
  const initialAccords = (
    currentOverride.mainAccords ??
    fragrance.mainAccords ??
    computeFragranticaAccords(
      fragrance.family,
      fragrance.allNotes,
      fragrance.sweetness,
      fragrance.intensity
    )
  ).sort((a, b) => b.percentage - a.percentage);
  const [accordsList, setAccordsList] = useState<AccordItem[]>(initialAccords);
  const accordNamesJoined = accordsList.map((accord) => accord.name).join(', ');
  const [accordNamesText, setAccordNamesText] = useState<string>(accordNamesJoined);
  const lastAccordNamesJoined = useRef<string>(accordNamesJoined);
  /** Evita que los acordes eliminados reaparezcan al guardar. */
  const [accordsTouched, setAccordsTouched] = useState<boolean>(false);

  // Mantiene sincronizado el campo de texto con los cambios hechos desde los
  // botones rápidos, los sliders o la papelera, sin perder las comas mientras
  // se escribe.
  useEffect(() => {
    if (lastAccordNamesJoined.current !== accordNamesJoined) {
      lastAccordNamesJoined.current = accordNamesJoined;
      setAccordNamesText(accordNamesJoined);
    }
  }, [accordNamesJoined]);

  // Radar olfativo editable. Por defecto muestra los valores calculados a
  // partir de las notas y acordes del perfume.
  const autoRadar = computeFragranceRadarData(fragrance, initialAccords);
  const initialRadar: RadarAppearance =
    currentOverride.appearance?.radar || fragrance.appearance?.radar || {};
  const [radarValues, setRadarValues] = useState<Required<RadarAppearance>>(() => ({
    floral: initialRadar.floral ?? autoRadar[0].intensity,
    amaderado: initialRadar.amaderado ?? autoRadar[1].intensity,
    citrico: initialRadar.citrico ?? autoRadar[2].intensity,
    especiado: initialRadar.especiado ?? autoRadar[3].intensity,
    dulce: initialRadar.dulce ?? autoRadar[4].intensity
  }));

  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isGooglePhotoModalOpen, setIsGooglePhotoModalOpen] = useState<boolean>(false);
  const [codeConflict, setCodeConflict] = useState<{
    code: string;
    existingCode: string;
    existingName: string;
    existingBrand?: string;
  } | null>(null);
  const [isReplacingCode, setIsReplacingCode] = useState<boolean>(false);

  const codeInputRef = useRef<HTMLInputElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Acordes nuevos que el admin ya agregó antes: se guardan para poder
  // reutilizarlos en cualquier perfume, no solo en el que los creó.
  const [customAccordOptions, setCustomAccordOptions] = useState<string[]>(() =>
    getCustomAccordNames()
  );

  useEffect(() => {
    let mounted = true;
    loadAppSettings()
      .then(() => {
        if (!mounted) return;
        setCustomAccordOptions((prev) => {
          const seen = new Set<string>();
          const merged: string[] = [];
          for (const name of [...getCustomAccordNames(), ...prev]) {
            const clean = name.trim();
            const key = clean.toLowerCase();
            if (!key || seen.has(key)) continue;
            seen.add(key);
            merged.push(clean);
          }
          return merged;
        });
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const accordOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const name of [...COMMON_FRAGRANTICA_ACCORDS, ...customAccordOptions]) {
      const clean = name.trim();
      const key = clean.toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      list.push(clean);
    }
    return list;
  }, [customAccordOptions]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  // Helper to process and compress images
  const processAndSetImage = async (rawSrc: string, notice: string) => {
    setIsProcessing(true);
    setPasteNotice('Optimizando y ajustando foto del perfume...');
    try {
      const compressed = await compressImage(rawSrc, 600, 600, 0.82);
      const cleaned = await removeUniformBackground(compressed || rawSrc);
      setImageUrl(cleaned || compressed || rawSrc);
      setPasteNotice(notice);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setPasteNotice(null), 3500);
    } catch {
      setImageUrl(rawSrc);
      setPasteNotice(notice);
    } finally {
      setIsProcessing(false);
    }
  };

  // Background image for the fragrance card
  const handleBackgroundFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessing(true);
    setPasteNotice('Optimizando imagen de fondo...');
    try {
      const reader = new FileReader();
      const raw = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const compressed = await compressImage(raw, 1600, 1000, 0.82);
      setBackgroundImage(compressed || raw);
      setPasteNotice('Fondo de la ficha listo. Guarda los cambios para aplicarlo.');
    } catch {
      setPasteNotice('No se pudo procesar la imagen de fondo.');
    } finally {
      setIsProcessing(false);
      e.target.value = '';
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setPasteNotice(null), 4000);
    }
  };

  // Paste image directly from clipboard (Ctrl+V)
  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (items) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === 'string') {
                processAndSetImage(reader.result, '¡Foto copiada pegada y optimizada con éxito!');
              }
            };
            reader.readAsDataURL(file);
            return;
          }
        }
      }
    }
    const text = e.clipboardData?.getData('text')?.trim();
    if (text && (text.startsWith('http://') || text.startsWith('https://') || text.startsWith('data:image/'))) {
      if (text.startsWith('data:image/')) {
        processAndSetImage(text, '¡Foto pegada y optimizada con éxito!');
      } else {
        setImageUrl(text);
        setPasteNotice('¡Enlace de imagen pegado con éxito!');
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setPasteNotice(null), 3500);
      }
    }
  };

  // Button to read from clipboard directly
  const handleClipboardButton = async () => {
    setIsProcessing(true);
    try {
      if (navigator.clipboard && navigator.clipboard.read) {
        try {
          const items = await navigator.clipboard.read();
          for (const item of items) {
            const imageType = item.types.find((t) => t.startsWith('image/'));
            if (imageType) {
              const blob = await item.getType(imageType);
              const reader = new FileReader();
              reader.onload = () => {
                if (typeof reader.result === 'string') {
                  processAndSetImage(reader.result, '¡Foto copiada pegada y optimizada con éxito!');
                }
              };
              reader.readAsDataURL(blob);
              return;
            }
          }
        } catch {}
      }

      const text = await navigator.clipboard.readText();
      if (text && (text.startsWith('http://') || text.startsWith('https://') || text.startsWith('data:image/'))) {
        if (text.startsWith('data:image/')) {
          await processAndSetImage(text.trim(), '¡Foto copiada pegada y optimizada con éxito!');
        } else {
          setImageUrl(text.trim());
          setPasteNotice('¡Enlace de imagen pegado con éxito!');
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => setPasteNotice(null), 3500);
        }
      } else {
        setPasteNotice('Copia una imagen en tu navegador (clic derecho > Copiar imagen) y pulsa aquí o presiona Ctrl+V.');
      }
    } catch {
      setPasteNotice('Haz clic en esta ventana y presiona Ctrl + V para pegar la imagen copiada.');
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle local image file upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setFileError('Por favor selecciona un archivo de imagen válido (PNG, JPG, WEBP).');
      return;
    }

    setFileError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        processAndSetImage(reader.result, '¡Foto de archivo cargada y optimizada con éxito!');
      }
    };
    reader.readAsDataURL(file);
  };

  // Helpers for pyramid notes
  const cleanArray = (str: string) =>
    str
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

  const addNoteToPyramid = (noteName: string, targetLayer: 'top' | 'heart' | 'base' = selectedPyramidTarget) => {
    const clean = noteName.trim();
    if (!clean) return;

    if (targetLayer === 'top') {
      const arr = cleanArray(topNotes);
      if (!arr.some((n) => n.toLowerCase() === clean.toLowerCase())) {
        setTopNotes([...arr, clean].join(', '));
      }
    } else if (targetLayer === 'heart') {
      const arr = cleanArray(heartNotes);
      if (!arr.some((n) => n.toLowerCase() === clean.toLowerCase())) {
        setHeartNotes([...arr, clean].join(', '));
      }
    } else {
      const arr = cleanArray(baseNotes);
      if (!arr.some((n) => n.toLowerCase() === clean.toLowerCase())) {
        setBaseNotes([...arr, clean].join(', '));
      }
    }
  };

  const removeNoteFromPyramid = (noteName: string, targetLayer: 'top' | 'heart' | 'base') => {
    const target = noteName.trim().toLowerCase();
    if (targetLayer === 'top') {
      setTopNotes(cleanArray(topNotes).filter((n) => n.toLowerCase() !== target).join(', '));
    } else if (targetLayer === 'heart') {
      setHeartNotes(cleanArray(heartNotes).filter((n) => n.toLowerCase() !== target).join(', '));
    } else {
      setBaseNotes(cleanArray(baseNotes).filter((n) => n.toLowerCase() !== target).join(', '));
    }
  };

  // Accordes handlers - automatically keeps accords sorted from greatest to least percentage
  // Registra acordes nuevos para que aparezcan como opción reutilizable la
  // próxima vez que se edite cualquier perfume.
  const registerCustomAccords = (names: string[]) => {
    const known = new Set(
      [...COMMON_FRAGRANTICA_ACCORDS, ...customAccordOptions].map((acc) =>
        acc.toLowerCase()
      )
    );
    const additions: string[] = [];
    names.forEach((raw) => {
      const name = raw.trim().toLowerCase();
      if (!name || known.has(name)) return;
      known.add(name);
      additions.push(name);
    });
    if (additions.length === 0) return;
    const nextCustom = [...customAccordOptions, ...additions];
    setCustomAccordOptions(nextCustom);
    saveCustomAccordNames(nextCustom).catch(() => {});
  };

  const handleAddAccord = (nameToAdd: string) => {
    const name = nameToAdd.trim().toLowerCase();
    if (!name) return;

    if (accordsList.some((a) => a.name.toLowerCase() === name)) {
      return;
    }

    const colorCfg = getAccordColor(name);
    const updated = [
      ...accordsList,
      {
        name,
        color: colorCfg.color,
        textColor: colorCfg.textColor,
        percentage: Math.max(50, 100 - accordsList.length * 5)
      }
    ].sort((a, b) => b.percentage - a.percentage);

    setAccordsList(updated);
    setAccordsTouched(true);
    registerCustomAccords([name]);
  };

  /**
   * Campo de acordes separados por comas, equivalente al de las notas de la
   * pirámide: conserva el texto tal cual se escribe, agrega los nuevos y quita
   * los que ya no aparecen, manteniendo el porcentaje/color de los existentes.
   */
  const handleAccordNamesChange = (raw: string) => {
    setAccordNamesText(raw);
    const parsedNames = raw
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean);

    const seen = new Set<string>();
    const next: AccordItem[] = [];
    parsedNames.forEach((rawName) => {
      const name = rawName.toLowerCase();
      if (seen.has(name)) return;
      seen.add(name);

      const existing = accordsList.find((accord) => accord.name.toLowerCase() === name);
      if (existing) {
        next.push(existing);
        return;
      }

      const colorCfg = getAccordColor(name);
      next.push({
        name,
        color: colorCfg.color,
        textColor: colorCfg.textColor,
        percentage: Math.max(50, 100 - next.length * 5)
      });
    });

    lastAccordNamesJoined.current = next.map((accord) => accord.name).join(', ');
    setAccordsList(next);
    setAccordsTouched(true);
  };

  const handleRemoveAccord = (index: number) => {
    setAccordsList(accordsList.filter((_, i) => i !== index));
    setAccordsTouched(true);
  };

  const handleAccordPercentChange = (index: number, val: number) => {
    const updated = [...accordsList];
    updated[index] = { ...updated[index], percentage: val };
    // Always auto-sort from highest to lowest percentage
    setAccordsList(updated.sort((a, b) => b.percentage - a.percentage));
    setAccordsTouched(true);
  };

  const handleSave = async () => {
    if (isProcessing) return;
    const currentCode = normalizeFragranceCode(fragrance.code);
    const nextCode = normalizeFragranceCode(fragranceCode) || currentCode;

    // Un código no puede repetirse: si ya pertenece a otro perfume se ofrece
    // reemplazar esa ficha o reintentar con otro código.
    if (nextCode !== currentCode) {
      const conflict = findFragranceByCode(nextCode, currentCode);
      if (conflict) {
        setCodeConflict({
          code: nextCode,
          existingCode: conflict.code,
          existingName: conflict.name,
          existingBrand: conflict.brand
        });
        return;
      }
    }

    setIsProcessing(true);
    setSaveError(null);
    await applyFragranceSave(fragrance.code, nextCode);
  };

  const applyFragranceSave = async (targetCode: string, codeValue: string) => {
    registerCustomAccords(accordsList.map((accord) => accord.name));
    const parsedTop = cleanArray(topNotes);
    const parsedHeart = cleanArray(heartNotes);
    const parsedBase = cleanArray(baseNotes);
    const allParsedNotes = Array.from(new Set([...parsedTop, ...parsedHeart, ...parsedBase]));
    // Si el administrador tocó los acordes —o ya los había guardado antes— su
    // selección manda: no se vuelven a añadir los acordes automáticos que haya
    // eliminado. Solo se sincroniza automáticamente la primera vez, cuando el
    // perfume aún no tiene acordes personalizados.
    const sortedAccords = (
      accordsTouched || hasStoredAccords
        ? accordsList.map((accord) => {
            const palette = resolveAccordColor(accord.name, accord.color, accord.textColor);
            return {
              name: accord.name.toLowerCase().trim(),
              color: palette.color,
              textColor: palette.textColor,
              percentage: typeof accord.percentage === 'number' ? accord.percentage : 50
            };
          })
        : syncAccordsWithNotes(
            accordsList,
            fragranceFamily.trim() || fragrance.family,
            allParsedNotes,
            fragrance.sweetness,
            fragrance.intensity
          )
    ).sort((a, b) => b.percentage - a.percentage);

    try {
      let finalImg = imageUrl.trim();
      if (finalImg.startsWith('data:')) {
        finalImg = await compressImage(finalImg, 600, 600, 0.8);
      }

      const finalName = fragranceName.trim() || fragrance.name;
      const finalCode = codeValue || normalizeFragranceCode(fragrance.code);
      const finalBrand = fragranceBrand.trim() || fragrance.brand;
      const finalFamily = fragranceFamily.trim() || fragrance.family;
      const finalSubfamily = fragranceSubfamily.trim() || fragrance.subfamily;

      await saveAdminFragranceUpdate(targetCode, {
        name: finalName,
        code: finalCode,
        brand: finalBrand,
        family: finalFamily,
        subfamily: finalSubfamily,
        mainCategory: fragranceMainCategory,
        gender,
        image: finalImg || undefined,
        pyramid: {
          top: parsedTop,
          heart: parsedHeart,
          base: parsedBase,
        },
        allNotes: allParsedNotes,
        description: description.trim() || undefined,
        sensation: sensation.trim() || undefined,
        intensity,
        sweetness,
        skinCompat,
        ageRange: ageRange.trim() || undefined,
        personality: personality.trim() || undefined,
        occasion: occasion.trim() || undefined,
        environment,
        mainAccords: sortedAccords,
        appearance: {
          backgroundImage: backgroundImage.trim() || undefined,
          overlayOpacity,
          backgroundBlur,
          radar: { ...radarValues }
        }
      });

      const updatedFragrance: CatalogFragrance = {
        ...fragrance,
        name: finalName,
        code: finalCode,
        brand: finalBrand,
        family: finalFamily,
        subfamily: finalSubfamily,
        mainCategory: fragranceMainCategory,
        gender,
        image: finalImg || fragrance.image,
        pyramid: {
          top: parsedTop,
          heart: parsedHeart,
          base: parsedBase,
        },
        allNotes: allParsedNotes,
        description: description.trim() || fragrance.description,
        sensation: sensation.trim() || fragrance.sensation,
        intensity,
        sweetness,
        skinCompat,
        ageRange: ageRange.trim() || fragrance.ageRange,
        personality: personality.trim() || fragrance.personality,
        occasion: occasion.trim() || fragrance.occasion,
        environment,
        mainAccords: sortedAccords,
        appearance: {
          backgroundImage: backgroundImage.trim() || undefined,
          overlayOpacity,
          backgroundBlur,
          radar: { ...radarValues }
        }
      };

      setSaveSuccess(true);
      if (onSaved) {
        onSaved(updatedFragrance);
      }

      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setSaveSuccess(false);
        onClose();
      }, 900);
    } catch (err: any) {
      console.warn('Error saving fragrance update:', err);
      setSaveError('No se pudo guardar la actualización. Se ha protegido el almacenamiento.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRetryCode = () => {
    setCodeConflict(null);
    setTimeout(() => {
      codeInputRef.current?.focus();
      codeInputRef.current?.select();
    }, 30);
  };

  const handleReplaceCode = async () => {
    if (!codeConflict || isReplacingCode) return;
    const conflict = codeConflict;
    setIsReplacingCode(true);
    setIsProcessing(true);
    setSaveError(null);
    try {
      setFragranceCode(conflict.code);
      setCodeConflict(null);
      // Sobrescribe la ficha que ya tenía ese código con los datos actuales.
      await applyFragranceSave(conflict.existingCode, conflict.code);
    } finally {
      setIsReplacingCode(false);
    }
  };

  const handleResetToDefault = async () => {
    if (confirm(`¿Restablecer ${fragrance.code} (${fragrance.name}) a los valores originales de fábrica?`)) {
      setIsProcessing(true);
      try {
        await resetAdminFragranceUpdate(fragrance.code);
        setFragranceName(fragrance.name);
        setFragranceCode(fragrance.code);
        setFragranceBrand(fragrance.brand);
        setFragranceFamily(fragrance.family);
        setFragranceSubfamily(fragrance.subfamily || fragrance.family);
        setFragranceMainCategory(fragrance.mainCategory || 'Floral');
        setImageUrl('');
        setTopNotes(fragrance.pyramid.top.join(', '));
        setHeartNotes(fragrance.pyramid.heart.join(', '));
        setBaseNotes(fragrance.pyramid.base.join(', '));
        setDescription(fragrance.description);
        setSensation(fragrance.sensation);
        setEnvironment(fragrance.environment);
        setGender(fragrance.gender || 'Unisex');
        setIntensity(fragrance.intensity || 'Moderada');
        setSweetness(fragrance.sweetness || 'Moderado');
        setSkinCompat(fragrance.skinCompat || 'Versátil');
        setAgeRange(fragrance.ageRange || '');
        setPersonality(fragrance.personality || '');
        setOccasion(fragrance.occasion || '');
        setBackgroundImage(fragrance.appearance?.backgroundImage || '');
        setOverlayOpacity(fragrance.appearance?.overlayOpacity ?? 82);
        setBackgroundBlur(fragrance.appearance?.backgroundBlur ?? 2);
        {
          const auto = computeFragranceRadarData(
            fragrance,
            computeFragranticaAccords(
              fragrance.family,
              fragrance.allNotes,
              fragrance.sweetness,
              fragrance.intensity
            )
          );
          setRadarValues({
            floral: auto[0].intensity,
            amaderado: auto[1].intensity,
            citrico: auto[2].intensity,
            especiado: auto[3].intensity,
            dulce: auto[4].intensity
          });
        }
        setAccordsList(computeFragranticaAccords(
          fragrance.family,
          fragrance.allNotes,
          fragrance.sweetness,
          fragrance.intensity
        ).sort((a, b) => b.percentage - a.percentage));
        setAccordsTouched(false);
        setSaveSuccess(true);
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          setSaveSuccess(false);
          onClose();
        }, 1000);
      } catch (err: any) {
        setSaveError('No se pudo restablecer la fragancia.');
      } finally {
        setIsProcessing(false);
      }
    }
  };

  const previewPhoto = imageUrl || getPerfumeBottlePhoto(fragrance.name, fragrance.gender, fragrance.image, fragrance.code);

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      onPaste={handlePaste}
    >
      <div
        className="relative w-full max-w-2xl bg-[#0e0e0e] border border-[#C9A84C]/60 rounded-3xl p-4 sm:p-8 shadow-2xl shadow-[#C9A84C]/25 text-stone-100 max-h-[calc(100dvh-1.5rem)] sm:max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-stone-800 pb-4">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-[#C9A84C]/20 border border-[#C9A84C]/40 text-[#F0D080] shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-mono tracking-wider text-[#F0D080] font-bold block">
                Editor Administrador Exclusivo
              </span>
              <h3 className="text-base sm:text-xl font-bold font-serif-luxury text-stone-100 flex flex-wrap items-center gap-x-2 gap-y-0.5 break-words">
                <span>{fragrance.code}</span>
                <span>·</span>
                <span>{fragrance.name}</span>
              </h3>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-full text-stone-400 hover:text-stone-100 bg-stone-900 border border-stone-800 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {saveSuccess && (
          <div className="my-4 p-3 rounded-2xl bg-emerald-950/70 border border-emerald-500/60 text-emerald-200 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
            <Check className="w-4 h-4 text-emerald-400" />
            <span>¡Cambios guardados con éxito! La nueva foto, notas y acordes se actualizaron en toda la app.</span>
          </div>
        )}

        {saveError && (
          <div className="my-4 p-3 rounded-2xl bg-red-950/70 border border-red-500/60 text-red-200 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
            <AlertCircle className="w-4 h-4 text-red-400" />
            <span>{saveError}</span>
          </div>
        )}

        {pasteNotice && (
          <div className="my-4 p-3 rounded-2xl bg-[#1e1708] border border-[#C9A84C]/60 text-[#F0D080] text-xs font-semibold flex items-center gap-2 animate-in fade-in">
            <Sparkles className="w-4 h-4 text-[#F0D080] shrink-0" />
            <span className="break-words">{pasteNotice}</span>
          </div>
        )}

        <div className="space-y-6 pt-4">
          {/* DATOS DE IDENTIFICACIÓN: NOMBRE, CÓDIGO Y CASA DEL PERFUME */}
          <div className="p-5 rounded-2xl bg-[#141414] border border-[#C9A84C]/40 space-y-4 shadow-lg">
            <div className="flex items-center justify-between">
              <label className="text-xs uppercase font-bold tracking-wider text-[#F0D080] flex items-center gap-2">
                <Edit3 className="w-4 h-4" />
                <span>Identificación del Perfume (Nombre, Código y Casa Creadora)</span>
              </label>
              <span className="text-[11px] text-stone-400">
                Personaliza la información oficial
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              {/* Código */}
              <div className="sm:col-span-3 space-y-1">
                <label className="block text-[11px] font-semibold text-stone-300">
                  Código Fraganza:
                </label>
                <input
                  ref={codeInputRef}
                  type="text"
                  value={fragranceCode}
                  onChange={(e) => setFragranceCode(e.target.value.toUpperCase())}
                  placeholder="Ej: C-069"
                  className="w-full bg-black/80 border border-stone-800 rounded-xl px-3 py-2 text-xs font-mono font-bold text-[#F0D080] focus:outline-none focus:border-[#C9A84C]"
                />
              </div>

              {/* Nombre de la fragancia */}
              <div className="sm:col-span-5 space-y-1">
                <label className="block text-[11px] font-semibold text-stone-300">
                  Nombre de la Fragancia:
                </label>
                <input
                  type="text"
                  value={fragranceName}
                  onChange={(e) => setFragranceName(e.target.value)}
                  placeholder="Ej: Nitro Intense"
                  className="w-full bg-black/80 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 font-semibold focus:outline-none focus:border-[#C9A84C]"
                />
              </div>

              {/* Casa del perfume / Diseñador original */}
              <div className="sm:col-span-4 space-y-1">
                <label className="block text-[11px] font-semibold text-[#F0D080]">
                  Casa / Marca Original:
                </label>
                <input
                  type="text"
                  value={fragranceBrand}
                  onChange={(e) => setFragranceBrand(e.target.value)}
                  placeholder="Ej: Dumont, Dior, Creed..."
                  className="w-full bg-black/80 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 font-bold focus:outline-none focus:border-[#C9A84C]"
                />
              </div>

              {/* Familia Olfativa */}
              <div className="sm:col-span-4 space-y-1">
                <label className="block text-[11px] font-semibold text-stone-300">
                  Familia Olfativa:
                </label>
                <input
                  type="text"
                  value={fragranceFamily}
                  onChange={(e) => setFragranceFamily(e.target.value)}
                  placeholder="Ej: Amaderada, Cítrica, Floral..."
                  className="w-full bg-black/80 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 focus:outline-none focus:border-[#C9A84C]"
                />
              </div>

              {/* Subfamilia Olfativa */}
              <div className="sm:col-span-4 space-y-1">
                <label className="block text-[11px] font-semibold text-stone-300">
                  Subfamilia Olfativa:
                </label>
                <input
                  type="text"
                  value={fragranceSubfamily}
                  onChange={(e) => setFragranceSubfamily(e.target.value)}
                  placeholder="Ej: Oriental Amaderada, Fresca..."
                  className="w-full bg-black/80 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 focus:outline-none focus:border-[#C9A84C]"
                />
              </div>

              {/* Categoría Principal */}
              <div className="sm:col-span-4 space-y-1">
                <label className="block text-[11px] font-semibold text-[#F0D080]">
                  Categoría Principal:
                </label>
                <select
                  value={fragranceMainCategory}
                  onChange={(e) => setFragranceMainCategory(e.target.value as MainCategory)}
                  className="w-full bg-black/80 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 focus:outline-none focus:border-[#C9A84C]"
                >
                  {familyOptions.map((family) => (
                    <option key={family.id} value={family.id}>
                      {getFamilyLabel(family.id)}
                    </option>
                  ))}
                  {!familyOptions.some((family) => family.id === fragranceMainCategory) && (
                    <option value={fragranceMainCategory}>
                      {getFamilyLabel(fragranceMainCategory)}
                    </option>
                  )}
                </select>
              </div>
            </div>

            <p className="text-[11px] text-stone-400 leading-relaxed bg-black/40 p-2.5 rounded-xl border border-stone-800/80">
              <strong className="text-stone-300">Nota:</strong> Fraganza comercializa las fragancias, pero aquí puedes personalizar el nombre, código oficial, la <strong className="text-[#F0D080]">casa creadora</strong> y la <strong className="text-[#F0D080]">familia olfativa</strong>. Todos los cambios se guardan en la base de datos de forma persistente.
            </p>
          </div>

          {/* FOTO REAL DEL PERFUME */}
          <div className="p-5 rounded-2xl bg-[#141414] border border-stone-800 space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-xs uppercase font-bold tracking-wider text-[#F0D080] flex items-center gap-2">
                <ImageIcon className="w-4 h-4" />
                <span>Foto Real del Frasco / Perfume</span>
              </label>
              <span className="text-[11px] text-stone-400">
                Copia y pega la imagen directamente
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              {/* Image Preview with click to open Google Lens Modal */}
              <div
                onClick={() => setIsGooglePhotoModalOpen(true)}
                className="sm:col-span-4 relative aspect-square rounded-2xl overflow-hidden border border-[#C9A84C]/40 bg-black/80 p-2 flex items-center justify-center shadow-lg cursor-pointer group"
                title="Haz clic para arrastrar o pegar imagen estilo Google Lens"
              >
                <img
                  src={previewPhoto}
                  alt={fragranceName || fragrance.name}
                  className="w-full h-full object-contain group-hover:scale-105 transition-transform"
                />
                {isProcessing && (
                  <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                    <Loader2 className="w-6 h-6 text-[#F0D080] animate-spin" />
                  </div>
                )}
                <span className="absolute bottom-1.5 left-1.5 right-1.5 text-[9px] py-0.5 text-center rounded font-mono bg-black/85 backdrop-blur-sm text-[#F0D080] border border-[#C9A84C]/40 group-hover:bg-[#C9A84C] group-hover:text-stone-950 transition-colors">
                  Clic para abrir Google Lens
                </span>
              </div>

              {/* Paste & Upload Controls */}
              <div className="sm:col-span-8 space-y-3">
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => setIsGooglePhotoModalOpen(true)}
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#A07830] via-[#C9A84C] to-[#F0D080] text-stone-950 font-bold text-xs flex items-center justify-center gap-2 shadow-md hover:brightness-110 transition active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  <Search className="w-4 h-4 text-stone-950" />
                  <span>Arrastrar o Pegar Foto (Estilo Google Lens / Ctrl+V)</span>
                </button>

                <div>
                  <label className="block text-[11px] text-stone-300 font-semibold mb-1">
                    O pega la dirección URL copiada de la imagen:
                  </label>
                  <input
                    type="text"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://ejemplo.com/foto-real-perfume.jpg"
                    className="w-full bg-black/70 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 placeholder-stone-600 focus:outline-none focus:border-[#C9A84C]"
                  />
                </div>

                <div className="pt-1 border-t border-stone-800/80">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 text-[11px] text-stone-400 hover:text-stone-200 transition">
                    <Upload className="w-3.5 h-3.5 text-[#C9A84C]" />
                    <span>O seleccionar archivo desde tu dispositivo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                  {fileError && (
                    <p className="text-rose-400 text-[11px] mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" />
                      {fileError}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* OCASIÓN DE USO (DÍA / NOCHE / VERSÁTIL) */}
          <div className="p-5 rounded-2xl bg-[#141414] border border-stone-800 space-y-4">
            <label className="text-xs uppercase font-bold tracking-wider text-[#F0D080] flex items-center gap-2">
              <Sun className="w-4 h-4" />
              <span>Ocasión de Uso Recomendada</span>
            </label>

            <div className="space-y-1.5 max-w-md">
              <span className="text-xs text-stone-300 font-semibold block">
                Momento óptimo para portar la fragancia:
              </span>
              <div className="flex rounded-xl bg-black/80 p-1 border border-stone-800">
                {(['Día', 'Noche', 'Indistinto'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setEnvironment(mode)}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition ${
                      environment === mode
                        ? 'bg-[#C9A84C] text-stone-950 shadow'
                        : 'text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    {mode === 'Día' ? 'Día' : mode === 'Noche' ? 'Noche' : 'Versátil'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* PERFIL COMPLETO DE LA FICHA */}
          <div className="p-5 rounded-2xl bg-[#141414] border border-stone-800 space-y-4">
            <label className="text-xs uppercase font-bold tracking-wider text-[#F0D080] flex items-center gap-2">
              <Tag className="w-4 h-4" />
              <span>Perfil Completo de la Ficha</span>
            </label>
            <p className="text-[11px] text-stone-400">
              Estos datos aparecen en la ficha del perfume, en el comparador y en el test inteligente.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-stone-300 font-semibold block mb-1">
                  Género
                </label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as any)}
                  className="w-full bg-black/70 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 focus:outline-none focus:border-[#C9A84C]"
                >
                  <option value="Dama">Dama</option>
                  <option value="Caballero">Caballero</option>
                  <option value="Unisex">Unisex</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] text-stone-300 font-semibold block mb-1">
                  Intensidad
                </label>
                <select
                  value={intensity}
                  onChange={(e) => setIntensity(e.target.value as any)}
                  className="w-full bg-black/70 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 focus:outline-none focus:border-[#C9A84C]"
                >
                  <option value="Suave">Suave</option>
                  <option value="Moderada">Moderada</option>
                  <option value="Intensa">Intensa</option>
                  <option value="Envolvente">Envolvente</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] text-stone-300 font-semibold block mb-1">
                  Dulzor
                </label>
                <select
                  value={sweetness}
                  onChange={(e) => setSweetness(e.target.value as any)}
                  className="w-full bg-black/70 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 focus:outline-none focus:border-[#C9A84C]"
                >
                  <option value="Fresco">Fresco</option>
                  <option value="Moderado">Moderado</option>
                  <option value="Muy Dulce">Muy Dulce</option>
                  <option value="Seco">Seco</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] text-stone-300 font-semibold block mb-1">
                  Compatibilidad de piel
                </label>
                <select
                  value={skinCompat}
                  onChange={(e) => setSkinCompat(e.target.value as any)}
                  className="w-full bg-black/70 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 focus:outline-none focus:border-[#C9A84C]"
                >
                  <option value="Versátil">Versátil</option>
                  <option value="Piel Seca">Piel Seca</option>
                  <option value="Piel Grasa">Piel Grasa</option>
                  <option value="Piel Mixta">Piel Mixta</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] text-stone-300 font-semibold block mb-1">
                  Rango de edad
                </label>
                <input
                  type="text"
                  value={ageRange}
                  onChange={(e) => setAgeRange(e.target.value)}
                  placeholder="Ej: 21-30 años"
                  className="w-full bg-black/70 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 placeholder-stone-600 focus:outline-none focus:border-[#C9A84C]"
                />
              </div>

              <div>
                <label className="text-[11px] text-stone-300 font-semibold block mb-1">
                  Personalidad
                </label>
                <input
                  type="text"
                  value={personality}
                  onChange={(e) => setPersonality(e.target.value)}
                  placeholder="Ej: Elegante, magnética y segura"
                  className="w-full bg-black/70 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 placeholder-stone-600 focus:outline-none focus:border-[#C9A84C]"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] text-stone-300 font-semibold block mb-1">
                Ocasión ideal
              </label>
              <input
                type="text"
                value={occasion}
                onChange={(e) => setOccasion(e.target.value)}
                placeholder="Ej: Citas nocturnas, eventos especiales y fiestas"
                className="w-full bg-black/70 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 placeholder-stone-600 focus:outline-none focus:border-[#C9A84C]"
              />
            </div>
          </div>

          {/* FONDO DE LA FICHA */}
          <div className="p-5 rounded-2xl bg-[#141414] border border-stone-800 space-y-4">
            <label className="text-xs uppercase font-bold tracking-wider text-[#F0D080] flex items-center gap-2">
              <ImageIcon className="w-4 h-4" />
              <span>Fondo de la Ficha del Perfume</span>
            </label>
            <p className="text-[11px] text-stone-400">
              La foto se aplica como fondo de la ficha. El velo y el desenfoque mantienen los textos legibles.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 items-start">
              <div className="relative shrink-0 w-full sm:w-40 h-24 rounded-xl overflow-hidden border border-stone-700 bg-black/60">
                {backgroundImage ? (
                  <img
                    src={backgroundImage}
                    alt="Fondo de la ficha"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#C9A84C]/30 via-[#F0D080]/20 to-stone-800">
                    <ImageIcon className="w-6 h-6 text-[#F0D080]" />
                  </div>
                )}
              </div>

              <div className="flex-1 w-full space-y-2">
                <input
                  type="text"
                  value={backgroundImage}
                  onChange={(e) => setBackgroundImage(e.target.value)}
                  placeholder="https://... o sube una imagen de tu dispositivo"
                  className="w-full bg-black/70 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 placeholder-stone-600 focus:outline-none focus:border-[#C9A84C]"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-[11px] font-semibold text-stone-200 cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5 text-[#C9A84C]" />
                    <span>Subir imagen</span>
                    <input type="file" accept="image/*" onChange={handleBackgroundFile} className="hidden" />
                  </label>
                  {backgroundImage && (
                    <button
                      type="button"
                      onClick={() => setBackgroundImage('')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-[11px] font-semibold text-red-300 transition-colors"
                    >
                      <X className="w-3 h-3" /> Quitar fondo
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-stone-300 font-semibold block mb-1">
                  Velo de lectura: {overlayOpacity}%
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={overlayOpacity}
                  onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                  className="w-full accent-[#C9A84C]"
                />
              </div>
              <div>
                <label className="text-[11px] text-stone-300 font-semibold block mb-1">
                  Desenfoque: {backgroundBlur}px
                </label>
                <input
                  type="range"
                  min={0}
                  max={20}
                  value={backgroundBlur}
                  onChange={(e) => setBackgroundBlur(Number(e.target.value))}
                  className="w-full accent-[#C9A84C]"
                />
              </div>
            </div>
          </div>

          {/* RADAR OLFATIVO EDITABLE */}
          <div className="p-5 rounded-2xl bg-[#141414] border border-stone-800 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs uppercase font-bold tracking-wider text-[#F0D080] flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                <span>Radar Olfativo Editable</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  const auto = computeFragranceRadarData(fragrance, accordsList);
                  setRadarValues({
                    floral: auto[0].intensity,
                    amaderado: auto[1].intensity,
                    citrico: auto[2].intensity,
                    especiado: auto[3].intensity,
                    dulce: auto[4].intensity
                  });
                }}
                className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3 text-[#C9A84C]" /> Automático
              </button>
            </div>
            <p className="text-[11px] text-stone-400">
              Ajusta la intensidad de cada familia. Al pasar el cursor por un punto del radar, se resalta con otro color.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  { key: 'floral', label: 'Floral' },
                  { key: 'amaderado', label: 'Amaderado' },
                  { key: 'citrico', label: 'Cítrico' },
                  { key: 'especiado', label: 'Especiado' },
                  { key: 'dulce', label: 'Dulce' }
                ] as const
              ).map(({ key, label }) => (
                <div key={key}>
                  <label className="text-[11px] text-stone-300 font-semibold block mb-1">
                    {label}: {radarValues[key]}%
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={radarValues[key]}
                    onChange={(e) =>
                      setRadarValues((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                    }
                    className="w-full accent-[#C9A84C]"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* ACORDES PRINCIPALES */}
          <div className="p-5 rounded-2xl bg-[#141414] border border-stone-800 space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-xs uppercase font-bold tracking-wider text-[#F0D080] flex items-center gap-2">
                <Palette className="w-4 h-4" />
                <span>Modificar Acordes Principales</span>
              </label>
              <span className="text-[11px] text-stone-400 font-mono">
                {accordsList.length} acordes
              </span>
            </div>

            {/* Quick accord badges to add */}
            <div className="space-y-1.5">
              <span className="text-[11px] text-stone-400 block font-medium">
                Haz clic para añadir acordes principales o escríbelos separados por comas abajo. Los acordes nuevos se guardan para reutilizarlos:
              </span>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 bg-black/60 rounded-xl border border-stone-800">
                {accordOptions.map((accName) => {
                  const palette = getAccordColor(accName);
                  const isAdded = accordsList.some((a) => a.name.toLowerCase() === accName);
                  return (
                    <button
                      key={accName}
                      type="button"
                      disabled={isAdded}
                      onClick={() => handleAddAccord(accName)}
                      style={{
                        backgroundColor: isAdded ? '#27272a' : palette.color,
                        color: isAdded ? '#71717a' : palette.textColor
                      }}
                      className="px-2.5 py-1 rounded-md text-[11px] font-bold shadow-sm transition disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-110 flex items-center gap-1"
                    >
                      {!isAdded && <Plus className="w-3 h-3 shrink-0" />}
                      <span>{accName}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Acordes Principales separados por comas (igual que la pirámide) */}
            <div className="space-y-1.5">
              <label className="text-[11px] text-stone-300 font-semibold block">
                Acordes principales (separados por comas)
              </label>
              <input
                type="text"
                value={accordNamesText}
                onChange={(e) => handleAccordNamesChange(e.target.value)}
                onBlur={() => {
                  const normalized = accordsList.map((accord) => accord.name).join(', ');
                  lastAccordNamesJoined.current = normalized;
                  setAccordNamesText(normalized);
                  registerCustomAccords(accordsList.map((accord) => accord.name));
                }}
                placeholder="Ej: amaderado, cálido especiado, dulce, cítrico"
                className="w-full bg-black/70 border border-stone-800 rounded-xl px-3.5 py-2 text-xs text-stone-100 placeholder-stone-600 focus:outline-none focus:border-[#C9A84C]"
              />
              <p className="text-[10px] text-stone-500">
                Escribe o pega varios acordes separados por comas; se agregan o quitan de la lista de abajo al instante. También puedes usar los botones de arriba.
              </p>
            </div>

            {/* Current Accords List with Percentage Sliders & Delete */}
            <div className="space-y-2 pt-2">
              <span className="text-[11px] text-stone-300 font-semibold block">
                Acordes asignados a este perfume (vista escalonada de acordes principales):
              </span>

              {accordsList.length === 0 ? (
                <p className="text-xs text-stone-500 italic p-3 bg-black/40 rounded-xl border border-stone-800 text-center">
                  No hay acordes asignados. Selecciona o escribe acordes arriba.
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {accordsList.map((acc, index) => {
                    const palette = getAccordColor(acc.name);
                    return (
                      <div
                        key={`${acc.name}-${index}`}
                        className="flex items-center gap-3 p-2.5 rounded-xl bg-black/80 border border-stone-800 text-xs"
                      >
                        <div
                          style={{ backgroundColor: palette.color, color: palette.textColor }}
                          className="px-3 py-1 rounded-md font-bold text-xs min-w-28 text-center shrink-0 shadow-sm"
                        >
                          {acc.name}
                        </div>

                        <div className="flex-1 flex items-center gap-2">
                          <input
                            type="range"
                            min="30"
                            max="100"
                            value={acc.percentage}
                            onChange={(e) => handleAccordPercentChange(index, Number(e.target.value))}
                            className="flex-1 accent-[#C9A84C] h-1.5 bg-stone-800 rounded-lg cursor-pointer"
                          />
                          <span className="text-[11px] text-stone-400 font-mono w-8 text-right">
                            {acc.percentage}%
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleRemoveAccord(index)}
                          className="p-1 rounded-lg text-stone-500 hover:text-rose-400 hover:bg-stone-900 transition"
                          title="Eliminar acorde"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* PIRÁMIDE OLFATIVA Y NOTAS (Salida, Corazón, Fondo) */}
          <div className="p-5 rounded-2xl bg-[#141414] border border-stone-800 space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-xs uppercase font-bold tracking-wider text-[#F0D080] flex items-center gap-2">
                <Layers className="w-4 h-4" />
                <span>Constructor de Pirámide Olfativa (Selecciona o Escribe)</span>
              </label>
              <span className="text-[11px] text-stone-400">
                Añade notas con un clic o edita el texto
              </span>
            </div>

            {/* Note Picker Selector Toolbar */}
            <div className="p-3.5 rounded-xl bg-black/60 border border-stone-800 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-[11px] text-stone-300 font-semibold">
                  1. Elige a qué nivel de la pirámide deseas agregar notas:
                </span>
                <div className="flex rounded-lg bg-stone-900 p-1 border border-stone-800 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setSelectedPyramidTarget('top')}
                    className={`px-3 py-1 rounded transition ${
                      selectedPyramidTarget === 'top'
                        ? 'bg-[#C9A84C] text-stone-950 shadow'
                        : 'text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    Salida
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPyramidTarget('heart')}
                    className={`px-3 py-1 rounded transition ${
                      selectedPyramidTarget === 'heart'
                        ? 'bg-rose-500 text-white shadow'
                        : 'text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    Corazón
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPyramidTarget('base')}
                    className={`px-3 py-1 rounded transition ${
                      selectedPyramidTarget === 'base'
                        ? 'bg-amber-600 text-white shadow'
                        : 'text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    Fondo
                  </button>
                </div>
              </div>

              {/* Search & Click Notes */}
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-stone-500" />
                  <input
                    type="text"
                    value={notePickerSearch}
                    onChange={(e) => setNotePickerSearch(e.target.value)}
                    placeholder="Buscar nota olfativa (ej: Vainilla, Bergamota, Sándalo, Rosa...)"
                    className="w-full bg-stone-950 border border-stone-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-stone-100 placeholder-stone-600 focus:outline-none focus:border-[#C9A84C]"
                  />
                  {notePickerSearch && (
                    <button
                      type="button"
                      onClick={() => setNotePickerSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-300"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 bg-stone-950/80 rounded-xl border border-stone-800/80">
                  {catalogNoteOptions.filter((n) =>
                    !notePickerSearch.trim() || includesNormalized(n, notePickerSearch)
                  )
                    .slice(0, 40)
                    .map((n) => {
                      const isCurrentInTop = cleanArray(topNotes).some((x) => x.toLowerCase() === n.toLowerCase());
                      const isCurrentInHeart = cleanArray(heartNotes).some((x) => x.toLowerCase() === n.toLowerCase());
                      const isCurrentInBase = cleanArray(baseNotes).some((x) => x.toLowerCase() === n.toLowerCase());
                      const isAlreadyInTarget =
                        selectedPyramidTarget === 'top'
                          ? isCurrentInTop
                          : selectedPyramidTarget === 'heart'
                          ? isCurrentInHeart
                          : isCurrentInBase;

                      return (
                        <button
                          key={n}
                          type="button"
                          onClick={() => addNoteToPyramid(n, selectedPyramidTarget)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition flex items-center gap-1 border ${
                            isAlreadyInTarget
                              ? 'bg-stone-800/60 border-stone-700 text-stone-400 opacity-60'
                              : 'bg-stone-900 border-stone-700 hover:border-[#C9A84C] text-stone-200 hover:text-[#F0D080]'
                          }`}
                        >
                          <Plus className="w-3 h-3 text-[#C9A84C]" />
                          <span>{n}</span>
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>

            {/* Salida */}
            <div className="space-y-2 p-3 rounded-xl bg-black/40 border border-stone-800/80">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-[#F0D080] flex items-center gap-1.5">
                  <span>Notas de Salida (Primeros 15 min):</span>
                </label>
                <span className="text-[10px] text-stone-500 font-mono">
                  {cleanArray(topNotes).length} notas
                </span>
              </div>

              {/* Chips */}
              <div className="flex flex-wrap gap-1.5 min-h-6">
                {cleanArray(topNotes).length === 0 ? (
                  <span className="text-[11px] text-stone-600 italic">Sin notas de salida asignadas</span>
                ) : (
                  cleanArray(topNotes).map((n) => (
                    <span
                      key={n}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-[#1e1708] text-[#F0D080] border border-[#C9A84C]/40 shadow-sm"
                    >
                      <span>{n}</span>
                      <button
                        type="button"
                        onClick={() => removeNoteFromPyramid(n, 'top')}
                        className="hover:text-rose-400 p-0.5 transition"
                        title="Quitar nota"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))
                )}
              </div>

              <input
                type="text"
                value={topNotes}
                onChange={(e) => setTopNotes(e.target.value)}
                placeholder="Ej: Bergamota, Mandarina, Pimienta Rosa"
                className="w-full bg-black/70 border border-stone-800 rounded-xl px-3 py-1.5 text-xs text-stone-100 focus:outline-none focus:border-[#C9A84C]"
              />
            </div>

            {/* Corazón */}
            <div className="space-y-2 p-3 rounded-xl bg-black/40 border border-stone-800/80">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                  <span>Notas de Corazón (2 a 4 horas):</span>
                </label>
                <span className="text-[10px] text-stone-500 font-mono">
                  {cleanArray(heartNotes).length} notas
                </span>
              </div>

              {/* Chips */}
              <div className="flex flex-wrap gap-1.5 min-h-6">
                {cleanArray(heartNotes).length === 0 ? (
                  <span className="text-[11px] text-stone-600 italic">Sin notas de corazón asignadas</span>
                ) : (
                  cleanArray(heartNotes).map((n) => (
                    <span
                      key={n}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-rose-950/60 text-rose-200 border border-rose-800/50 shadow-sm"
                    >
                      <span>{n}</span>
                      <button
                        type="button"
                        onClick={() => removeNoteFromPyramid(n, 'heart')}
                        className="hover:text-rose-400 p-0.5 transition"
                        title="Quitar nota"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))
                )}
              </div>

              <input
                type="text"
                value={heartNotes}
                onChange={(e) => setHeartNotes(e.target.value)}
                placeholder="Ej: Rosa de Damasco, Jazmín Sambac, Lavanda"
                className="w-full bg-black/70 border border-stone-800 rounded-xl px-3 py-1.5 text-xs text-stone-100 focus:outline-none focus:border-rose-400"
              />
            </div>

            {/* Fondo */}
            <div className="space-y-2 p-3 rounded-xl bg-black/40 border border-stone-800/80">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <span>Notas de Fondo / Base (Fijación prolongada):</span>
                </label>
                <span className="text-[10px] text-stone-500 font-mono">
                  {cleanArray(baseNotes).length} notas
                </span>
              </div>

              {/* Chips */}
              <div className="flex flex-wrap gap-1.5 min-h-6">
                {cleanArray(baseNotes).length === 0 ? (
                  <span className="text-[11px] text-stone-600 italic">Sin notas de fondo asignadas</span>
                ) : (
                  cleanArray(baseNotes).map((n) => (
                    <span
                      key={n}
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-amber-950/60 text-amber-200 border border-amber-800/50 shadow-sm"
                    >
                      <span>{n}</span>
                      <button
                        type="button"
                        onClick={() => removeNoteFromPyramid(n, 'base')}
                        className="hover:text-rose-400 p-0.5 transition"
                        title="Quitar nota"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))
                )}
              </div>

              <input
                type="text"
                value={baseNotes}
                onChange={(e) => setBaseNotes(e.target.value)}
                placeholder="Ej: Vainilla, Ámbar, Sándalo, Almizcle"
                className="w-full bg-black/70 border border-stone-800 rounded-xl px-3 py-1.5 text-xs text-stone-100 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          {/* DESCRIPCIÓN SENSORIAL */}
          <div className="p-5 rounded-2xl bg-[#141414] border border-stone-800 space-y-3">
            <label className="block text-xs uppercase font-bold tracking-wider text-[#F0D080]">
              Descripción Sensorial:
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descripción concisa de cómo huele este perfume..."
              className="w-full bg-black/70 border border-stone-800 rounded-xl p-3 text-xs text-stone-100 focus:outline-none focus:border-[#C9A84C] resize-none"
            />
          </div>

          {/* ACTION BUTTONS */}
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleSave}
              className="flex-1 py-3.5 rounded-xl bg-gradient-to-r from-[#C9A84C] to-[#F0D080] text-stone-950 font-bold text-xs uppercase tracking-wider shadow-lg shadow-[#C9A84C]/30 hover:brightness-110 transition flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Guardando...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>Guardar Ficha & Acordes</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isProcessing}
              onClick={handleResetToDefault}
              className="px-4 py-3.5 rounded-xl bg-stone-900 border border-stone-800 hover:border-stone-700 text-stone-400 hover:text-stone-200 text-xs font-semibold transition flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restablecer</span>
            </button>

            <button
              type="button"
              disabled={isProcessing}
              onClick={onClose}
              className="px-5 py-3.5 rounded-xl border border-stone-800 text-stone-400 hover:text-white text-xs font-semibold transition"
            >
              Cancelar
            </button>
          </div>
        </div>
      </div>

      {/* Google Lens Image Upload Modal for Bottle Photo */}
      <GoogleImageUploadModal
        isOpen={isGooglePhotoModalOpen}
        onClose={() => setIsGooglePhotoModalOpen(false)}
        onImageSelected={(url) => processAndSetImage(url, '¡Foto real del frasco optimizada con éxito!')}
        title={`Buscar foto para ${fragranceName || fragrance.name}`}
        subtitle="Arrastra una foto del frasco desde Google, tu equipo o pega con Ctrl+V"
        currentImage={imageUrl || previewPhoto}
        theme="dark"
      />

      <CodeConflictModal
        isOpen={Boolean(codeConflict)}
        code={codeConflict?.code || ''}
        existingName={codeConflict?.existingName}
        existingBrand={codeConflict?.existingBrand}
        busy={isReplacingCode}
        onReplace={handleReplaceCode}
        onRetry={handleRetryCode}
      />
    </div>,
    document.body
  );
};
