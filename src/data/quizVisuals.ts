import { getRealNotePhoto } from './fragranceVisuals';
import { CATALOG_BOTTLE_PHOTOS } from './fragranceBottleImages';

/**
 * Imágenes representativas del Test Inteligente.
 *
 * Usamos la biblioteca fotográfica real de Fraganza (notas olfativas y frascos)
 * para que cada opción tenga una imagen en lugar de un emoji. El panel de
 * administrador puede reemplazar cualquiera de estas imágenes por una URL o
 * una foto propia; si no hay imagen, se muestra un degradado elegante.
 */

const notePhoto = (name: string): string => getRealNotePhoto(name)?.photoUrl || '';

const bottlePhoto = (code: string): string =>
  CATALOG_BOTTLE_PHOTOS[code] ||
  'https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=600&q=80';

export const QUIZ_OPTION_IMAGES: Record<string, Record<string, string>> = {
  '0': {
    me: bottlePhoto('D-001'),
    other: bottlePhoto('C-001')
  },
  '1': {
    Dama: notePhoto('Rosa'),
    Caballero: notePhoto('Oud'),
    Unisex: notePhoto('Bergamota')
  },
  '2': {
    '15-20': notePhoto('Frutos Rojos / Frutas'),
    '21-30': notePhoto('Vainilla'),
    '31-45': notePhoto('Ámbar'),
    '46+': notePhoto('Oud')
  },
  '3': {
    'Piel Seca': notePhoto('Musgo'),
    'Piel Mixta': notePhoto('Especias (Canela/Pimienta)'),
    Normal: notePhoto('Rosa'),
    'Piel Grasa': notePhoto('Menta Fresca')
  },
  '4': {
    'Suave / Fresca': notePhoto('Menta Fresca'),
    Equilibrada: notePhoto('Ámbar'),
    Intensa: notePhoto('Pimienta')
  },
  '5': {
    Floral: notePhoto('Rosa'),
    'Dulce / Acaramelado': notePhoto('Vainilla'),
    'Cítrico / Acuático': notePhoto('Limón / Cítricos'),
    'Amaderado / Oriental': notePhoto('Sándalo')
  },
  '7': {
    Inolvidable: notePhoto('Oud'),
    Agradable: notePhoto('Vainilla'),
    Versatil: notePhoto('Bergamota'),
    'Fresco y comodo': notePhoto('Notas Marinas / Acuáticas'),
    Fuerte: notePhoto('Pimienta'),
    Suave: notePhoto('Almizcle')
  },
  '8': {
    sweet: notePhoto('Caramelo / Dulces'),
    strong: notePhoto('Pimienta'),
    floral: notePhoto('Rosa'),
    citrus: notePhoto('Limón / Cítricos'),
    woody: notePhoto('Sándalo'),
    open: notePhoto('Flores')
  },
  '9': {
    daily: notePhoto('Flor de Azahar'),
    office: notePhoto('Té Verde'),
    special: notePhoto('Oud'),
    sport: notePhoto('Menta Fresca')
  }
};

/** Imagen de respaldo para acordes sin foto propia. */
export function getQuizSubfamilyImage(notesSample: string[]): string | undefined {
  for (const note of notesSample) {
    const photo = getRealNotePhoto(note)?.photoUrl;
    if (photo) return photo;
  }
  return undefined;
}
