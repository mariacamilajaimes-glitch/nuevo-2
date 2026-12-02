import {
  fetchHomeCareProductsFromSupabase,
  saveHomeCareProductInSupabase,
  deleteHomeCareProductInSupabase,
  RemoteHomeCareProduct
} from './supabase';

/**
 * Catálogo de las nuevas líneas de negocio.
 *
 * Todo se guarda en Supabase (tabla `home_care_products`) para que los cambios
 * del panel los vean todos los visitantes. Mientras la nube responde se usa una
 * copia en localStorage como caché para que la sección no parpadee.
 */

export type HomeCareLine = 'diffuser' | 'essence' | 'ambient' | 'textile' | 'pet' | 'barber';

export interface HomeCareProduct {
  id: string;
  line: HomeCareLine;
  name: string;
  family: string;
  notes: string[];
  description: string;
  image: string;
  price: number | null;
  capacity: string;
}

const CACHE_KEY = 'fraganza_home_care_products_v1';

export const HOME_CARE_LINES: Array<{
  id: HomeCareLine;
  title: string;
  subtitle: string;
  emptyHint: string;
}> = [
  {
    id: 'diffuser',
    title: 'Difusores',
    subtitle: 'Aromas permanentes para ambientes con varillas de absorción.',
    emptyHint: 'Aún no hay difusores publicados. Agrégalos desde el panel de administrador.'
  },
  {
    id: 'essence',
    title: 'Esencias para humidificadores',
    subtitle: 'Goteros concentrados de 20 cc y 40 cc para tu humidificador.',
    emptyHint: 'Aún no hay esencias publicadas. Agrégalas desde el panel de administrador.'
  },
  {
    id: 'ambient',
    title: 'Ambientadores',
    subtitle: 'Fragancias para el hogar en presentaciones de 30 cc a 1 L.',
    emptyHint: 'Aún no hay ambientadores publicados. Agrégalos desde el panel de administrador.'
  },
  {
    id: 'textile',
    title: 'Perfumes para textiles',
    subtitle: 'Aromas para ropa, sábanas, cortinas y tapicería.',
    emptyHint: 'Aún no hay perfumes para textiles publicados.'
  },
  {
    id: 'pet',
    title: 'Perfumes para mascotas',
    subtitle: 'Fragancias suaves y seguras para el cuidado de tus mascotas.',
    emptyHint: 'Aún no hay perfumes para mascotas publicados.'
  },
  {
    id: 'barber',
    title: 'Barbería',
    subtitle: 'Aromas clásicos y frescos para el ritual de barbería.',
    emptyHint: 'Aún no hay perfumes de barbería publicados.'
  }
];

function fromRemote(row: RemoteHomeCareProduct): HomeCareProduct {
  return {
    id: row.id,
    line: (row.line as HomeCareLine) || 'diffuser',
    name: row.name,
    family: row.family || '',
    notes: Array.isArray(row.notes) ? row.notes : [],
    description: row.description || '',
    image: row.image_url || '',
    price: typeof row.price === 'number' ? row.price : null,
    capacity: row.capacity || ''
  };
}

function toRemote(product: HomeCareProduct): RemoteHomeCareProduct {
  return {
    id: product.id,
    line: product.line,
    name: product.name,
    family: product.family,
    notes: product.notes,
    description: product.description,
    image_url: product.image,
    price: product.price,
    capacity: product.capacity
  };
}

export function readCachedHomeCareProducts(): HomeCareProduct[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCache(products: HomeCareProduct[]): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(products));
  } catch {}
}

export async function loadHomeCareProducts(): Promise<HomeCareProduct[]> {
  const remote = await fetchHomeCareProductsFromSupabase();
  if (remote === null) {
    // Supabase no respondió: se conserva la caché local para no perder lo que
    // el administrador ya había creado.
    return readCachedHomeCareProducts();
  }

  // Respuesta válida (incluso vacía): la nube manda y se refresca la caché.
  const products = remote.map(fromRemote);
  writeCache(products);
  return products;
}

export async function saveHomeCareProduct(product: HomeCareProduct): Promise<boolean> {
  const ok = await saveHomeCareProductInSupabase(toRemote(product));
  if (!ok) return false;

  const current = readCachedHomeCareProducts();
  const next = product.id
    ? current.map((item) => (item.id === product.id ? product : item))
    : [...current, product];
  writeCache(next);
  return true;
}

export async function deleteHomeCareProduct(id: string): Promise<boolean> {
  const ok = await deleteHomeCareProductInSupabase(id);
  if (!ok) return false;
  writeCache(readCachedHomeCareProducts().filter((item) => item.id !== id));
  return true;
}

export function createEmptyProduct(line: HomeCareLine): HomeCareProduct {
  return {
    id: '',
    line,
    name: '',
    family: '',
    notes: [],
    description: '',
    image: '',
    price: null,
    capacity: ''
  };
}
