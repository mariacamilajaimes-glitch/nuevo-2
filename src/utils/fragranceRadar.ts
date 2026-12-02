import type { CatalogFragrance, RadarAppearance } from '../data/fraganzaCatalog';

export interface RadarDataPoint {
  category: string;
  intensity: number;
  fullMark: number;
  color: string;
  description: string;
}

/**
 * Calcula el radar olfativo a partir de los acordes y las notas reales del
 * perfume. Si el administrador guardó valores manuales en
 * `fragrance.appearance.radar`, esos valores tienen prioridad.
 */
export function computeFragranceRadarData(
  fragrance: CatalogFragrance,
  mainAccords: { name: string; percentage: number }[]
): RadarDataPoint[] {
  const familyStr = `${fragrance.family || ''} ${fragrance.subfamily || ''} ${fragrance.mainCategory || ''}`.toLowerCase();

  const getAccordScore = (keywords: string[]): number => {
    let highest = 0;
    for (const accord of mainAccords) {
      const accName = accord.name.toLowerCase();
      if (keywords.some((k) => accName.includes(k))) {
        if (accord.percentage > highest) highest = accord.percentage;
      }
    }
    return highest;
  };

  const countNoteMatches = (keywords: string[]): number => {
    let count = 0;
    for (const note of fragrance.allNotes || []) {
      const n = note.toLowerCase();
      if (keywords.some((k) => n.includes(k))) count++;
    }
    return count;
  };

  // 1. FLORAL
  const floralKeywords = [
    'floral', 'rosa', 'jazmín', 'jazmin', 'lavanda', 'azahar', 'neroli',
    'violeta', 'iris', 'lirio', 'peonía', 'peonia', 'nardo', 'tuberosa',
    'gardenia', 'ylang', 'geranio', 'orquídea', 'orquidea', 'flor', 'flores'
  ];
  const floralAccord = getAccordScore(['floral', 'rosas', 'flores blancas', 'fresco floral', 'atalcado', 'floral amarillo']);
  const floralNotesCount = countNoteMatches(floralKeywords);
  const floralFamilyBonus = familyStr.includes('floral') ? 45 : 0;
  let floralScore = floralAccord > 0
    ? floralAccord
    : Math.min(95, 20 + floralFamilyBonus + floralNotesCount * 18);
  if (floralFamilyBonus > 0 && floralScore < 60) floralScore = 65;
  if (floralScore === 0) floralScore = 15;

  // 2. AMADERADO
  const woodKeywords = [
    'madera', 'amaderad', 'cedro', 'sándalo', 'sandalo', 'vetiver', 'oud',
    'pachulí', 'patchouli', 'musgo', 'ciprés', 'cipres', 'gaiac', 'guayaco',
    'ébano', 'ebano', 'abedul', 'pino', 'roble', 'cuero', 'leather'
  ];
  const woodAccord = getAccordScore(['amaderado', 'maderas', 'terroso', 'oud', 'pachulí', 'cuero', 'musgo', 'amaderada']);
  const woodNotesCount = countNoteMatches(woodKeywords);
  const woodFamilyBonus = familyStr.includes('amaderad') || familyStr.includes('madera') ? 45 : 0;
  let woodScore = woodAccord > 0
    ? woodAccord
    : Math.min(95, 20 + woodFamilyBonus + woodNotesCount * 18);
  if (woodFamilyBonus > 0 && woodScore < 60) woodScore = 65;
  if (woodScore === 0) woodScore = 15;

  // 3. CÍTRICO
  const citrusKeywords = [
    'cítric', 'citric', 'bergamota', 'limón', 'limon', 'mandarina', 'pomelo',
    'naranja', 'lima', 'yuzu', 'pomelo rosado', 'naranjo', 'petitgrain',
    'fresco', 'acuátic', 'acuatic', 'marina', 'marino', 'calone', 'ozónico'
  ];
  const citrusAccord = getAccordScore(['cítrico', 'citrico', 'fresco', 'aromático', 'aromatico', 'marino', 'acuático', 'verde']);
  const citrusNotesCount = countNoteMatches(citrusKeywords);
  const citrusFamilyBonus = familyStr.includes('cítric') || familyStr.includes('acuátic') ? 45 : 0;
  let citrusScore = citrusAccord > 0
    ? citrusAccord
    : Math.min(95, 20 + citrusFamilyBonus + citrusNotesCount * 18);
  if (citrusFamilyBonus > 0 && citrusScore < 60) citrusScore = 65;
  if (citrusScore === 0) citrusScore = 15;

  // 4. ESPECIADO
  const spiceKeywords = [
    'especiad', 'spicy', 'pimienta', 'cardamomo', 'canela', 'jengibre', 'clavo',
    'nuez moscada', 'azafrán', 'azafran', 'anís', 'anis', 'comino', 'cilantro',
    'oriental', 'incienso', 'ámbar', 'ambar'
  ];
  const spiceAccord = getAccordScore(['especiado', 'cálido especiado', 'fresco especiado', 'oriental', 'ámbar']);
  const spiceNotesCount = countNoteMatches(spiceKeywords);
  const spiceFamilyBonus = (familyStr.includes('especiad') || familyStr.includes('oriental')) ? 45 : 0;
  let spiceScore = spiceAccord > 0
    ? spiceAccord
    : Math.min(95, 20 + spiceFamilyBonus + spiceNotesCount * 18);
  if (spiceFamilyBonus > 0 && spiceScore < 60) spiceScore = 65;
  if (spiceScore === 0) spiceScore = 15;

  // 5. DULCE
  const sweetKeywords = [
    'vainilla', 'caramelo', 'tonka', 'miel', 'praliné', 'praline', 'chocolate',
    'cacao', 'azúcar', 'azucar', 'algodón', 'dulce', 'gourmand', 'coco',
    'malvavisco', 'benjuí', 'benjui'
  ];
  const sweetAccord = getAccordScore(['dulce', 'avainillado', 'gourmand', 'afrutado', 'caramelo', 'miel']);
  const sweetNotesCount = countNoteMatches(sweetKeywords);
  let sweetnessBase = 25;
  if (fragrance.sweetness === 'Muy Dulce') sweetnessBase = 88;
  else if (fragrance.sweetness === 'Moderado') sweetnessBase = 55;
  else if (fragrance.sweetness === 'Fresco') sweetnessBase = 35;
  else if (fragrance.sweetness === 'Seco') sweetnessBase = 18;

  let sweetScore = sweetAccord > 0
    ? Math.max(sweetAccord, sweetnessBase)
    : Math.min(98, sweetnessBase + sweetNotesCount * 10);
  if (familyStr.includes('dulce') || familyStr.includes('gourmand')) {
    sweetScore = Math.max(sweetScore, 75);
  }

  const clamp = (val: number) => Math.max(15, Math.min(98, Math.round(val)));

  const override: RadarAppearance = fragrance.appearance?.radar || {};
  const pick = (key: keyof RadarAppearance, fallback: number): number => {
    const value = override[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return Math.max(0, Math.min(100, Math.round(value)));
    }
    return clamp(fallback);
  };

  return [
    {
      category: 'Floral',
      intensity: pick('floral', floralScore),
      fullMark: 100,
      color: '#ec4899',
      description: 'Pétalos, flores blancas y bouquet'
    },
    {
      category: 'Amaderado',
      intensity: pick('amaderado', woodScore),
      fullMark: 100,
      color: '#a16207',
      description: 'Sándalo, cedro, vetiver y resinas'
    },
    {
      category: 'Cítrico',
      intensity: pick('citrico', citrusScore),
      fullMark: 100,
      color: '#eab308',
      description: 'Bergamota, limón y brisa fresca'
    },
    {
      category: 'Especiado',
      intensity: pick('especiado', spiceScore),
      fullMark: 100,
      color: '#ea580c',
      description: 'Pimienta, canela y calidez exótica'
    },
    {
      category: 'Dulce',
      intensity: pick('dulce', sweetScore),
      fullMark: 100,
      color: '#d97706',
      description: 'Vainilla, caramelo, haba tonka y miel'
    },
  ];
}
