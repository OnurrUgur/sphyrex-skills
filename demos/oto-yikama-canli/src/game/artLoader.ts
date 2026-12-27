/**
 * Değiştirilebilir görselleri yükler. Bulunamayan dosya sessizce atlanır;
 * oyun o parça için kodla çizilmiş yer tutucuyu kullanır.
 */
import { ART } from '../config/art';
import { makeCanvas } from '../render/draw';

export interface LoadedArt {
  background: HTMLImageElement | null;
  cars: HTMLImageElement[];
  /** Hazır (şeffaf, sağa bakan) yıkayıcı karakter ve suyun çıktığı nokta (piksel). */
  washer: { image: HTMLCanvasElement; nozzle: { x: number; y: number } } | null;
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
    img.onerror = () => resolve(null);
    img.src = `${import.meta.env.BASE_URL}${url}`;
  });
}

/** useFiles = false: public/sanat atlanır, yalnız kodla çizilen yer tutucular (karşılaştırma için). */
export async function loadArt(useFiles = true): Promise<LoadedArt> {
  const optional = (url: string) => (useFiles ? loadImage(url) : Promise.resolve(null));
  const [background, washer, fallback, ...cars] = await Promise.all([
    optional(ART.background),
    optional(ART.washer),
    loadImage(ART.washerFallback),
    ...ART.cars.map(optional),
  ]);

  let washerArt: LoadedArt['washer'] = null;
  if (washer) {
    const image = toCanvas(washer, false);
    washerArt = { image, nozzle: { x: ART.washerNozzle.x * image.width, y: ART.washerNozzle.y * image.height } };
  } else if (fallback) {
    // Maskot görseli siyah zeminli ve sola bakıyor: zemini şeffaf yap, aynala.
    const image = toCanvas(fallback, true);
    removeDarkBackground(image);
    washerArt = { image, nozzle: { x: ART.fallbackNozzle.x * image.width, y: ART.fallbackNozzle.y * image.height } };
  }

  return { background, cars: cars.filter((c): c is HTMLImageElement => c !== null), washer: washerArt };
}

function toCanvas(img: HTMLImageElement, mirror: boolean): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(img.naturalWidth, img.naturalHeight, true);
  if (mirror) {
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(img, 0, 0);
  return canvas;
}

/**
 * Kenarlardan başlayıp koyu pikselleri doldurarak (flood fill) şeffaf yapar.
 * Sticker'ın beyaz konturu doldurmayı durdurur; karakterin içindeki siyah çizgiler korunur.
 */
function removeDarkBackground(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const { width: w, height: h } = canvas;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const isDark = (i: number) => d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2] < 150;
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop()!;
    if (seen[i] || !isDark(i)) continue;
    seen[i] = 1;
    d[i * 4 + 3] = 0;
    const x = i % w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < w * (h - 1)) stack.push(i + w);
  }
  // Kontur kenarındaki koyu yarı geçiş piksellerini yumuşat.
  for (let i = 0; i < w * h; i++) {
    if (seen[i]) continue;
    const x = i % w;
    const nearBg = (x > 0 && seen[i - 1]) || (x < w - 1 && seen[i + 1]) || (i >= w && seen[i - w]) || (i < w * (h - 1) && seen[i + w]);
    if (nearBg) d[i * 4 + 3] = 140;
  }
  ctx.putImageData(img, 0, 0);
}
