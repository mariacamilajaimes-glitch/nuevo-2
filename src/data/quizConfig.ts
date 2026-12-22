import { MainCategory } from './fraganzaCatalog';
import { EXPANDED_SUBFAMILIES_FOR_QUIZ } from './fragranticaNotesDictionary';
import {
  buildCanonicalNoteMap,
  canonicalizeNoteList
} from '../utils/noteNormalization';

/**
 * Configuración editable del Test Inteligente.
 *
 * Las preguntas y opciones que ve el visitante salen de aquí. El panel de
 * administrador puede cambiar los textos y guardarlos en Supabase; el
 * algoritmo usa los `id` internos (que no cambian) para que las ediciones
 * nunca rompan la recomendación.
 */

export type QuizImageShape = 'banner' | 'soft' | 'square' | 'circle';
export type QuizImagePosition = 'center' | 'top' | 'bottom' | 'left' | 'right';
/** Lado de la tarjeta donde se coloca la imagen de la opción. */
export type QuizImageSide = 'top' | 'left' | 'right';

export interface QuizOption {
  /** Valor interno que usa el algoritmo. No se edita desde el panel. */
  id: string;
  label: string;
  description: string;
  /** @deprecated Se conserva como respaldo para configuraciones antiguas. */
  icon?: string;
  /** Imagen representativa de la opción (foto, URL o data URI). */
  image?: string;
  /** Forma de la imagen en la tarjeta del test. */
  imageShape?: QuizImageShape;
  /** Punto de encuadre de la imagen. */
  imagePosition?: QuizImagePosition;
  /** Lado de la tarjeta donde se coloca la imagen (arriba, izquierda o derecha). */
  imageSide?: QuizImageSide;
  /** Oculta la imagen de esta opción (incluida la predeterminada). */
  hideImage?: boolean;
  codeRef?: string;
}

export interface QuizAppearance {
  /** Imagen de fondo del test. */
  backgroundImage?: string;
  /** Opacidad del velo sobre la imagen (0–100). */
  overlayOpacity?: number;
  /** Desenfoque de la imagen de fondo (0–20 px). */
  backgroundBlur?: number;
}

export interface QuizQuestion {
  id: number;
  title: string;
  titleForOther?: string;
  subtitle?: string;
  subtitleForOther?: string;
  /** Si es false, la pregunta se muestra solo con texto (sin imágenes). */
  showImages?: boolean;
  options: QuizOption[];
}

export interface QuizSubfamily {
  /** Valor interno que usa el algoritmo. No se edita desde el panel. */
  id: string;
  label: string;
  /** @deprecated Se conserva como respaldo para configuraciones antiguas. */
  icon: string;
  /** Imagen representativa del acorde. */
  image?: string;
  subgroup: string;
  /** División interna de una familia mixta (p. ej. Floral / Frutal). */
  division?: 'Floral' | 'Frutal';
  notesSample: string[];
  desc: string;
}

export interface QuizConfig {
  version: number;
  questions: QuizQuestion[];
  subfamilies: Record<string, QuizSubfamily[]>;
  appearance?: QuizAppearance;
}

export const QUIZ_CONFIG_VERSION = 1;

const DEFAULT_QUESTIONS: QuizQuestion[] = [
  {
    id: 0,
    title: '¿A quién va dirigida la fragancia?',
    subtitle:
      'Permite al algoritmo calibrar sugerencias para uso personal o para obsequiar a alguien especial.',
    options: [
      {
        id: 'me',
        label: 'Para mí',
        description: 'Desea encontrar su nueva firma olfativa predilecta'
      },
      {
        id: 'other',
        label: 'Para otra persona',
        description: 'Busca sorprender a alguien especial con una fragancia inolvidable'
      }
    ]
  },
  {
    id: 1,
    title: '¿Qué perfil o género de fragancia buscas para ti?',
    titleForOther: '¿Qué perfil o género de fragancia busca la persona?',
    subtitle: 'Filtraremos de inmediato nuestro catálogo según tu preferencia.',
    subtitleForOther:
      'Filtraremos de inmediato nuestro catálogo según el perfil seleccionado.',
    options: [
      {
        id: 'Dama',
        label: 'Dama',
        codeRef: 'D-',
        description:
          'Elegancia femenina, florales radiantes, dulces y frutales chic'
      },
      {
        id: 'Caballero',
        label: 'Caballero',
        codeRef: 'C-',
        description:
          'Varonil, maderas nobles, especias cálidas y acordes fougère'
      },
      {
        id: 'Unisex',
        label: 'Unisex / Sin preferencia',
        codeRef: 'U-',
        description:
          'Composiciones modernas y versátiles sin distinción de género'
      }
    ]
  },
  {
    id: 2,
    title: '¿En qué rango de edad te encuentras?',
    titleForOther: '¿En qué rango de edad se encuentra la persona?',
    subtitle:
      'Nos permite calibrar entre propuestas juveniles dinámicas o creaciones maduras y señoriales para ti.',
    subtitleForOther:
      'Ayuda a calibrar entre propuestas juveniles dinámicas o creaciones maduras y señoriales.',
    options: [
      {
        id: '15-20',
        label: '15–20 años',
        description: 'Chispeante, fresco y juvenil'
      },
      {
        id: '21-30',
        label: '21–30 años',
        description: 'Moderno, seductor y fiestero'
      },
      {
        id: '31-45',
        label: '31–45 años',
        description: 'Sofisticado, ejecutivo y seguro'
      },
      {
        id: '46+',
        label: '46 años o más',
        description: 'Distinguido, aristocrático y clásico'
      }
    ]
  },
  {
    id: 3,
    title: '¿Qué tipo de piel tienes?',
    titleForOther: '¿Qué tipo de piel posee la persona?',
    subtitle:
      'Tu química dérmica y nivel de hidratación influyen directamente en la fijación y duración de tu perfume.',
    subtitleForOther:
      'La química dérmica y el nivel de hidratación influyen directamente en la fijación y duración del perfume.',
    options: [
      {
        id: 'Piel Seca',
        label: 'Piel Seca',
        icon: '🏜️',
        description:
          'Absorbe el perfume rápido; recomendamos fórmulas con mayor fijación o acordes densos como ámbar, maderas nobles y vainilla.'
      },
      {
        id: 'Piel Mixta',
        label: 'Piel Mixta',
        icon: '⚖️',
        description:
          'Zona T con mayor oleosidad; equilibrio óptimo para proyectar acordes aromáticos, especiados y notas intermedias.'
      },
      {
        id: 'Normal',
        label: 'Piel Normal',
        icon: '🌸',
        description:
          'Equilibrio perfecto de pH e hidratación; proyecta fielmente cualquier composición olfativa de salida a fondo.'
      },
      {
        id: 'Piel Grasa',
        label: 'Piel Grasa',
        icon: '✨',
        description:
          'Mayor oleosidad natural; intensifica y proyecta mucho más el perfume; las fragancias frescas y acuáticas duran horas prolongadas.'
      }
    ]
  },
  {
    id: 4,
    title: '¿Qué nivel de intensidad o proyección prefieres?',
    titleForOther: '¿Qué nivel de intensidad o proyección prefiere la persona?',
    subtitle:
      'Define el radio de proyección y la huella sensorial que deseas dejar en tu entorno.',
    subtitleForOther:
      'Define el radio de proyección y la huella sensorial que dejará en el ambiente.',
    options: [
      {
        id: 'Suave / Fresca',
        label: 'Suave / Fresca',
        icon: '🌿',
        description:
          'Discreta, ligera, ideal para el día a día y cercanía sin saturar el espacio'
      },
      {
        id: 'Equilibrada',
        label: 'Equilibrada',
        icon: '✨',
        description:
          'Ni demasiado tenue ni abrumadora, altamente versátil y elegante en cualquier momento'
      },
      {
        id: 'Intensa',
        label: 'Intensa',
        icon: '🔥',
        description:
          'Proyección fuerte, gran estela duradera que deja huella inolvidable a su paso'
      }
    ]
  },
  {
    id: 5,
    title: '¿Qué familia olfativa despierta mayor afinidad en ti?',
    titleForOther:
      '¿Qué familia olfativa despierta mayor afinidad en la persona?',
    subtitle:
      'Representa el pilar y carácter aromático predominante que más disfrutas.',
    subtitleForOther:
      'Representa el pilar y carácter aromático predominante de la fragancia.',
    options: [
      {
        id: 'Floral',
        label: 'Floral / Frutal',
        icon: '🌸',
        description:
          'Rosas románticas, jazmín noble, peonía fresca y lavanda, o frutas rojas, tropicales y de hueso'
      },
      {
        id: 'Dulce / Acaramelado',
        label: 'Dulce / Acaramelado',
        icon: '🍯',
        description:
          'Vainilla cremosa, caramelo, haba tonka y pralinés adictivos'
      },
      {
        id: 'Cítrico / Acuático',
        label: 'Cítrico / Acuático',
        icon: '🍋',
        description:
          'Bergamota viva, limón siciliano, brisa marina y frescor revitalizante'
      },
      {
        id: 'Amaderado / Oriental',
        label: 'Amaderado / Oriental',
        icon: '🌲',
        description:
          'Sándalo cremoso, oud árabe, ámbar gris, especias cálidas y cuero'
      }
    ]
  },
  {
    id: 6,
    title: '¿Cuáles de estos acordes aromáticos prefieres o disfrutas más?',
    titleForOther:
      '¿Cuáles de estos acordes aromáticos prefiere o disfruta más la persona?',
    subtitle: 'Aromas catalogados según la familia',
    options: []
  },
  {
    id: 7,
    title: '¿Qué buscas en un perfume?',
    titleForOther: '¿Qué busca esa persona en un perfume?',
    subtitle:
      'Elige el propósito, estilo y sensación que deseas proyectar para filtrar las opciones ideales de Fraganza.',
    subtitleForOther:
      'Define el estilo o la sensación que mejor encaja con sus momentos y personalidad.',
    options: [
      {
        id: 'Inolvidable',
        label: 'Que sea Inolvidable',
        icon: '✨',
        description:
          'Estela magnética y memorable que despierte elogios y deje una huella única a donde vayas.'
      },
      {
        id: 'Agradable',
        label: 'Que sea Agradable',
        icon: '😊',
        description:
          'Equilibrado, acogedor y fácil de gustar a todos, ideal para causar una impresión positiva sin abrumar.'
      },
      {
        id: 'Versatil',
        label: 'Que sea Versátil',
        icon: '🎯',
        description:
          'Todo terreno infalible que combine armónicamente con cualquier atuendo, día, noche u ocasión casual.'
      },
      {
        id: 'Fresco y comodo',
        label: 'Que sea Fresco y Cómodo',
        icon: '🍃',
        description:
          'Sensación revitalizante, limpia y ligera como una brisa marina o cítrica, muy placentera de portar.'
      },
      {
        id: 'Fuerte',
        label: 'Que sea Fuerte',
        icon: '🔥',
        description:
          'Potente proyección, presencia marcada y duración descomunal que se haga notar con gran autoridad.'
      },
      {
        id: 'Suave',
        label: 'Que sea Suave',
        icon: '🕊️',
        description:
          'Aura íntima, sutil y discreta pegada a la piel, refinada y con elegancia sobria sin estridencias.'
      }
    ]
  },
  {
    id: 8,
    title: '¿Existe alguna faceta o aroma que prefieras evitar?',
    titleForOther:
      '¿Existe alguna faceta o nota que esa persona prefiera evitar?',
    subtitle:
      'Filtro para descartar acordes o intensidades que no sean de tu agrado.',
    subtitleForOther:
      'Filtro de exclusión negativa para descartar acordes o intensidades que le resulten incómodas.',
    options: [
      {
        id: 'sweet',
        label: 'Muy dulce o empalagoso',
        description: 'Descartar caramelo excesivo o praliné pesado'
      },
      {
        id: 'strong',
        label: 'Muy fuerte o abrumador',
        description: 'Descartar estelas envolventes o intrusivas'
      },
      {
        id: 'floral',
        label: 'Muy floral',
        description: 'Descartar buqués florales dominantes'
      },
      {
        id: 'citrus',
        label: 'Muy cítrico',
        description: 'Descartar cítricos punzantes o ácidos'
      },
      {
        id: 'woody',
        label: 'Muy amaderado u oscuro',
        description: 'Descartar maderas densas, cuero u oud'
      },
      {
        id: 'open',
        label: 'Estoy abierto/a a todo',
        description: 'No excluir ninguna nota, evaluar todo el catálogo'
      }
    ]
  },
  {
    id: 9,
    title: '¿En qué ocasión o escenario usarás principalmente tu fragancia?',
    titleForOther:
      '¿En qué ocasión o escenario usará principalmente la fragancia esa persona?',
    subtitle:
      'Determinará el escenario de uso idóneo y el consejo personalizado del perfumista para ti.',
    subtitleForOther:
      'Determinará el escenario de uso idóneo y el consejo personalizado del perfumista.',
    options: [
      {
        id: 'daily',
        label: 'Todo uso / Diario',
        icon: '🌅',
        description:
          'Para llevar siempre, cómoda y fresca en cualquier momento'
      },
      {
        id: 'office',
        label: 'Oficina / Trabajo',
        icon: '💼',
        description: 'Discreta, profesional y agradable en espacios cerrados'
      },
      {
        id: 'special',
        label: 'Ocasiones especiales',
        icon: '🌙',
        description:
          'Para citas, fiestas, salidas de noche o momentos especiales'
      },
      {
        id: 'sport',
        label: 'Deportivo / Activo',
        icon: '🏃',
        description:
          'Fresca y energizante, perfecta durante el ejercicio o actividades al aire libre'
      }
    ]
  }
];

export const DEFAULT_QUIZ_APPEARANCE: QuizAppearance = {
  backgroundImage: '',
  overlayOpacity: 78,
  backgroundBlur: 2
};

export const DEFAULT_QUIZ_CONFIG: QuizConfig = {
  version: QUIZ_CONFIG_VERSION,
  questions: DEFAULT_QUESTIONS,
  subfamilies: EXPANDED_SUBFAMILIES_FOR_QUIZ,
  appearance: { ...DEFAULT_QUIZ_APPEARANCE }
};

export function cloneQuizConfig(config: QuizConfig): QuizConfig {
  return JSON.parse(JSON.stringify(config)) as QuizConfig;
}

export function getDefaultQuizConfig(): QuizConfig {
  return cloneQuizConfig(DEFAULT_QUIZ_CONFIG);
}

/** Devuelve la pregunta por su índice (0–9), con la de por defecto como respaldo. */
export function getQuizQuestion(config: QuizConfig, id: number): QuizQuestion {
  const found = config.questions.find((question) => question.id === id);
  const fallback = DEFAULT_QUIZ_CONFIG.questions.find((question) => question.id === id);
  return found || fallback || DEFAULT_QUIZ_CONFIG.questions[0];
}

/** Devuelve la opción de una pregunta por su id interno. */
export function getQuizOption(
  config: QuizConfig,
  questionId: number,
  optionId: string
): QuizOption | undefined {
  return getQuizQuestion(config, questionId).options.find(
    (option) => option.id === optionId
  );
}

/** Texto visible de una opción (o su id si algo falta). */
export function getQuizOptionLabel(
  config: QuizConfig,
  questionId: number,
  optionId: string
): string {
  return getQuizOption(config, questionId, optionId)?.label || optionId;
}

/**
 * Familias olfativas activas: salen de las opciones de la pregunta 5.
 * El id de cada opción es el mismo valor que usan los perfumes en
 * `mainCategory`, de modo que crear o eliminar una familia aquí la crea o
 * elimina también en el catálogo.
 */
export function getQuizFamilies(config: QuizConfig): QuizOption[] {
  const question = config.questions?.find((item) => item.id === 5);
  const options = question?.options?.filter((option) => option && option.id && option.id.trim());
  if (options && options.length > 0) return options;
  const fallback = DEFAULT_QUESTIONS.find((item) => item.id === 5);
  return fallback ? fallback.options : [];
}

/** Ids de las familias olfativas activas. */
export function getQuizFamilyIds(config: QuizConfig): string[] {
  return getQuizFamilies(config).map((family) => family.id);
}

/** Lista de acordes de una familia, con la lista por defecto como respaldo. */
export function getQuizSubfamilies(
  config: QuizConfig,
  family: MainCategory
): QuizSubfamily[] {
  const list = config.subfamilies?.[family];
  if (Array.isArray(list)) return list;
  const defaults = EXPANDED_SUBFAMILIES_FOR_QUIZ as unknown as Record<string, QuizSubfamily[]>;
  return defaults[family] || [];
}

/**
 * Normaliza una configuración venida de Supabase. A diferencia de la versión
 * anterior, conserva las preguntas y opciones que el administrador agregue o
 * elimine: los valores por defecto son solo un respaldo cuando la configuración
 * llega vacía o dañada.
 */
export function normalizeQuizConfig(raw: unknown): QuizConfig {
  const fallback = getDefaultQuizConfig();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;

  const candidate = raw as Partial<QuizConfig>;
  const rawQuestions = Array.isArray(candidate.questions) ? candidate.questions : [];
  if (rawQuestions.length === 0) return fallback;

  const usedQuestionIds = new Set<number>();
  const questions: QuizQuestion[] = [];

  rawQuestions.forEach((incoming, index) => {
    if (!incoming || typeof incoming !== 'object') return;
    const source = incoming as Partial<QuizQuestion>;

    let id =
      typeof source.id === 'number' && Number.isFinite(source.id)
        ? Math.max(0, Math.round(source.id))
        : index;
    while (usedQuestionIds.has(id)) id += 1;
    usedQuestionIds.add(id);

    const fallbackQuestion = DEFAULT_QUIZ_CONFIG.questions.find(
      (question) => question.id === id
    );

    // Si la pregunta llega sin la propiedad `options` usamos las de fábrica.
    // Si llega con un arreglo (incluso vacío) respetamos lo que decidió el
    // administrador, para que las opciones eliminadas no reaparezcan.
    const rawOptions = Array.isArray(source.options) ? source.options : null;
    const optionSource = rawOptions ?? fallbackQuestion?.options ?? [];
    const usedOptionIds = new Set<string>();
    const options: QuizOption[] = [];

    optionSource.forEach((rawOption, optionIndex) => {
      if (!rawOption || typeof rawOption !== 'object') return;
      const option = rawOption as Partial<QuizOption>;

      const baseId =
        typeof option.id === 'string' && option.id.trim()
          ? option.id.trim()
          : `opcion-${id}-${optionIndex + 1}`;
      let optionId = baseId;
      let suffix = 2;
      while (usedOptionIds.has(optionId)) {
        optionId = `${baseId}-${suffix}`;
        suffix += 1;
      }
      usedOptionIds.add(optionId);

      options.push({
        id: optionId,
        label:
          typeof option.label === 'string' && option.label.trim()
            ? option.label
            : `Opción ${optionIndex + 1}`,
        description: typeof option.description === 'string' ? option.description : '',
        icon:
          typeof option.icon === 'string' && option.icon.trim()
            ? option.icon
            : undefined,
        image:
          typeof option.image === 'string' && option.image.trim()
            ? option.image
            : undefined,
        imageShape:
          option.imageShape === 'banner' ||
          option.imageShape === 'soft' ||
          option.imageShape === 'square' ||
          option.imageShape === 'circle'
            ? option.imageShape
            : undefined,
        imagePosition:
          option.imagePosition === 'center' ||
          option.imagePosition === 'top' ||
          option.imagePosition === 'bottom' ||
          option.imagePosition === 'left' ||
          option.imagePosition === 'right'
            ? option.imagePosition
            : undefined,
        imageSide:
          option.imageSide === 'top' ||
          option.imageSide === 'left' ||
          option.imageSide === 'right'
            ? option.imageSide
            : undefined,
        hideImage:
          typeof option.hideImage === 'boolean' ? option.hideImage : undefined,
        codeRef:
          typeof option.codeRef === 'string' && option.codeRef.trim()
            ? option.codeRef
            : undefined
      });
    });

    questions.push({
      id,
      title:
        typeof source.title === 'string' && source.title.trim()
          ? source.title
          : fallbackQuestion?.title || `Pregunta ${index + 1}`,
      titleForOther:
        typeof source.titleForOther === 'string'
          ? source.titleForOther
          : fallbackQuestion?.titleForOther,
      subtitle:
        typeof source.subtitle === 'string'
          ? source.subtitle
          : fallbackQuestion?.subtitle,
      subtitleForOther:
        typeof source.subtitleForOther === 'string'
          ? source.subtitleForOther
          : fallbackQuestion?.subtitleForOther,
      showImages:
        typeof source.showImages === 'boolean'
          ? source.showImages
          : fallbackQuestion?.showImages,
      options
    });
  });

  if (questions.length === 0) return fallback;
  questions.sort((a, b) => a.id - b.id);

  // Las familias activas son las opciones de la pregunta 5. Así, cuando el
  // administrador elimina una familia, su clave tampoco reaparece al recargar.
  const familyQuestion = questions.find((question) => question.id === 5);
  const incomingSubfamilies =
    candidate.subfamilies && typeof candidate.subfamilies === 'object'
      ? candidate.subfamilies
      : {};
  const familyIds =
    familyQuestion && familyQuestion.options.length > 0
      ? familyQuestion.options.map((option) => option.id)
      : Object.keys(incomingSubfamilies).length > 0
        ? Object.keys(incomingSubfamilies)
        : Object.keys(fallback.subfamilies);

  const subfamilies: Record<string, QuizSubfamily[]> = {};
  Array.from(new Set(familyIds)).forEach((family) => {
    const incomingList = incomingSubfamilies[family];
    if (Array.isArray(incomingList)) {
      // Respetamos incluso una lista vacía: es una familia recién creada.
      subfamilies[family] = incomingList
        .filter((item) => item && typeof item === 'object')
        .map((item, index) => ({
          id:
            typeof item.id === 'string' && item.id.trim()
              ? item.id
              : `custom-${family}-${index}`,
          label:
            typeof item.label === 'string' && item.label.trim()
              ? item.label
              : 'Acorde sin nombre',
          icon: typeof item.icon === 'string' ? item.icon : '✨',
          image: typeof item.image === 'string' ? item.image : undefined,
          subgroup: typeof item.subgroup === 'string' ? item.subgroup : 'Acordes',
          division:
            item.division === 'Floral' || item.division === 'Frutal'
              ? item.division
              : undefined,
          notesSample: Array.isArray(item.notesSample)
            ? item.notesSample.filter((note): note is string => typeof note === 'string')
            : [],
          desc: typeof item.desc === 'string' ? item.desc : ''
        }));
    } else {
      const fallbackList = fallback.subfamilies[family];
      subfamilies[family] = Array.isArray(fallbackList) ? fallbackList : [];
    }
  });

  // Unifica grafías equivalentes dentro del test: "Pino." pasa a "Pino",
  // "ambar" pasa a "Ámbar", etc., conservando la forma más usada.
  const quizNoteSources = Object.values(subfamilies).flatMap((list) =>
    list.map((acorde) => acorde.notesSample || [])
  );
  const canonicalMap = buildCanonicalNoteMap(quizNoteSources);
  Object.keys(subfamilies).forEach((family) => {
    subfamilies[family] = subfamilies[family].map((acorde) => ({
      ...acorde,
      notesSample: canonicalizeNoteList(acorde.notesSample || [], canonicalMap)
    }));
  });

  const incomingAppearance =
    candidate.appearance && typeof candidate.appearance === 'object'
      ? candidate.appearance
      : {};

  const appearance: QuizAppearance = {
    backgroundImage:
      typeof incomingAppearance.backgroundImage === 'string'
        ? incomingAppearance.backgroundImage
        : DEFAULT_QUIZ_APPEARANCE.backgroundImage,
    overlayOpacity:
      typeof incomingAppearance.overlayOpacity === 'number' &&
      Number.isFinite(incomingAppearance.overlayOpacity)
        ? Math.min(100, Math.max(0, incomingAppearance.overlayOpacity))
        : DEFAULT_QUIZ_APPEARANCE.overlayOpacity,
    backgroundBlur:
      typeof incomingAppearance.backgroundBlur === 'number' &&
      Number.isFinite(incomingAppearance.backgroundBlur)
        ? Math.min(20, Math.max(0, incomingAppearance.backgroundBlur))
        : DEFAULT_QUIZ_APPEARANCE.backgroundBlur
  };

  return {
    version: QUIZ_CONFIG_VERSION,
    questions,
    subfamilies,
    appearance
  };
}
