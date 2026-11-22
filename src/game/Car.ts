/**
 * Yandan görünen, kodla çizilmiş sevimli araba. Gövde bir kez ayrı bir tuvale çizilir
 * (her karede yeniden çizmek gerekmez); tekerlekler dönebilsin diye her karede çizilir.
 * Araba sağa bakar.
 */
import { makeCanvas, pick, type Ctx } from '../render/draw';

export const CAR_W = 860;
export const CAR_H = 470;
/** Tekerleklerin yere bastığı y (araba koordinatında). */
export const CAR_FLOOR = 456;
/** Kodla çizilen araba 366 px yüksekliğinde tasarlandı; kutunun altına oturması için bu kadar aşağı kayar. */
const DRAWN_Y = CAR_FLOOR - 366;

export type CarShape = 'bubble' | 'hatch' | 'van';

export interface CarStyle {
  id: number;
  shape: CarShape;
  color: string;
  /** Takip eden izleyicinin adı; yoksa misafir araba. */
  owner: string | null;
  /** public/sanat/araba-*.png varsa o görsel; yoksa kodla çizilir. */
  image: HTMLImageElement | null;
}

/** Kırmızı ve kahverengi yok: kırmızı çamur demek. */
const PAINTS = ['#4D8DFF', '#FF9F43', '#A66BFF', '#FFD84D', '#3DD6F5', '#FF7EB6', '#E9ECF4', '#7C8CFF'];
let nextId = 1;

export function randomCarStyle(owner: string | null, images: readonly HTMLImageElement[] = []): CarStyle {
  return {
    id: nextId++,
    shape: pick(['bubble', 'bubble', 'hatch', 'van'] as const),
    color: pick(PAINTS),
    owner,
    image: images.length ? pick(images) : null,
  };
}

interface Geometry {
  lower: Path2D;
  cabin: Path2D;
  wheels: [number, number];
  /** Kabinin orta direğinin x konumu. */
  pillar: number;
}

const WHEEL_Y = 300;
export const WHEEL_R = 64;
const OUTLINE = '#111114';

function geometry(shape: CarShape): Geometry {
  const lower = new Path2D();
  lower.moveTo(48, 312);
  lower.bezierCurveTo(22, 306, 18, 250, 26, 214);
  lower.bezierCurveTo(32, 186, 60, 170, 110, 168);
  lower.lineTo(700, 162);
  lower.bezierCurveTo(790, 162, 836, 188, 842, 236);
  lower.bezierCurveTo(848, 282, 836, 310, 810, 312);
  lower.closePath();

  const cabin = new Path2D();
  if (shape === 'bubble') {
    cabin.moveTo(150, 176);
    cabin.bezierCurveTo(176, 60, 300, 34, 420, 34);
    cabin.bezierCurveTo(540, 34, 620, 70, 706, 176);
    cabin.closePath();
    return { lower, cabin, wheels: [205, 655], pillar: 430 };
  }
  if (shape === 'hatch') {
    cabin.moveTo(118, 176);
    cabin.bezierCurveTo(124, 110, 150, 52, 230, 48);
    cabin.lineTo(520, 44);
    cabin.bezierCurveTo(590, 44, 640, 90, 712, 176);
    cabin.closePath();
    return { lower, cabin, wheels: [200, 660], pillar: 400 };
  }
  cabin.moveTo(40, 176);
  cabin.lineTo(44, 64);
  cabin.bezierCurveTo(46, 36, 64, 26, 96, 26);
  cabin.lineTo(560, 26);
  cabin.bezierCurveTo(610, 26, 650, 60, 720, 176);
  cabin.closePath();
  return { lower, cabin, wheels: [200, 660], pillar: 360 };
}

export class CarArt {
  readonly body: HTMLCanvasElement;
  /** Boyanabilir yüzey (kir yalnız burada durur). Beyaz = araba. */
  readonly silhouette: HTMLCanvasElement;
  /** Dönen tekerleklerin x konumları; görsel arabada tekerlekler görselin parçasıdır (null). */
  readonly wheels: [number, number] | null;

  constructor(readonly style: CarStyle) {
    const [body, ctx] = makeCanvas(CAR_W, CAR_H);
    const [sil, sctx] = makeCanvas(CAR_W, CAR_H);
    this.body = body;
    this.silhouette = sil;

    if (style.image) {
      // Görseli kutuya sığdır, tekerlekler zemine (CAR_FLOOR) bassın. Kir maskesi görselin alfa şeklidir.
      const img = style.image;
      const scale = Math.min(CAR_W / img.naturalWidth, CAR_FLOOR / img.naturalHeight);
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      ctx.drawImage(img, (CAR_W - w) / 2, CAR_FLOOR - h, w, h);
      sctx.drawImage(body, 0, 0);
      this.wheels = null;
      return;
    }

    const geo = geometry(style.shape);
    this.wheels = geo.wheels;
    ctx.translate(0, DRAWN_Y);
    sctx.translate(0, DRAWN_Y);
    this.paintBody(ctx, geo);

    sctx.fillStyle = '#fff';
    sctx.fill(geo.lower);
    sctx.fill(geo.cabin);
    sctx.globalCompositeOperation = 'destination-out';
    for (const wx of geo.wheels) {
      sctx.beginPath();
      sctx.arc(wx, WHEEL_Y, WHEEL_R + 14, 0, Math.PI * 2);
      sctx.fill();
    }
  }

  private paintBody(ctx: Ctx, geo: Geometry): void {
    const { color } = this.style;
    // 1) Kalın dış kontur, sonra dolgu: iki parçanın birleşimi tek bir sticker gibi görünür.
    ctx.lineJoin = 'round';
    ctx.lineWidth = 14;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke(geo.lower);
    ctx.stroke(geo.cabin);
    ctx.fillStyle = color;
    ctx.fill(geo.lower);
    ctx.fill(geo.cabin);

    // 2) Hacim: üstte ışık, altta gölge (yalnız boyalı alanın üstüne).
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const shade = ctx.createLinearGradient(0, 30, 0, 320);
    shade.addColorStop(0, 'rgba(255,255,255,0.28)');
    shade.addColorStop(0.45, 'rgba(255,255,255,0)');
    shade.addColorStop(0.7, 'rgba(0,0,0,0.05)');
    shade.addColorStop(1, 'rgba(0,0,0,0.38)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, CAR_W, CAR_H);

    // Tekerlek davlumbazları.
    for (const wx of geo.wheels) {
      ctx.beginPath();
      ctx.arc(wx, WHEEL_Y, WHEEL_R + 14, 0, Math.PI * 2);
      ctx.fillStyle = '#121216';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(wx, WHEEL_Y, WHEEL_R + 14, Math.PI, Math.PI * 2);
      ctx.lineWidth = 10;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
    }
    ctx.restore();

    this.paintWindows(ctx, geo);

    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    // Omuz parlaması.
    ctx.beginPath();
    ctx.moveTo(70, 190);
    ctx.bezierCurveTo(250, 182, 560, 180, 790, 192);
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.stroke();
    // Kapı çizgileri ve kolu.
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 5;
    for (const x of [geo.pillar - 4, geo.pillar + 210]) {
      if (x > 700) continue;
      ctx.beginPath();
      ctx.moveTo(x, 180);
      ctx.quadraticCurveTo(x + 6, 240, x - 4, 284);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.roundRect(geo.pillar + 30, 206, 50, 12, 6);
    ctx.fill();
    // Alt marşpiyel gölgesi.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, 288, CAR_W, 30);
    ctx.restore();

    this.paintLights(ctx);
  }

  private paintWindows(ctx: Ctx, geo: Geometry): void {
    // Cam: kabin şeklinin içe doğru küçültülmüş hâli.
    const inset = new Path2D();
    const cx = 430;
    const by = 174;
    inset.addPath(geo.cabin, new DOMMatrix().translate(cx, by).scale(0.86, 0.78).translate(-cx, -by));
    ctx.save();
    ctx.clip(inset);
    const glass = ctx.createLinearGradient(0, 40, 0, 176);
    glass.addColorStop(0, '#2A3550');
    glass.addColorStop(1, '#141A28');
    ctx.fillStyle = glass;
    ctx.fillRect(0, 0, CAR_W, 200);
    // Yansıma bantları.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (const x of [220, 300, 540]) {
      ctx.beginPath();
      ctx.moveTo(x, 20);
      ctx.lineTo(x + 50, 20);
      ctx.lineTo(x - 40, 190);
      ctx.lineTo(x - 90, 190);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.lineWidth = 7;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke(inset);
    // Orta direk (gövde renginde).
    ctx.save();
    ctx.clip(geo.cabin);
    ctx.fillStyle = this.style.color;
    ctx.fillRect(geo.pillar - 14, 30, 28, 150);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(geo.pillar - 14, 30, 28, 150);
    ctx.lineWidth = 6;
    ctx.strokeStyle = OUTLINE;
    ctx.strokeRect(geo.pillar - 14, 30, 28, 150);
    ctx.restore();
  }

  private paintLights(ctx: Ctx): void {
    // Far: büyük, yuvarlak, sevimli.
    ctx.save();
    ctx.shadowColor = 'rgba(255,240,180,0.9)';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.ellipse(806, 212, 22, 26, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF6D6';
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.ellipse(806, 212, 22, 26, 0, 0, Math.PI * 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = OUTLINE;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(799, 204, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    // Stop lambası.
    ctx.beginPath();
    ctx.roundRect(22, 196, 22, 40, 8);
    ctx.fillStyle = '#FF6A3D';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.stroke();
    // Tamponlar.
    const chrome = ctx.createLinearGradient(0, 270, 0, 300);
    chrome.addColorStop(0, '#F1F3F8');
    chrome.addColorStop(1, '#8E94A3');
    for (const [x, w] of [[772, 80], [8, 78]] as const) {
      ctx.beginPath();
      ctx.roundRect(x, 270, w, 26, 13);
      ctx.fillStyle = chrome;
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
    }
  }

  /** Dönen tekerlekleri çizer. (x, y) arabanın sol üst köşesi. */
  drawWheels(ctx: Ctx, x: number, y: number, angle: number, scale = 1): void {
    if (!this.wheels) return;
    for (const wx of this.wheels) {
      const cx = x + wx * scale;
      const cy = y + (WHEEL_Y + DRAWN_Y) * scale;
      const r = WHEEL_R * scale;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = '#1C1C22';
      ctx.fill();
      ctx.lineWidth = 7 * scale;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2);
      ctx.fillStyle = '#C9CDD8';
      ctx.fill();
      ctx.lineWidth = 5 * scale;
      ctx.stroke();
      ctx.rotate(angle);
      ctx.fillStyle = '#7D8392';
      for (let i = 0; i < 5; i++) {
        ctx.rotate((Math.PI * 2) / 5);
        ctx.beginPath();
        ctx.roundRect(-4 * scale, -r * 0.52, 8 * scale, r * 0.4, 4 * scale);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = '#2B2E37';
      ctx.fill();
      ctx.restore();
    }
  }
}
