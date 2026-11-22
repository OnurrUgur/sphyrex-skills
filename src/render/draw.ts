/** Küçük çizim ve matematik yardımcıları. */
import { DISPLAY_FONT, FONT } from '../config/game';

export type Ctx = CanvasRenderingContext2D;

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const rand = (min: number, max: number) => min + Math.random() * (max - min);
export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInCubic = (t: number) => t * t * t;
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/** Kare hızından bağımsız yumuşak yaklaşma. */
export const approach = (current: number, target: number, rate: number, dt: number) =>
  lerp(current, target, 1 - Math.exp(-rate * dt));

export const font = (weight: number, size: number) => `${Math.min(weight, 600)} ${size}px ${FONT}`;
export const displayFont = (size: number) => `${size}px ${DISPLAY_FONT}`;

export function makeCanvas(w: number, h: number, readBack = false): [HTMLCanvasElement, Ctx] {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  const ctx = canvas.getContext('2d', { willReadFrequently: readBack });
  if (!ctx) throw new Error('Canvas 2D desteklenmiyor');
  return [canvas, ctx];
}

/** Metni verilen genişliğe sığdırır; sığmazsa sonuna "…" koyar. */
export function fitText(ctx: Ctx, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(text.slice(0, mid) + '…').width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return text.slice(0, lo) + '…';
}

/** Ada göre sabit, okunur bir renk. */
export function nameColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return `hsl(${h % 360} 70% 62%)`;
}

/** Avatar yerine: adın ilk harfiyle renkli daire. */
export function drawAvatar(ctx: Ctx, name: string, x: number, y: number, r: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = nameColor(name);
  ctx.fill();
  ctx.fillStyle = '#0D0D0F';
  ctx.font = font(800, r * 1.05);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(firstLetter(name), x, y + r * 0.06);
  ctx.restore();
}

function firstLetter(name: string): string {
  const match = name.match(/[\p{L}\p{N}]/u);
  return (match ? match[0] : '?').toLocaleUpperCase('tr');
}

/** İçi dolu yuvarlak köşeli dikdörtgen. */
export function fillRound(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, style: string | CanvasGradient): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = style;
  ctx.fill();
}

/** İsim etiketi (hap biçimli). Ortası (x, y). Genişliği döndürür. */
export function drawPill(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  opts: { size?: number; bg?: string; fg?: string; maxWidth?: number; alpha?: number; prefix?: string; prefixColor?: string } = {},
): number {
  const size = opts.size ?? 28;
  ctx.save();
  ctx.globalAlpha *= opts.alpha ?? 1;
  ctx.font = font(800, size);
  const prefix = opts.prefix ? opts.prefix + ' ' : '';
  const prefixW = prefix ? ctx.measureText(prefix).width : 0;
  const label = fitText(ctx, text, (opts.maxWidth ?? 420) - prefixW);
  const w = prefixW + ctx.measureText(label).width + size * 1.1;
  const h = size * 1.55;
  fillRound(ctx, x - w / 2, y - h / 2, w, h, h / 2, opts.bg ?? 'rgba(13,13,15,0.85)');
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  let tx = x - w / 2 + size * 0.55;
  if (prefix) {
    ctx.fillStyle = opts.prefixColor ?? '#8A8A96';
    ctx.fillText(prefix, tx, y + size * 0.04);
    tx += prefixW;
  }
  ctx.fillStyle = opts.fg ?? '#F4F4F6';
  ctx.fillText(label, tx, y + size * 0.04);
  ctx.restore();
  return w;
}

/** Kalın, konturlu büyük başlık yazısı (kutlama, uyarı). */
export function drawShout(ctx: Ctx, text: string, x: number, y: number, size: number, fill: string, glow: string): void {
  ctx.save();
  ctx.font = font(800, size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.shadowColor = glow;
  ctx.shadowBlur = size * 0.45;
  ctx.lineWidth = size * 0.16;
  ctx.strokeStyle = '#0D0D0F';
  ctx.strokeText(text, x, y);
  ctx.shadowBlur = 0;
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** Dört köşeli parıltı yıldızı. */
export function drawSparkle(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fillStyle = color;
  ctx.fill();
}
