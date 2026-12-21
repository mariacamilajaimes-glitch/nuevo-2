import { CatalogFragrance, MainCategory } from '../data/fraganzaCatalog';
import { QuizConfig, QuizSubfamily } from '../data/quizConfig';
import { FRAGRANTICA_NOTES } from '../data/fragranticaNotesDictionary';
import {
  buildCanonicalNoteMap,
  canonicalNoteName,
  normalizeNoteKey
} from './noteNormalization';

/**
 * Asigna automáticamente al Test Inteligente cualquier nota nueva del catálogo.
 *
 * Reglas:
 * - Cada nota pertenece a un solo acorde (comparación sin acentos ni mayúsculas).
 * - Las notas que ya estaban asignadas por el administrador se respetan.
 * - Las notas nuevas se colocan en el acorde más parecido por nombre, familia
 *   olfativa o palabras clave; así ninguna nota queda fuera del test.
 */

export interface QuizNoteAssignment {
  note: string;
  acordeId: string;
  acordeLabel: string;
  family: MainCategory;
}

export interface QuizNotesSyncResult {
  config: QuizConfig;
  added: QuizNoteAssignment[];
  removedDuplicates: string[];
}

interface NoteInfo {
  note: string;
  families: Map<MainCategory, number>;
}

interface AcordeEntry {
  family: MainCategory;
  acorde: QuizSubfamily;
}

interface AcordeRule {
  /** Fragmentos del id o etiqueta del acorde destino. */
  target: string[];
  /** Palabras que identifican la nota. */
  keywords: string[];
}

const FAMILY_ORDER: MainCategory[] = [
  'Floral',
  'Dulce / Acaramelado',
  'Cítrico / Acuático',
  'Amaderado / Oriental'
];

export { normalizeNoteKey };

const normalize = normalizeNoteKey;

function isMainCategory(value: unknown): value is MainCategory {
  return typeof value === 'string' && (FAMILY_ORDER as string[]).includes(value);
}

/** Notas exactas que ya conocemos y su acorde ideal. */
const EXACT_TARGETS: Record<string, string[]> = {
  bayas: ['frutas rojas', 'bayas'],
  grosellero: ['frutas rojas', 'bayas'],
  frutas: ['tropicales', 'exoticas'],
  pitahaya: ['tropicales', 'exoticas'],
  iris: ['lirio', 'loto'],
  pino: ['pino', 'cipres'],
  'especias canela pimienta': ['canela', 'especias'],
  conac: ['datiles', 'licores']
};

/**
 * Palabras clave generales. Se evalúan en orden: las reglas más específicas
 * van primero para que, por ejemplo, "Frutas rojas" no termine en tropicales.
 */
const ACORDE_RULES: AcordeRule[] = [
  {
    target: ['frutas rojas', 'bayas'],
    keywords: [
      'baya', 'bayas', 'grosell', 'grosella', 'arandano', 'arandanos', 'frambuesa',
      'mora', 'zarzamora', 'fresa', 'cereza', 'granada', 'frutos rojos', 'frutas rojas',
      'bosque'
    ]
  },
  {
    target: ['tropicales', 'exoticas'],
    keywords: [
      'tropical', 'exotic', 'pina', 'mango', 'maracuya', 'kiwi', 'higo', 'yuzu',
      'pitahaya', 'papaya', 'guayaba', 'lichi', 'litchi', 'carambola', 'rambutan',
      'durian', 'fruta', 'frutas'
    ]
  },
  {
    target: ['hueso', 'pepita'],
    keywords: [
      'melocoton', 'durazno', 'nectarina', 'albaricoque', 'damasco', 'pera',
      'manzana', 'ciruela', 'hueso', 'pepita'
    ]
  },
  {
    target: ['melon', 'sandia'],
    keywords: ['melon', 'sandia']
  },
  {
    target: ['rosas'],
    keywords: ['rosa', 'rosas', 'geranio', 'margarita', 'peonia', 'magnolia']
  },
  {
    target: ['jazmin'],
    keywords: ['jazmin', 'manzanilla']
  },
  {
    target: ['lavanda'],
    keywords: ['lavanda', 'romero', 'absenta', 'salvia', 'tomillo']
  },
  {
    target: ['lirio', 'loto'],
    keywords: ['lirio', 'loto', 'bambu', 'iris']
  },
  {
    target: ['orquidea', 'tiare'],
    keywords: ['orquidea', 'gardenia', 'tiare']
  },
  {
    target: ['tuberosa', 'azahar'],
    keywords: ['tuberosa', 'azahar', 'naranjo', 'clavel', 'violeta', 'narciso']
  },
  {
    target: ['flores dulces'],
    keywords: ['flor', 'flores', 'nardo', 'ylang', 'freesia', 'neroli', 'notas florales']
  },
  {
    target: ['vainilla'],
    keywords: ['vainilla', 'leche', 'crema', 'helado']
  },
  {
    target: ['caramelo', 'pralines'],
    keywords: ['caramelo', 'praline', 'pralines', 'tiramisu', 'toffee', 'dulce de leche']
  },
  {
    target: ['coco'],
    keywords: ['coco']
  },
  {
    target: ['cafe', 'cacao'],
    keywords: ['cafe', 'cacao', 'chocolate', 'moka', 'mocha']
  },
  {
    target: ['miel', 'tonka'],
    keywords: ['miel', 'tonka', 'haba tonka']
  },
  {
    target: ['datiles', 'licores'],
    keywords: [
      'datil', 'datiles', 'licor', 'licores', 'ron', 'vodka', 'ginebra', 'granadina',
      'champan', 'anis', 'conac', 'cognac', 'brandy', 'whisky', 'whiskey'
    ]
  },
  {
    target: ['marshmallow', 'algodon'],
    keywords: ['marshmallow', 'malvavisco', 'algodon', 'chicle', 'nube']
  },
  {
    target: ['pistacho', 'avellana'],
    keywords: [
      'pistacho', 'avellana', 'almendra', 'frutos secos', 'nuez', 'nueces',
      'castana', 'cacahuete', 'mani'
    ]
  },
  {
    target: ['cardamomo', 'jengibre'],
    keywords: ['cardamomo', 'jengibre', 'nuez moscada']
  },
  {
    target: ['canela', 'especias'],
    keywords: ['canela', 'pimienta', 'clavo', 'especia', 'especias', 'azafran']
  },
  {
    target: ['cuero', 'gamuza'],
    keywords: ['cuero', 'gamuza', 'piel']
  },
  {
    target: ['oud'],
    keywords: ['oud', 'agarwood', 'agar']
  },
  {
    target: ['incienso', 'resinas'],
    keywords: ['incienso', 'resina', 'resinas', 'galbano', 'mirra', 'olibano', 'benjui', 'balsamo']
  },
  {
    target: ['tabaco', 'papiro'],
    keywords: ['tabaco', 'papiro', 'laurel', 'hoja de laurel']
  },
  {
    target: ['pachuli', 'vetiver'],
    keywords: ['pachuli', 'vetiver', 'musgo', 'terroso', 'notas terrosas']
  },
  {
    target: ['pino', 'cipres'],
    keywords: ['pino', 'cipres', 'enebro']
  },
  {
    target: ['sandalo', 'cedro'],
    keywords: ['sandalo', 'cedro', 'roble', 'guayaco', 'madera', 'maderas', 'amaderad']
  },
  {
    target: ['ambar', 'ambroxan'],
    keywords: ['ambar', 'ambroxan', 'almizcle', 'musk', 'oriental', 'notas orientales']
  },
  {
    target: ['limon', 'bergamota'],
    keywords: ['limon', 'bergamota']
  },
  {
    target: ['naranja', 'mandarina'],
    keywords: ['naranja', 'mandarina']
  },
  {
    target: ['algas', 'profundidad'],
    keywords: ['alga', 'algas', 'sales', 'sal', 'mineral', 'posidonia', 'calypso']
  },
  {
    target: ['brisa marina', 'oceano'],
    keywords: ['mar', 'marina', 'marino', 'notas marinas', 'oceano', 'ozonico', 'ozono', 'brisa']
  },
  {
    target: ['pomelo', 'toronja'],
    keywords: ['pomelo', 'toronja', 'lima']
  },
  {
    target: ['menta', 'hielo'],
    keywords: ['menta', 'eucalipto', 'hielo', 'mentol']
  },
  {
    target: ['te verde', 'hierbas'],
    keywords: ['te verde', 'notas verdes', 'hierba', 'hierbas', 'verde', 'green']
  },
  {
    target: ['melon acuatico', 'pepino'],
    keywords: ['pepino', 'cactus', 'lino']
  }
];

const NOTE_FAMILY_BY_NAME = new Map<string, MainCategory>();
Object.values(FRAGRANTICA_NOTES).forEach((note) => {
  if (isMainCategory(note.family)) {
    NOTE_FAMILY_BY_NAME.set(normalize(note.name), note.family);
  }
});

function noteWords(value: string): string[] {
  return normalize(value)
    .split(' ')
    .filter((word) => word.length >= 4);
}

function overlapScore(note: string, acorde: QuizSubfamily): number {
  const noteTokens = noteWords(note);
  if (noteTokens.length === 0) return 0;
  const haystack = normalize(
    [acorde.id, acorde.label, acorde.subgroup, acorde.desc, ...acorde.notesSample].join(' ')
  );
  let score = 0;
  for (const token of noteTokens) {
    if (haystack.includes(token)) score += token.length >= 6 ? 3 : 2;
  }
  return score;
}

function collectCatalogNotes(catalog: CatalogFragrance[]): Map<string, NoteInfo> {
  const result = new Map<string, NoteInfo>();

  for (const fragrance of catalog) {
    const seen = new Set<string>();
    const lists = [
      fragrance.allNotes,
      fragrance.pyramid?.top,
      fragrance.pyramid?.heart,
      fragrance.pyramid?.base
    ];

    for (const list of lists) {
      if (!Array.isArray(list)) continue;
      for (const raw of list) {
        if (typeof raw !== 'string') continue;
        const note = raw.trim();
        if (!note) continue;
        const key = normalize(note);
        if (!key || seen.has(key)) continue;
        seen.add(key);

        let info = result.get(key);
        if (!info) {
          info = { note, families: new Map() };
          result.set(key, info);
        }
        if (isMainCategory(fragrance.mainCategory)) {
          info.families.set(
            fragrance.mainCategory,
            (info.families.get(fragrance.mainCategory) || 0) + 1
          );
        }
      }
    }
  }

  return result;
}

function hintFamily(info: NoteInfo | undefined): MainCategory | undefined {
  if (!info || info.families.size === 0) return undefined;
  return [...info.families.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

function isFruitNote(note: string): boolean {
  const key = normalize(note);
  return [
    'fruta', 'frutas', 'baya', 'bayas', 'tropical', 'exotic', 'pina', 'mango',
    'maracuya', 'kiwi', 'higo', 'yuzu', 'pitahaya', 'papaya', 'guayaba', 'lichi',
    'melocoton', 'durazno', 'nectarina', 'albaricoque', 'damasco', 'pera', 'manzana',
    'ciruela', 'melon', 'sandia', 'fresa', 'cereza', 'zarzamora', 'arandano',
    'grosella', 'granada'
  ].some((word) => key.includes(word));
}

function pickByPatterns(
  entries: AcordeEntry[],
  patterns: string[],
  preferredFamily?: MainCategory
): AcordeEntry | undefined {
  const normalizedPatterns = patterns.map(normalize).filter(Boolean);
  if (normalizedPatterns.length === 0) return undefined;

  const matches = entries.filter(({ acorde }) => {
    const haystack = normalize(`${acorde.id} ${acorde.label}`);
    return normalizedPatterns.some((pattern) => haystack.includes(pattern));
  });

  if (matches.length === 0) return undefined;
  if (preferredFamily) {
    const preferred = matches.find((entry) => entry.family === preferredFamily);
    if (preferred) return preferred;
  }
  return matches[0];
}

function findRuleTarget(note: string): string[] | undefined {
  const key = normalize(note);
  const exact = EXACT_TARGETS[key];
  if (exact) return exact;

  const noteTokens = key.split(' ').filter(Boolean);
  const matchesKeyword = (keyword: string): boolean => {
    const normalizedKeyword = normalize(keyword);
    if (!normalizedKeyword) return false;
    if (normalizedKeyword.includes(' ')) return key.includes(normalizedKeyword);
    return noteTokens.some(
      (token) => token === normalizedKeyword || token.startsWith(normalizedKeyword)
    );
  };

  for (const rule of ACORDE_RULES) {
    if (rule.keywords.some(matchesKeyword)) {
      return rule.target;
    }
  }
  return undefined;
}

function chooseAcorde(
  entries: AcordeEntry[],
  note: string,
  info: NoteInfo | undefined
): AcordeEntry | undefined {
  if (entries.length === 0) return undefined;

  const familyHint = hintFamily(info);
  const dictionaryFamily = NOTE_FAMILY_BY_NAME.get(normalize(note));
  const preferredFamily = dictionaryFamily || familyHint;

  // 1. Coincidencia exacta o por palabras clave (lo más fiable).
  const ruleTarget = findRuleTarget(note);
  if (ruleTarget) {
    const byRule = pickByPatterns(entries, ruleTarget, preferredFamily);
    if (byRule) return byRule;
  }

  // 2. Familia olfativa conocida (diccionario de notas o familia del perfume).
  if (preferredFamily) {
    const familyEntries = entries.filter((entry) => entry.family === preferredFamily);
    if (familyEntries.length > 0) {
      if (preferredFamily === 'Floral') {
        const fruitEntry = familyEntries.find(
          ({ acorde }) =>
            acorde.division === 'Frutal' ||
            /frut|tropical|hueso|melon|baya/i.test(`${acorde.id} ${acorde.label}`)
        );
        if (isFruitNote(note) && fruitEntry) return fruitEntry;

        const flowerEntry = familyEntries.find(
          ({ acorde }) =>
            acorde.division !== 'Frutal' &&
            !/frut|tropical|hueso|melon|baya/i.test(`${acorde.id} ${acorde.label}`)
        );
        if (!isFruitNote(note) && flowerEntry) return flowerEntry;
      }

      const scored = familyEntries
        .map((entry) => ({ entry, score: overlapScore(note, entry.acorde) }))
        .sort((a, b) => b.score - a.score);
      if (scored[0] && scored[0].score > 0) return scored[0].entry;
      return familyEntries[0];
    }
  }

  // 3. Último recurso: acorde con más palabras en común; si no hay, el primero.
  const scored = entries
    .map((entry) => ({ entry, score: overlapScore(note, entry.acorde) }))
    .sort((a, b) => b.score - a.score);
  return scored[0]?.entry || entries[0];
}

export function syncQuizNotesWithCatalog(
  config: QuizConfig,
  catalog: CatalogFragrance[]
): QuizNotesSyncResult {
  const added: QuizNoteAssignment[] = [];
  const removedDuplicates: string[] = [];
  const seen = new Set<string>();

  // Todas las notas del catálogo y del test se comparan con una sola grafía
  // canónica: "ambar" y "Ámbar" son la misma nota y se conserva la más usada.
  const catalogSources = catalog.map((fragrance) => [
    ...(fragrance.pyramid?.top || []),
    ...(fragrance.pyramid?.heart || []),
    ...(fragrance.pyramid?.base || []),
    ...(fragrance.allNotes || []),
    ...(fragrance.aromasClave || [])
  ]);
  const quizNotes = Object.values(config.subfamilies || {})
    .flat()
    .flatMap((acorde) => acorde?.notesSample || []);
  const canonicalMap = buildCanonicalNoteMap(catalogSources, quizNotes);

  const entries: AcordeEntry[] = [];
  const subfamilies = {} as Record<MainCategory, QuizSubfamily[]>;

  for (const family of Object.keys(config.subfamilies) as MainCategory[]) {
    const list = config.subfamilies[family] || [];
    subfamilies[family] = list.map((acorde) => {
      const notes: string[] = [];
      for (const raw of acorde.notesSample || []) {
        const note = canonicalNoteName(String(raw || ''), canonicalMap);
        if (!note) continue;
        const key = normalize(note);
        if (!key) continue;
        if (seen.has(key)) {
          removedDuplicates.push(note);
          continue;
        }
        seen.add(key);
        notes.push(note);
      }
      const next = { ...acorde, notesSample: notes };
      entries.push({ family, acorde: next });
      return next;
    });
  }

  const catalogNotes = collectCatalogNotes(catalog);
  for (const [key, info] of catalogNotes) {
    if (seen.has(key)) continue;

    const note = canonicalNoteName(info.note, canonicalMap) || info.note;
    const target = chooseAcorde(entries, note, info);
    if (!target) continue;

    target.acorde.notesSample = [...target.acorde.notesSample, note];
    seen.add(key);
    added.push({
      note,
      acordeId: target.acorde.id,
      acordeLabel: target.acorde.label,
      family: target.family
    });
  }

  return {
    config: {
      ...config,
      subfamilies
    },
    added,
    removedDuplicates
  };
}
