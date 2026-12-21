/**
 * Normalización y fusión automática de notas olfativas.
 *
 * Dos notas que solo difieren en mayúsculas, tildes, signos o espacios se
 * consideran la misma nota. Cuando aparecen varias grafías para una misma
 * nota, se conserva la más usada del catálogo y las demás se unifican con ella.
 */

/** Clave estable para comparar notas independientemente de cómo se escriban. */
export function normalizeNoteKey(value: string): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Limpia espacios sobrantes sin cambiar la grafía elegida. */
export function cleanNoteSpelling(value: string): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Puntuación de desempate cuando dos grafías se usan exactamente lo mismo:
 * prefiere la escritura natural en español (con tilde, mayúscula inicial y sin
 * signos sueltos al final).
 */
function preferredSpellingScore(name: string): number {
  const value = cleanNoteSpelling(name);
  if (!value) return -1000;

  let score = 0;
  const letters = value.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '');
  const first = letters.charAt(0);

  if (first && first === first.toUpperCase() && first !== first.toLowerCase()) {
    score += 6;
  } else if (letters) {
    score -= 2;
  }

  if (value !== value.toLowerCase()) score += 2;
  if (value.normalize('NFD').length > value.length) score += 2; // conserva tildes
  if (/[.,;:]+$/.test(value)) score -= 6; // "Pino." pierde frente a "Pino"

  // Evita mayúsculas internas innecesarias como "Frutos Secos" frente a
  // "Frutos secos" cuando ambas se usan igual.
  const internalCaps = value
    .split(' ')
    .slice(1)
    .filter((word) => /^[A-ZÁÉÍÓÚÜÑ]/.test(word)).length;
  score -= internalCaps * 1.5;

  return score;
}

interface VariantTally {
  counts: Map<string, number>;
}

/**
 * Construye un mapa `clave normalizada -> grafía canónica`.
 *
 * `sources` representa cada uso real (por ejemplo, las notas de cada perfume).
 * Dentro de una misma fuente, una grafía solo cuenta una vez. Las grafías
 * adicionales de `extraVariants` cuentan como un uso más (fichas de notas
 * personalizadas, notas del test, etc.).
 */
export function buildCanonicalNoteMap(
  sources: Iterable<Iterable<string>>,
  extraVariants: Iterable<string> = []
): Map<string, string> {
  const groups = new Map<string, VariantTally>();

  const addVariant = (raw: string, key: string, spelling: string) => {
    let group = groups.get(key);
    if (!group) {
      group = { counts: new Map<string, number>() };
      groups.set(key, group);
    }
    group.counts.set(spelling, (group.counts.get(spelling) || 0) + 1);
  };

  for (const source of sources) {
    if (!source) continue;
    const seenInSource = new Set<string>();
    for (const raw of source) {
      if (typeof raw !== 'string') continue;
      const spelling = cleanNoteSpelling(raw);
      const key = normalizeNoteKey(spelling);
      if (!key) continue;
      const marker = `${key}\u0000${spelling}`;
      if (seenInSource.has(marker)) continue;
      seenInSource.add(marker);
      addVariant(raw, key, spelling);
    }
  }

  for (const raw of extraVariants) {
    if (typeof raw !== 'string') continue;
    const spelling = cleanNoteSpelling(raw);
    const key = normalizeNoteKey(spelling);
    if (!key) continue;
    addVariant(raw, key, spelling);
  }

  const canonical = new Map<string, string>();
  for (const [key, group] of groups) {
    const entries = [...group.counts.entries()];
    entries.sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      const qualityDiff = preferredSpellingScore(b[0]) - preferredSpellingScore(a[0]);
      if (qualityDiff !== 0) return qualityDiff;
      return a[0].localeCompare(b[0], 'es');
    });
    canonical.set(key, entries[0]?.[0] || key);
  }

  return canonical;
}

/** Devuelve la grafía canónica de una nota según el mapa. */
export function canonicalNoteName(note: string, canonicalMap: Map<string, string>): string {
  const clean = cleanNoteSpelling(note);
  const key = normalizeNoteKey(clean);
  if (!key) return clean;
  return canonicalMap.get(key) || clean;
}

/**
 * Unifica las notas de una lista con la grafía canónica y elimina repetidas
 * (incluidas las que solo cambian por mayúsculas, tildes o puntuación).
 */
export function canonicalizeNoteList(
  notes: Iterable<string>,
  canonicalMap: Map<string, string>
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  for (const raw of notes) {
    if (typeof raw !== 'string') continue;
    const canonical = canonicalNoteName(raw, canonicalMap);
    const key = normalizeNoteKey(canonical);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(canonical);
  }

  return result;
}

/** Fusiona una lista de variantes ya conocidas en una sola nota canónica. */
export function mergeNoteVariants(variants: Iterable<string>): string {
  const list = [...variants].filter((value): value is string => typeof value === 'string' && value.trim().length > 0);
  if (list.length === 0) return '';
  const map = buildCanonicalNoteMap([list]);
  return canonicalNoteName(list[0], map);
}
