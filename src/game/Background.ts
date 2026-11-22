/**
 * Arka plan: public/sanat/arkaplan.png varsa o, yoksa kodla çizilmiş oto yıkama bölmesi.
 * Bir kez çizilir, her karede tek drawImage ile basılır.
 */
import { COLORS } from '../config/game';
import { displayFont, makeCanvas, rand, type Ctx } from '../render/draw';
import { BAY_TOP, CAR_CENTER_X, FLOOR_Y, GANTRY_X, GANTRY_Y, NOZZLES_X, STAGE_H, STAGE_W } from './layout';

export function buildBackground(image: HTMLImageElement | null): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(STAGE_W, STAGE_H);
  if (image) {
    // Görseldeki duvar-zemin birleşimi (~y 1310) arabanın tekerlek çizgisine (FLOOR_Y) gelsin diye yukarı kaydırılır.
    const shift = FLOOR_Y - 1310 * (STAGE_H / image.naturalHeight);
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    ctx.drawImage(image, 0, shift, STAGE_W, STAGE_H);
    // Panellerin altında kalan üst ve alt bölge kararır, arayüz okunur; yıkama bölmesi canlı kalır.
    const shade = ctx.createLinearGradient(0, 0, 0, STAGE_H);
    shade.addColorStop(0, 'rgba(13,13,15,0.72)');
    shade.addColorStop(BAY_TOP / STAGE_H, 'rgba(13,13,15,0.35)');
    shade.addColorStop((BAY_TOP + 80) / STAGE_H, 'rgba(13,13,15,0.05)');
    shade.addColorStop((FLOOR_Y + 40) / STAGE_H, 'rgba(13,13,15,0.1)');
    shade.addColorStop((FLOOR_Y + 120) / STAGE_H, 'rgba(13,13,15,0.6)');
    shade.addColorStop(1, 'rgba(13,13,15,0.92)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  } else {
    paintBay(ctx);
  }
  // Boru ve memeler her iki durumda da çizilir: su ışınları buradan çıkar.
  paintGantry(ctx);
  return canvas;
}

function glowBlob(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${color},${alpha})`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function paintBay(ctx: Ctx): void {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);

  // Renkli bokeh ışıkları: cam panellerin arkasında renk olsun.
  const lights: [number, number, number, string, number][] = [
    [180, 100, 400, '61,255,162', 0.16],
    [930, 220, 360, '255,77,94', 0.12],
    [120, 1560, 460, '61,255,162', 0.1],
    [980, 1680, 480, '255,77,94', 0.09],
    [560, 1900, 420, '255,201,77', 0.06],
  ];
  for (const [x, y, r, c, a] of lights) glowBlob(ctx, x, y, r, c, a);
  for (let i = 0; i < 26; i++) {
    const y = Math.random() < 0.5 ? rand(0, BAY_TOP) : rand(1270, 1920);
    glowBlob(ctx, rand(0, STAGE_W), y, rand(20, 70), Math.random() < 0.5 ? '61,255,162' : '255,255,255', rand(0.05, 0.14));
  }

  // Arka duvar: fayans.
  const wallTop = BAY_TOP;
  const wall = ctx.createLinearGradient(0, wallTop, 0, FLOOR_Y);
  wall.addColorStop(0, '#16171D');
  wall.addColorStop(1, '#101116');
  ctx.fillStyle = wall;
  ctx.fillRect(0, wallTop, STAGE_W, FLOOR_Y - wallTop);
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 2;
  for (let y = wallTop; y < FLOOR_Y; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(STAGE_W, y);
    ctx.stroke();
    const offset = ((y - wallTop) / 64) % 2 ? 0 : 60;
    for (let x = offset; x < STAGE_W; x += 120) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 64);
      ctx.stroke();
    }
  }
  // Duvara düşen tepe ışığı.
  glowBlob(ctx, CAR_CENTER_X, 900, 620, '200,230,255', 0.07);
  glowBlob(ctx, 200, 1000, 360, '61,255,162', 0.05);

  // Duvarda neon yazı: süs, sönük.
  ctx.save();
  ctx.font = displayFont(60);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(61,255,162,0.22)';
  ctx.shadowColor = 'rgba(61,255,162,0.6)';
  ctx.shadowBlur = 24;
  ctx.strokeText('KÖPÜK · SU · CİLA', 745, 700);
  ctx.restore();
  // Tavan lambaları.
  for (const x of [250, 540, 830]) {
    ctx.fillStyle = '#1A1C24';
    ctx.fillRect(x - 70, BAY_TOP + 46, 140, 16);
    ctx.fillStyle = 'rgba(235,245,255,0.9)';
    ctx.fillRect(x - 60, BAY_TOP + 60, 120, 5);
    glowBlob(ctx, x, BAY_TOP + 70, 160, '220,240,255', 0.12);
  }

  // Tünel ağzı: yeşil neon kemer.
  ctx.save();
  ctx.lineWidth = 8;
  ctx.strokeStyle = COLORS.green;
  ctx.shadowColor = COLORS.green;
  ctx.shadowBlur = 34;
  ctx.beginPath();
  const archTop = BAY_TOP + 28;
  ctx.moveTo(20, FLOOR_Y);
  ctx.lineTo(20, archTop + 90);
  ctx.quadraticCurveTo(20, archTop, 110, archTop);
  ctx.lineTo(970, archTop);
  ctx.quadraticCurveTo(1060, archTop, 1060, archTop + 90);
  ctx.lineTo(1060, FLOOR_Y);
  ctx.stroke();
  ctx.restore();
  // Yan direkler.

  // Islak zemin.
  const floor = ctx.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y + 90);
  floor.addColorStop(0, '#1E2029');
  floor.addColorStop(1, '#0D0D0F');
  ctx.fillStyle = floor;
  ctx.fillRect(0, FLOOR_Y, STAGE_W, 100);
  ctx.fillStyle = 'rgba(61,255,162,0.55)';
  ctx.fillRect(0, FLOOR_Y, STAGE_W, 3);
  // Gider ızgarası.
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath();
  ctx.roundRect(CAR_CENTER_X - 160, FLOOR_Y + 30, 320, 18, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  for (let x = CAR_CENTER_X - 148; x < CAR_CENTER_X + 150; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, FLOOR_Y + 33);
    ctx.lineTo(x, FLOOR_Y + 45);
    ctx.stroke();
  }
  // Alt bölge: hafif çapraz çizgiler.
  ctx.save();
  ctx.globalAlpha = 0.03;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 14;
  for (let x = -1920; x < STAGE_W; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 1920);
    ctx.lineTo(x + 800, 1270);
    ctx.stroke();
  }
  ctx.restore();
}

function paintGantry(ctx: Ctx): void {
  const [x0, x1] = GANTRY_X;
  // Tavana asılı taşıyıcılar.
  ctx.fillStyle = '#2A2E38';
  ctx.strokeStyle = '#111114';
  ctx.lineWidth = 4;
  for (const x of [x0 + 22, x1 - 22]) {
    ctx.beginPath();
    ctx.rect(x - 9, BAY_TOP + 30, 18, GANTRY_Y - BAY_TOP - 30);
    ctx.fill();
    ctx.stroke();
  }
  // Boru.
  const pipe = ctx.createLinearGradient(0, GANTRY_Y - 16, 0, GANTRY_Y + 16);
  pipe.addColorStop(0, '#9AA1B2');
  pipe.addColorStop(0.5, '#5A6070');
  pipe.addColorStop(1, '#2E323C');
  ctx.fillStyle = pipe;
  ctx.beginPath();
  ctx.roundRect(x0, GANTRY_Y - 14, x1 - x0, 28, 14);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#111114';
  ctx.stroke();
  // Memeler.
  for (const x of NOZZLES_X) {
    ctx.beginPath();
    ctx.moveTo(x - 16, GANTRY_Y + 8);
    ctx.lineTo(x + 16, GANTRY_Y + 8);
    ctx.lineTo(x + 9, GANTRY_Y + 40);
    ctx.lineTo(x - 9, GANTRY_Y + 40);
    ctx.closePath();
    ctx.fillStyle = '#3A3F4B';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COLORS.green;
    ctx.fillRect(x - 7, GANTRY_Y + 36, 14, 5);
  }
}
