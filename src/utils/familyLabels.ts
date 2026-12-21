/**
 * Etiqueta visible de una familia olfativa.
 *
 * Internamente seguimos guardando `Floral` (para no romper datos existentes,
 * filtros ni el algoritmo del test), pero en toda la interfaz la familia se
 * muestra como `Floral / Frutal` porque abarca acordes florales y frutales.
 */
export function getFamilyLabel(family: string): string {
  if (!family) return family;
  const key = family.trim();
  if (key === 'Floral') return 'Floral / Frutal';
  return family;
}
