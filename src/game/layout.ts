/**
 * Sahne yerleşimi (1080x1920 dikey). Arayüz panelleri src/hud/hud.css içinde aynı ölçülerle durur.
 *
 *   0-364     başlık, sponsor, temizlik, takımlar (cam paneller)
 *   372-1256  yıkama bölmesi (ekranın ~%46'sı); üst duvarda hediye kartı ve büyük yazılar
 *   1262-1336 sıradakiler şeridi
 *   1344-1900 liderler, canlı akış, nasıl oynanır
 */
import { CAR_FLOOR, CAR_W } from './Car';

export const STAGE_W = 1080;
export const STAGE_H = 1920;

/** Yıkama bölmesinin üstü ve zemin çizgisi. */
export const BAY_TOP = 372;
export const FLOOR_Y = 1188;

/** Araba dünyaya bu ölçekle çizilir (araba koordinatı 860x380). */
export const CAR_SCALE = 0.82;
/** Arabanın sol üst köşesi (dünya). Solunda yıkayıcı karakter durur. */
export const CAR_X = 326;
export const CAR_Y = FLOOR_Y - CAR_FLOOR * CAR_SCALE;
export const CAR_CENTER_X = CAR_X + (CAR_W * CAR_SCALE) / 2;

/** Arabanın üstündeki su borusu ve memeleri. */
export const GANTRY_Y = 800;
export const GANTRY_X = [400, 1070] as const;
export const NOZZLES_X = [455, 575, 695, 815, 935, 1035];

/**
 * Yıkayıcı karakter: arabanın solunda, zeminde. size = görselin genişliği.
 * feet: görselin hangi yüksekliği (0-1) zemine basar.
 */
export const WASHER_BOX = { x: 8, size: 330, feet: 0.95 };

/** Sıradakiler şeridindeki küçük arabalar. */
export const QUEUE = { x: 262, floorY: 1330, scale: 0.115, gap: 170, max: 3 };

/** Araba koordinatından dünyaya (offset: içeri giriş/çıkış kayması). */
export const carToWorld = (lx: number, ly: number, offset = 0) => ({
  x: CAR_X + offset + lx * CAR_SCALE,
  y: CAR_Y + ly * CAR_SCALE,
});

/** Dünyadan araba koordinatına. */
export const worldToCar = (wx: number, wy: number, offset = 0) => ({
  x: (wx - CAR_X - offset) / CAR_SCALE,
  y: (wy - CAR_Y) / CAR_SCALE,
});
