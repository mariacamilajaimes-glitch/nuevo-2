import React from 'react';

/**
 * Imagen de frasco/perfume.
 *
 * Antes este componente intentaba "quitar" el fondo oscuro recortando píxeles
 * negros conectados al borde de la foto. Eso dañaba las imágenes que tienen
 * partes oscuras reales (frascos negros, personas, sombras) y las dejaba con
 * huecos blancos en modo día.
 *
 * Ahora se muestra la fotografía tal como la sube el administrador. Si una foto
 * necesita fondo transparente, se sube ya recortada desde el panel. Así ninguna
 * imagen pierde sus colores ni sus zonas oscuras por el tema claro.
 */
interface SmartBottleImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  isLight?: boolean;
}

export const SmartBottleImage: React.FC<SmartBottleImageProps> = ({
  src,
  isLight: _isLight,
  loading = 'lazy',
  decoding = 'async',
  ...imgProps
}) => {
  return (
    <img
      src={src}
      referrerPolicy="no-referrer"
      loading={loading}
      decoding={decoding}
      {...imgProps}
    />
  );
};
