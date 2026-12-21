import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MainCategory } from '../data/fraganzaCatalog';
import {
  QuizAppearance,
  QuizConfig,
  QuizQuestion,
  QuizSubfamily,
  QuizImageShape,
  QuizImagePosition,
  QuizImageSide,
  DEFAULT_QUIZ_APPEARANCE,
  getDefaultQuizConfig,
  normalizeQuizConfig
} from '../data/quizConfig';
import { QUIZ_OPTION_IMAGES, getQuizSubfamilyImage } from '../data/quizVisuals';
import { getCustomizedCatalog } from '../services/catalogStore';
import { syncQuizNotesWithCatalog } from '../utils/quizNoteAssignment';
import {
  getCachedQuizConfig,
  loadQuizConfig,
  resetQuizConfig,
  saveQuizConfig
} from '../services/quizConfigStore';
import { compressImage } from '../utils/imageCompressor';
import { getFamilyLabel } from '../utils/familyLabels';
import {
  Save,
  RotateCcw,
  ChevronDown,
  ChevronRight,
  Plus,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ListChecks,
  Image as ImageIcon,
  Upload,
  X
} from 'lucide-react';

const FAMILIES: MainCategory[] = [
  'Floral',
  'Dulce / Acaramelado',
  'Cítrico / Acuático',
  'Amaderado / Oriental'
];

const inputClass =
  'w-full bg-black/70 border border-stone-700 rounded-xl px-3 py-2 text-xs text-stone-100 placeholder-stone-500 focus:outline-none focus:border-[#C9A84C]';

const labelClass = 'text-[11px] font-semibold text-[#F0D080] block mb-1';

/**
 * Editor de las preguntas y opciones del Test Inteligente.
 *
 * Solo se editan los textos visibles (títulos, subtítulos, etiquetas, iconos y
 * descripciones). Los `id` internos no se tocan para que el algoritmo siga
 * funcionando igual. Los acordes de la pregunta "elige hasta dos" sí se pueden
 * añadir o eliminar porque el motor los puntúa por sus notas de muestra.
 */
export const AdminQuizEditor: React.FC = () => {
  const [config, setConfig] = useState<QuizConfig>(() => getCachedQuizConfig());
  const [openQuestion, setOpenQuestion] = useState<number | null>(0);
  const [activeFamily, setActiveFamily] = useState<MainCategory>('Floral');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    loadQuizConfig()
      .then((next) => {
        if (!active) return;
        // Muestra siempre todas las notas del catálogo, incluidas las nuevas.
        setConfig(syncQuizNotesWithCatalog(next, getCustomizedCatalog()).config);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const familySubfamilies = useMemo(
    () => config.subfamilies?.[activeFamily] || [],
    [config.subfamilies, activeFamily]
  );

  const updateQuestion = (id: number, patch: Partial<QuizQuestion>) => {
    setConfig((prev) => ({
      ...prev,
      questions: prev.questions.map((question) =>
        question.id === id ? { ...question, ...patch } : question
      )
    }));
    setStatus(null);
  };

  const updateOption = (
    questionId: number,
    optionId: string,
    patch: {
      label?: string;
      description?: string;
      icon?: string;
      image?: string;
      imageShape?: QuizImageShape;
      imagePosition?: QuizImagePosition;
      imageSide?: QuizImageSide;
      hideImage?: boolean;
      codeRef?: string;
    }
  ) => {
    setConfig((prev) => ({
      ...prev,
      questions: prev.questions.map((question) =>
        question.id === questionId
          ? {
              ...question,
              options: question.options.map((option) =>
                option.id === optionId ? { ...option, ...patch } : option
              )
            }
          : question
      )
    }));
    setStatus(null);
  };

  const updateAppearance = (patch: Partial<QuizAppearance>) => {
    setConfig((prev) => ({
      ...prev,
      appearance: {
        ...DEFAULT_QUIZ_APPEARANCE,
        ...(prev.appearance || {}),
        ...patch
      }
    }));
    setStatus(null);
  };

  const updateSubfamily = (index: number, patch: Partial<QuizSubfamily>) => {
    setConfig((prev) => {
      const list = [...(prev.subfamilies?.[activeFamily] || [])];
      if (!list[index]) return prev;
      list[index] = { ...list[index], ...patch };
      return {
        ...prev,
        subfamilies: { ...prev.subfamilies, [activeFamily]: list }
      };
    });
    setStatus(null);
  };

  const addSubfamily = () => {
    setConfig((prev) => {
      const list = [...(prev.subfamilies?.[activeFamily] || [])];
      const baseId = `acorde-personalizado-${activeFamily}-${Date.now()}`;
      list.push({
        id: baseId,
        label: 'Nuevo acorde',
        icon: '✨',
        subgroup: 'Acordes',
        division: activeFamily === 'Floral' ? 'Floral' : undefined,
        notesSample: [],
        desc: 'Describe este acorde para que el algoritmo lo reconozca.'
      });
      return {
        ...prev,
        subfamilies: { ...prev.subfamilies, [activeFamily]: list }
      };
    });
    setStatus(null);
  };

  const removeSubfamily = (index: number) => {
    setConfig((prev) => {
      const list = [...(prev.subfamilies?.[activeFamily] || [])];
      list.splice(index, 1);
      return {
        ...prev,
        subfamilies: { ...prev.subfamilies, [activeFamily]: list }
      };
    });
    setStatus(null);
  };

  /** Añade una pregunta nueva al final del test. */
  const addQuestion = () => {
    const maxId = config.questions.reduce(
      (highest, question) => Math.max(highest, question.id),
      -1
    );
    const nextId = Math.max(10, maxId + 1);
    const stamp = Date.now();
    const nextQuestion: QuizQuestion = {
      id: nextId,
      title: 'Nueva pregunta',
      subtitle: 'Describe qué quieres saber de la persona.',
      showImages: false,
      options: [
        {
          id: `opcion-${nextId}-${stamp}-1`,
          label: 'Opción 1',
          description: ''
        },
        {
          id: `opcion-${nextId}-${stamp}-2`,
          label: 'Opción 2',
          description: ''
        }
      ]
    };

    setConfig((prev) => ({
      ...prev,
      questions: [...prev.questions, nextQuestion]
    }));
    setOpenQuestion(nextId);
    setStatus(null);
  };

  /** Elimina una pregunta completa (con confirmación). */
  const removeQuestion = (id: number) => {
    if (config.questions.length <= 1) {
      setStatus({
        type: 'error',
        text: 'El test debe conservar al menos una pregunta.'
      });
      return;
    }
    const target = config.questions.find((question) => question.id === id);
    if (
      !window.confirm(
        `¿Eliminar la pregunta "${target?.title || 'sin título'}" y todas sus opciones?`
      )
    ) {
      return;
    }
    setConfig((prev) => ({
      ...prev,
      questions: prev.questions.filter((question) => question.id !== id)
    }));
    setOpenQuestion((current) => (current === id ? null : current));
    setStatus(null);
  };

  /** Añade una opción de respuesta a una pregunta. */
  const addOption = (questionId: number) => {
    const stamp = Date.now();
    setConfig((prev) => ({
      ...prev,
      questions: prev.questions.map((question) => {
        if (question.id !== questionId) return question;
        return {
          ...question,
          options: [
            ...question.options,
            {
              id: `opcion-${questionId}-${stamp}-${question.options.length + 1}`,
              label: `Opción ${question.options.length + 1}`,
              description: ''
            }
          ]
        };
      })
    }));
    setStatus(null);
  };

  /** Elimina una opción de respuesta conservando al menos una por pregunta. */
  const removeOption = (questionId: number, optionId: string) => {
    const question = config.questions.find((item) => item.id === questionId);
    if (!question) return;
    if (question.options.length <= 1) {
      setStatus({
        type: 'error',
        text: 'Cada pregunta debe conservar al menos una opción de respuesta.'
      });
      return;
    }
    setConfig((prev) => ({
      ...prev,
      questions: prev.questions.map((item) =>
        item.id === questionId
          ? {
              ...item,
              options: item.options.filter((option) => option.id !== optionId)
            }
          : item
      )
    }));
    setStatus(null);
  };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    setStatus(null);
    try {
      await saveQuizConfig(normalizeQuizConfig(config));
      setConfig(normalizeQuizConfig(config));
      setStatus({ type: 'ok', text: 'Test guardado. Los visitantes ya ven los cambios.' });
    } catch (err) {
      setStatus({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo guardar el test. Revisa tu sesión de administrador.'
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = async () => {
    if (isSaving) return;
    if (!window.confirm('¿Restaurar las preguntas y opciones originales del test?')) return;
    setIsSaving(true);
    setStatus(null);
    try {
      await resetQuizConfig();
      setConfig(getDefaultQuizConfig());
      setStatus({ type: 'ok', text: 'Test restaurado a los valores originales.' });
    } catch (err) {
      setStatus({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo restaurar el test. Revisa tu sesión de administrador.'
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <div className="p-4 rounded-2xl bg-[#141414] border border-[#C9A84C]/30 space-y-1">
        <h4 className="text-sm font-bold text-stone-100 flex items-center gap-2">
          <ListChecks className="w-4 h-4 text-[#F0D080]" />
          <span>Editor del Test Inteligente</span>
        </h4>
        <p className="text-xs text-stone-400">
          Cambia los textos, iconos y acordes que ven los visitantes. También puedes añadir o
          eliminar preguntas y opciones de respuesta. Los cambios se guardan en Supabase y se
          aplican a todo el mundo.
        </p>
      </div>

      <div className="p-4 rounded-2xl bg-[#121212] border border-stone-800 space-y-3">
        <div className="flex items-center gap-2">
          <ImageIcon className="w-4 h-4 text-[#F0D080]" />
          <h5 className="text-xs font-bold text-stone-100 uppercase tracking-wider">
            Fondo del Test
          </h5>
        </div>
        <p className="text-[11px] text-stone-400">
          Sube una foto o pega una URL para el fondo de la tarjeta del test. El velo y el desenfoque
          mantienen los textos legibles.
        </p>

        <ImageField
          label="Imagen de fondo"
          value={config.appearance?.backgroundImage || ''}
          onChange={(value) => updateAppearance({ backgroundImage: value })}
          aspect="wide"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>
              Velo de lectura: {config.appearance?.overlayOpacity ?? 78}%
            </label>
            <input
              type="range"
              min={0}
              max={100}
              value={config.appearance?.overlayOpacity ?? 78}
              onChange={(e) => updateAppearance({ overlayOpacity: Number(e.target.value) })}
              className="w-full accent-[#C9A84C]"
            />
          </div>
          <div>
            <label className={labelClass}>
              Desenfoque: {config.appearance?.backgroundBlur ?? 2}px
            </label>
            <input
              type="range"
              min={0}
              max={20}
              value={config.appearance?.backgroundBlur ?? 2}
              onChange={(e) => updateAppearance({ backgroundBlur: Number(e.target.value) })}
              className="w-full accent-[#C9A84C]"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving || isLoading}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#C9A84C] to-[#F0D080] text-stone-950 font-bold text-xs shadow-lg hover:brightness-110 flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          <span>{isSaving ? 'Guardando…' : 'Guardar Test'}</span>
        </button>

        <button
          type="button"
          onClick={handleReset}
          disabled={isSaving || isLoading}
          className="px-4 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 font-bold text-xs transition-colors flex items-center gap-1.5 border border-stone-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#C9A84C]" />
          <span>Restaurar Originales</span>
        </button>

        {isLoading && (
          <span className="text-[11px] text-stone-400 flex items-center gap-1.5">
            <Loader2 className="w-3 h-3 animate-spin" /> Cargando configuración…
          </span>
        )}
      </div>

      {status && (
        <div
          className={`p-3 rounded-xl text-xs flex items-start gap-2 border ${
            status.type === 'ok'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : 'bg-red-500/15 border-red-500/40 text-red-300'
          }`}
        >
          {status.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{status.text}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-stone-400">
          {config.questions.length} pregunta{config.questions.length === 1 ? '' : 's'} en el test
        </p>
        <button
          type="button"
          onClick={addQuestion}
          className="px-3 py-2 rounded-xl text-[11px] font-bold text-stone-950 bg-gradient-to-r from-[#C9A84C] to-[#F0D080] hover:brightness-110 shadow flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" /> Añadir pregunta
        </button>
      </div>

      <div className="space-y-2">
        {config.questions.map((question, questionIndex) => {
          const isOpen = openQuestion === question.id;
          const isFamilyQuestion = question.id === 6;
          return (
            <div
              key={question.id}
              className="rounded-2xl bg-[#121212] border border-stone-800 overflow-hidden"
            >
              <div className="flex items-center gap-1 pr-2">
                <button
                  type="button"
                  onClick={() => setOpenQuestion(isOpen ? null : question.id)}
                  className="flex-1 min-w-0 px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-stone-900/60 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-[#C9A84C]/20 border border-[#C9A84C]/40 text-[#F0D080] text-[11px] font-bold flex items-center justify-center shrink-0">
                      {questionIndex + 1}
                    </span>
                    <span className="text-xs font-semibold text-stone-200 truncate">
                      {question.title}
                    </span>
                  </div>
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4 text-[#C9A84C] shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-stone-500 shrink-0" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => removeQuestion(question.id)}
                  disabled={config.questions.length <= 1}
                  title="Eliminar pregunta"
                  aria-label={`Eliminar pregunta ${questionIndex + 1}`}
                  className="p-2 rounded-lg text-red-300 bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {isOpen && (
                <div className="px-4 pb-4 space-y-4 border-t border-stone-800 pt-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>
                        {question.id === 0 ? 'Pregunta' : 'Pregunta (para mí)'}
                      </label>
                      <input
                        type="text"
                        value={question.title}
                        onChange={(e) => updateQuestion(question.id, { title: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    {question.id !== 0 && (
                      <div>
                        <label className={labelClass}>Pregunta (para otra persona)</label>
                        <input
                          type="text"
                          value={question.titleForOther || ''}
                          onChange={(e) =>
                            updateQuestion(question.id, { titleForOther: e.target.value })
                          }
                          placeholder={question.title}
                          className={inputClass}
                        />
                      </div>
                    )}
                    <div>
                      <label className={labelClass}>
                        {question.id === 0 ? 'Texto de apoyo' : 'Texto de apoyo (para mí)'}
                      </label>
                      <input
                        type="text"
                        value={question.subtitle || ''}
                        onChange={(e) => updateQuestion(question.id, { subtitle: e.target.value })}
                        className={inputClass}
                      />
                    </div>
                    {question.id !== 0 && (
                      <div>
                        <label className={labelClass}>Texto de apoyo (para otra persona)</label>
                        <input
                          type="text"
                          value={question.subtitleForOther || ''}
                          onChange={(e) =>
                            updateQuestion(question.id, { subtitleForOther: e.target.value })
                          }
                          placeholder={question.subtitle || ''}
                          className={inputClass}
                        />
                      </div>
                    )}
                  </div>

                  <div className={`flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border ${
                    question.showImages === false
                      ? 'bg-red-500/10 border-red-500/30'
                      : 'bg-stone-900/60 border-stone-800'
                  }`}>
                    <div>
                      <span className={labelClass}>Imágenes de esta pregunta</span>
                      <p className="text-[10px] text-stone-500">
                        Desactívalas si esta pregunta debe verse solo con texto.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateQuestion(question.id, { showImages: question.showImages === false })
                      }
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border ${
                        question.showImages === false
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                          : 'bg-red-500/10 text-red-300 border-red-500/30'
                      }`}
                    >
                      {question.showImages === false ? 'Activar imágenes' : 'Quitar imágenes'}
                    </button>
                  </div>

                  {isFamilyQuestion ? (
                    <div className="space-y-3">
                      <div>
                        <label className={labelClass}>Familia olfativa a editar</label>
                        <div className="flex flex-wrap gap-2">
                          {FAMILIES.map((family) => (
                            <button
                              key={family}
                              type="button"
                              onClick={() => setActiveFamily(family)}
                              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                                activeFamily === family
                                  ? 'bg-[#C9A84C] text-stone-950 border-[#C9A84C]'
                                  : 'bg-stone-900 text-stone-300 border-stone-700 hover:border-[#C9A84C]/50'
                              }`}
                            >
                              {getFamilyLabel(family)}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-3">
                        {familySubfamilies.map((sub, index) => (
                          <div
                            key={sub.id}
                            className="p-3 rounded-xl bg-stone-900/60 border border-stone-800 space-y-2"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                              <div className="sm:col-span-6">
                                <label className={labelClass}>Acorde</label>
                                <input
                                  type="text"
                                  value={sub.label}
                                  onChange={(e) => updateSubfamily(index, { label: e.target.value })}
                                  className={inputClass}
                                />
                              </div>
                              <div className="sm:col-span-6">
                                <label className={labelClass}>Grupo</label>
                                <input
                                  type="text"
                                  value={sub.subgroup}
                                  onChange={(e) =>
                                    updateSubfamily(index, { subgroup: e.target.value })
                                  }
                                  className={inputClass}
                                />
                              </div>
                            </div>
                              {activeFamily === 'Floral' && (
                                <div>
                                  <label className={labelClass}>División interna</label>
                                  <select
                                    value={sub.division || 'Floral'}
                                    onChange={(e) =>
                                      updateSubfamily(index, {
                                        division: e.target.value as 'Floral' | 'Frutal'
                                      })
                                    }
                                    className={inputClass}
                                  >
                                    <option value="Floral">Floral</option>
                                    <option value="Frutal">Frutal</option>
                                  </select>
                                </div>
                              )}
                            <div>
                              <label className={labelClass}>Descripción</label>
                              <input
                                type="text"
                                value={sub.desc}
                                onChange={(e) => updateSubfamily(index, { desc: e.target.value })}
                                className={inputClass}
                              />
                            </div>
                            <ImageField
                              label="Imagen del acorde"
                              value={sub.image || ''}
                              fallback={getQuizSubfamilyImage(sub.notesSample)}
                              onChange={(value) => updateSubfamily(index, { image: value })}
                            />
                            <div>
                              <label className={labelClass}>
                                Notas que lo activan (separadas por coma)
                              </label>
                              <NotesInput
                                value={sub.notesSample}
                                onChange={(notes) =>
                                  updateSubfamily(index, { notesSample: notes })
                                }
                              />
                            </div>
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() => removeSubfamily(index)}
                                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-red-300 bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 flex items-center gap-1"
                              >
                                <Trash2 className="w-3 h-3" /> Eliminar acorde
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={addSubfamily}
                        className="px-3 py-2 rounded-xl text-[11px] font-bold text-stone-200 bg-stone-800 hover:bg-stone-700 border border-stone-700 flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#C9A84C]" /> Añadir acorde a {activeFamily}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <label className={labelClass}>Opciones de respuesta</label>
                      <div className="space-y-2">
                        {question.options.map((option) => (
                          <div
                            key={option.id}
                            className="p-3 rounded-xl bg-stone-900/60 border border-stone-800 grid grid-cols-1 sm:grid-cols-12 gap-2"
                          >
                            {option.codeRef !== undefined && (
                              <div className="sm:col-span-2">
                                <label className={labelClass}>Código</label>
                                <input
                                  type="text"
                                  value={option.codeRef || ''}
                                  onChange={(e) =>
                                    updateOption(question.id, option.id, {
                                      codeRef: e.target.value
                                    })
                                  }
                                  className={inputClass}
                                />
                              </div>
                            )}
                            <div className={option.codeRef !== undefined ? 'sm:col-span-10' : 'sm:col-span-12'}>
                              <label className={labelClass}>Etiqueta</label>
                              <input
                                type="text"
                                value={option.label}
                                onChange={(e) =>
                                  updateOption(question.id, option.id, { label: e.target.value })
                                }
                                className={inputClass}
                              />
                            </div>
                            <div className="sm:col-span-12">
                              <label className={labelClass}>Descripción</label>
                              <input
                                type="text"
                                value={option.description}
                                onChange={(e) =>
                                  updateOption(question.id, option.id, {
                                    description: e.target.value
                                  })
                                }
                                className={inputClass}
                              />
                            </div>
                            <div className="sm:col-span-12">
                              <ImageField
                                label="Imagen de la opción"
                                value={option.image || ''}
                                fallback={QUIZ_OPTION_IMAGES[String(question.id)]?.[option.id]}
                                onChange={(value) =>
                                  updateOption(question.id, option.id, { image: value })
                                }
                              />
                            </div>
                            <div className="sm:col-span-4">
                              <label className={labelClass}>Forma de la imagen</label>
                              <select
                                value={option.imageShape || 'banner'}
                                onChange={(e) =>
                                  updateOption(question.id, option.id, {
                                    imageShape: e.target.value as QuizImageShape
                                  })
                                }
                                className={inputClass}
                              >
                                <option value="banner">Panorámica (ancho completo)</option>
                                <option value="soft">Panorámica redondeada</option>
                                <option value="square">Cuadrada</option>
                                <option value="circle">Círculo</option>
                              </select>
                            </div>
                            <div className="sm:col-span-4">
                              <label className={labelClass}>Encuadre de la imagen</label>
                              <select
                                value={option.imagePosition || 'center'}
                                onChange={(e) =>
                                  updateOption(question.id, option.id, {
                                    imagePosition: e.target.value as QuizImagePosition
                                  })
                                }
                                className={inputClass}
                              >
                                <option value="center">Centro</option>
                                <option value="top">Arriba</option>
                                <option value="bottom">Abajo</option>
                                <option value="left">Izquierda</option>
                                <option value="right">Derecha</option>
                              </select>
                            </div>
                            <div className="sm:col-span-4">
                              <label className={labelClass}>Posición de la imagen en la tarjeta</label>
                              <select
                                value={option.imageSide || 'top'}
                                onChange={(e) =>
                                  updateOption(question.id, option.id, {
                                    imageSide: e.target.value as QuizImageSide
                                  })
                                }
                                className={inputClass}
                              >
                                <option value="top">Arriba (ancho completo)</option>
                                <option value="left">A la izquierda</option>
                                <option value="right">A la derecha</option>
                              </select>
                            </div>
                            <div className="sm:col-span-12 flex items-center justify-between gap-2 p-2 rounded-lg bg-black/30 border border-stone-800">
                              <span className="text-[10px] text-stone-400">
                                {option.hideImage
                                  ? 'Imagen oculta para esta opción.'
                                  : 'La imagen se muestra en la tarjeta.'}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateOption(question.id, option.id, {
                                    hideImage: !option.hideImage
                                  })
                                }
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                                  option.hideImage
                                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                                    : 'bg-red-500/10 text-red-300 border-red-500/30'
                                }`}
                              >
                                {option.hideImage ? 'Mostrar imagen' : 'Ocultar imagen'}
                              </button>
                            </div>
                            <div className="sm:col-span-12 flex justify-end pt-1">
                              <button
                                type="button"
                                onClick={() => removeOption(question.id, option.id)}
                                disabled={question.options.length <= 1}
                                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-red-300 bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                <Trash2 className="w-3 h-3" /> Eliminar opción
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => addOption(question.id)}
                        className="px-3 py-2 rounded-xl text-[11px] font-bold text-stone-200 bg-stone-800 hover:bg-stone-700 border border-stone-700 flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#C9A84C]" /> Añadir opción
                      </button>
                      <p className="text-[10px] text-stone-500">
                        Puedes cambiar los textos, las imágenes y el orden de las opciones. El
                        algoritmo reconoce las opciones originales y aprende del texto de las nuevas.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/** Campo de imagen con vista previa, URL y subida desde el dispositivo. */
const ImageField: React.FC<{
  label: string;
  value: string;
  fallback?: string;
  onChange: (value: string) => void;
  aspect?: 'wide' | 'square';
}> = ({ label, value, fallback, onChange, aspect = 'wide' }) => {
  const [failed, setFailed] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const preview = (value || fallback || '').trim();

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const reader = new FileReader();
      const raw = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const optimized = await compressImage(
        raw,
        aspect === 'wide' ? 1200 : 800,
        aspect === 'wide' ? 800 : 800,
        0.82
      );
      onChange(optimized || raw);
      setFailed(false);
    } catch {
      // Si falla la optimización, conservamos la imagen original.
    } finally {
      setIsUploading(false);
      event.target.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <label className={labelClass}>{label}</label>
      <div className="flex flex-col sm:flex-row gap-3 items-start">
        <div
          className={`relative shrink-0 overflow-hidden rounded-xl border border-stone-700 bg-black/60 ${
            aspect === 'wide' ? 'w-full sm:w-40 h-24' : 'w-24 h-24'
          }`}
        >
          {preview && !failed ? (
            <img
              src={preview}
              alt={label}
              loading="lazy"
              onError={() => setFailed(true)}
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
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              setFailed(false);
            }}
            placeholder="https://... o ./assets/..."
            className={inputClass}
          />
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-[11px] font-semibold text-stone-200 cursor-pointer transition-colors">
              {isUploading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C9A84C]" />
              ) : (
                <Upload className="w-3.5 h-3.5 text-[#C9A84C]" />
              )}
              <span>{isUploading ? 'Optimizando…' : 'Subir imagen'}</span>
              <input type="file" accept="image/*" onChange={handleFile} className="hidden" />
            </label>
            {value && (
              <button
                type="button"
                onClick={() => onChange('')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-[11px] font-semibold text-red-300 transition-colors"
              >
                <X className="w-3 h-3" /> Quitar imagen
              </button>
            )}
          </div>
          {!value && fallback && (
            <p className="text-[10px] text-stone-500">
              Se está usando la imagen predeterminada. Sube o pega otra para reemplazarla.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

/** Campo de notas que conserva las comas mientras se escribe. */
const NotesInput: React.FC<{ value: string[]; onChange: (notes: string[]) => void }> = ({
  value,
  onChange
}) => {
  const joined = value.join(', ');
  const [text, setText] = useState(joined);
  const lastJoined = useRef(joined);

  useEffect(() => {
    if (lastJoined.current !== joined) {
      lastJoined.current = joined;
      setText(joined);
    }
  }, [joined]);

  return (
    <input
      type="text"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const next = e.target.value
          .split(',')
          .map((note) => note.trim())
          .filter(Boolean);
        lastJoined.current = next.join(', ');
        onChange(next);
      }}
      placeholder="Ej. Vainilla, Caramelo, Praliné"
      className={inputClass}
    />
  );
};
