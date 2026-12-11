import { useEffect } from 'react';

/**
 * Bloquea el desplazamiento del documento mientras una ficha o modal está
 * abierto. Evita que la página de fondo se mueva detrás de la ficha
 * (especialmente en móvil) y se restaura al cerrar.
 */
export function useBodyScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [active]);
}
