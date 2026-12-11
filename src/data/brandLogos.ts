/**
 * Logos de casas/marcas incluidos con la aplicación.
 *
 * Sirven como imagen predeterminada cuando el administrador todavía no ha
 * subido un logo propio. El logo que se suba desde "Casas & Marcas" se guarda
 * en Supabase (`brandLogos`) y reemplaza al predeterminado en todos los
 * dispositivos. Si se elimina, se vuelve a mostrar este logo base.
 */
export const DEFAULT_BRAND_LOGOS: Record<string, string> = {
  'Paco Rabanne': './assets/brand-logos/paco-rabanne.svg'
};

/** Devuelve el logo predeterminado de una casa, si existe. */
export function getDefaultBrandLogo(brand: string): string | undefined {
  if (!brand) return undefined;
  const direct = DEFAULT_BRAND_LOGOS[brand];
  if (direct) return direct;
  const target = brand.trim().toLowerCase();
  const match = Object.keys(DEFAULT_BRAND_LOGOS).find(
    (key) => key.trim().toLowerCase() === target
  );
  return match ? DEFAULT_BRAND_LOGOS[match] : undefined;
}
