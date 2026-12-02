/**
 * Recorte conservador de fondos uniformes.
 *
 * Solo elimina el fondo cuando las cuatro esquinas de la foto son del mismo
 * color (fotos de estudio con fondo blanco, gris o negro liso). El relleno se
 * hace desde los bordes hacia adentro, de modo que las zonas oscuras o claras
 * reales del frasco que están en el interior se conservan.
 *
 * No se usa desde el tema día/noche: se aplica una única vez, cuando el
 * administrador sube la foto. Si el fondo no es uniforme, la imagen se
 * devuelve intacta.
 */
export async function removeUniformBackground(
  source: string,
  tolerance = 34
): Promise<string> {
  if (!source || !source.startsWith('data:image/')) return source;

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const maxSide = 900;
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        if (width <= 0 || height <= 0) {
          resolve(source);
          return;
        }
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(source);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        const imageData = ctx.getImageData(0, 0, width, height);
        const data = imageData.data;

        const sample = (x: number, y: number) => {
          const i = (y * width + x) * 4;
          return [data[i], data[i + 1], data[i + 2]] as [number, number, number];
        };

        const corners = [
          sample(0, 0),
          sample(width - 1, 0),
          sample(0, height - 1),
          sample(width - 1, height - 1)
        ];
        const avg = [0, 0, 0];
        corners.forEach((c) => {
          avg[0] += c[0] / 4;
          avg[1] += c[1] / 4;
          avg[2] += c[2] / 4;
        });

        // Si las esquinas no se parecen, el fondo no es uniforme: no tocar.
        const cornersAreUniform = corners.every(
          (c) =>
            Math.abs(c[0] - avg[0]) <= 42 &&
            Math.abs(c[1] - avg[1]) <= 42 &&
            Math.abs(c[2] - avg[2]) <= 42
        );
        if (!cornersAreUniform) {
          resolve(source);
          return;
        }

        const bg = avg;
        const isBackground = (index: number) => {
          const r = data[index];
          const g = data[index + 1];
          const b = data[index + 2];
          return (
            Math.abs(r - bg[0]) <= tolerance &&
            Math.abs(g - bg[1]) <= tolerance &&
            Math.abs(b - bg[2]) <= tolerance
          );
        };

        const visited = new Uint8Array(width * height);
        const queue: number[] = [];
        const push = (x: number, y: number) => {
          if (x < 0 || y < 0 || x >= width || y >= height) return;
          const p = y * width + x;
          if (visited[p]) return;
          visited[p] = 1;
          if (!isBackground(p * 4)) return;
          queue.push(p);
        };

        for (let x = 0; x < width; x++) {
          push(x, 0);
          push(x, height - 1);
        }
        for (let y = 0; y < height; y++) {
          push(0, y);
          push(width - 1, y);
        }

        let removed = 0;
        for (let head = 0; head < queue.length; head++) {
          const p = queue[head];
          const x = p % width;
          const y = Math.floor(p / width);
          data[p * 4 + 3] = 0;
          removed++;
          push(x + 1, y);
          push(x - 1, y);
          push(x, y + 1);
          push(x, y - 1);
        }

        const total = width * height;
        const ratio = removed / total;
        // Si casi no había fondo o se comió casi toda la foto, se conserva la
        // imagen original para no dañar el producto.
        if (ratio < 0.015 || ratio > 0.92) {
          resolve(source);
          return;
        }

        ctx.putImageData(imageData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(source);
      }
    };
    img.onerror = () => resolve(source);
    img.src = source;
  });
}
