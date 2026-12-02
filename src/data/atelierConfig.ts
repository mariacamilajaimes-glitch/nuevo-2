import { CATALOG } from './fraganzaCatalog';

/**
 * Configuración del armador "Arma tu perfume" y de las líneas de hogar.
 *
 * Los precios y opciones son base editable: se cambian aquí sin tocar el resto
 * de la app. Los valores están en pesos colombianos (COP).
 */

export interface AtelierOption {
  id: string;
  label: string;
  extra: number;
  swatch?: string;
  image?: string;
}

export interface CapacityOption {
  id: string;
  label: string;
  ml: number;
  price: number;
}

export type AtelierLineId = 'perfume' | 'diffuser' | 'ambient' | 'essence';

export interface AtelierLineConfig {
  id: AtelierLineId;
  title: string;
  subtitle: string;
  capacities: CapacityOption[];
  shapes: AtelierOption[];
  colors: AtelierOption[];
  caps: AtelierOption[];
  intensities: AtelierOption[];
  allowsIntensity: boolean;
  allowsContainer: boolean;
  /** Aroma que se muestra bajo el total. */
  note: string;
}

export const ATELIER_LINES: Record<AtelierLineId, AtelierLineConfig> = {
  perfume: {
    id: 'perfume',
    title: 'Arma tu perfume',
    subtitle: 'Elige envase, intensidad, cantidad y aroma. El total se calcula mientras avanzas.',
    capacities: [
      { id: '30', label: '30 cc', ml: 30, price: 45000 },
      { id: '60', label: '60 cc', ml: 60, price: 65000 },
      { id: '120', label: '120 cc', ml: 120, price: 95000 },
      { id: '250', label: '250 cc', ml: 250, price: 150000 },
      { id: '500', label: '500 cc', ml: 500, price: 240000 },
      { id: '1000', label: '1 L', ml: 1000, price: 380000 }
    ],
    shapes: [
      { id: 'cilindrico', label: 'Cilíndrico', extra: 0 },
      { id: 'cuadrado', label: 'Cuadrado', extra: 3000 },
      { id: 'ovalado', label: 'Ovalado', extra: 4000 },
      { id: 'gota', label: 'Gota / gotero', extra: 5000 }
    ],
    colors: [
      { id: 'cristal', label: 'Cristal', extra: 0, swatch: '#e8e8e8' },
      { id: 'ambar', label: 'Ámbar', extra: 2000, swatch: '#b5792e' },
      { id: 'negro', label: 'Negro', extra: 3000, swatch: '#111111' },
      { id: 'dorado', label: 'Dorado', extra: 5000, swatch: '#c9a84c' },
      { id: 'rosado', label: 'Rosado', extra: 4000, swatch: '#d98c9a' }
    ],
    caps: [
      { id: 'dorada', label: 'Tapa dorada', extra: 0, swatch: '#c9a84c' },
      { id: 'negra', label: 'Tapa negra', extra: 1000, swatch: '#111111' },
      { id: 'plateada', label: 'Tapa plateada', extra: 1500, swatch: '#bfc3c9' },
      { id: 'madera', label: 'Tapa de madera', extra: 2500, swatch: '#7a5230' }
    ],
    intensities: [
      { id: '35', label: '35% de fragancia', extra: 0 },
      { id: '50', label: '50% de fragancia', extra: 8000 }
    ],
    allowsIntensity: true,
    allowsContainer: true,
    note: 'Precios base de ejemplo. Se pueden ajustar desde la configuración del armador.'
  },
  diffuser: {
    id: 'diffuser',
    title: 'Arma tu difusor',
    subtitle: 'Elige el envase, la intensidad y la cantidad de tu difusor.',
    capacities: [
      { id: '100', label: '100 cc', ml: 100, price: 55000 },
      { id: '250', label: '250 cc', ml: 250, price: 95000 },
      { id: '500', label: '500 cc', ml: 500, price: 150000 },
      { id: '1000', label: '1 L', ml: 1000, price: 250000 }
    ],
    shapes: [
      { id: 'cilindrico', label: 'Cilíndrico', extra: 0 },
      { id: 'cuadrado', label: 'Cuadrado', extra: 3000 },
      { id: 'botella', label: 'Botella con varillas', extra: 6000 }
    ],
    colors: [
      { id: 'cristal', label: 'Cristal', extra: 0, swatch: '#e8e8e8' },
      { id: 'ambar', label: 'Ámbar', extra: 2000, swatch: '#b5792e' },
      { id: 'negro', label: 'Negro', extra: 3000, swatch: '#111111' },
      { id: 'dorado', label: 'Dorado', extra: 5000, swatch: '#c9a84c' }
    ],
    caps: [
      { id: 'madera', label: 'Tapa de madera', extra: 0, swatch: '#7a5230' },
      { id: 'dorada', label: 'Tapa dorada', extra: 1500, swatch: '#c9a84c' },
      { id: 'negra', label: 'Tapa negra', extra: 1000, swatch: '#111111' }
    ],
    intensities: [
      { id: 'suave', label: 'Suave', extra: 0 },
      { id: 'moderada', label: 'Moderada', extra: 3000 },
      { id: 'intensa', label: 'Intensa', extra: 6000 }
    ],
    allowsIntensity: true,
    allowsContainer: true,
    note: 'Precios base de ejemplo para difusores.'
  },
  ambient: {
    id: 'ambient',
    title: 'Ambientadores',
    subtitle: 'Elige familia olfativa y cantidad. Disponible en 30 cc a 1 L.',
    capacities: [
      { id: '30', label: '30 cc', ml: 30, price: 25000 },
      { id: '60', label: '60 cc', ml: 60, price: 35000 },
      { id: '120', label: '120 cc', ml: 120, price: 50000 },
      { id: '250', label: '250 cc', ml: 250, price: 80000 },
      { id: '500', label: '500 cc', ml: 500, price: 120000 },
      { id: '1000', label: '1 L', ml: 1000, price: 200000 }
    ],
    shapes: [],
    colors: [],
    caps: [],
    intensities: [],
    allowsIntensity: false,
    allowsContainer: false,
    note: 'Precios base de ejemplo para ambientadores.'
  },
  essence: {
    id: 'essence',
    title: 'Esencias para humidificador',
    subtitle: 'Gotero de 20 cc o 40 cc para tu humidificador.',
    capacities: [
      { id: '20', label: 'Gotero 20 cc', ml: 20, price: 30000 },
      { id: '40', label: 'Gotero 40 cc', ml: 40, price: 45000 }
    ],
    shapes: [],
    colors: [],
    caps: [],
    intensities: [],
    allowsIntensity: false,
    allowsContainer: false,
    note: 'Precios base de ejemplo para esencias.'
  }
};

export interface AromaOption {
  id: string;
  label: string;
  family: string;
  notes: string[];
}

/**
 * Aromas del armador de perfumes. Salen directamente del catálogo real: cada
 * perfume es un aroma disponible. Así, cualquier perfume que el administrador
 * agregue al catálogo aparece también en el armador.
 */
export const PERFUME_AROMA_OPTIONS: AromaOption[] = CATALOG.map((fragrance) => ({
  id: `perfume-${fragrance.id}`,
  label: fragrance.name,
  family: fragrance.family || fragrance.mainCategory,
  notes: (fragrance.allNotes || []).slice(0, 6)
}));

/** Compatibilidad con versiones anteriores del armador. */
export const AROMA_OPTIONS: AromaOption[] = PERFUME_AROMA_OPTIONS;

export const ATELIER_CURRENCY = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0
});

export function formatPrice(value: number): string {
  return ATELIER_CURRENCY.format(Math.max(0, Math.round(value)));
}

export function getAtelierLine(line: AtelierLineId): AtelierLineConfig {
  return ATELIER_LINES[line];
}
