/** Oyunun ayarlanabilir değerleri. */
export const GAME = {
  /** Bu kelimelerden biriyle başlayan yorum püskürtme yapar (büyük/küçük harf, i/ı duyarsız). */
  washWords: ['yıka', 'yika', 'wash'],
  /** Her kaç beğenide bir köpük yağmuru. */
  likesPerFoam: 30,
  /** Takım turu süresi (saniye). */
  roundSeconds: 180,
  /** Bu sürede gelen hediyeler kombo sayılır (ms). */
  comboWindowMs: 3500,
  /** Kombo yazısı bu sayıdan itibaren görünür. */
  comboMin: 3,
  /** Kirli piksel oranı bunun altına inince araba temiz sayılır (%99,4 → %100). */
  cleanThreshold: 0.006,
  /** "AZ KALMIŞTI!" için temizlik eşiği (%). */
  almostThreshold: 90,
  /** Puanlar: yıkama yorumu, köpük yağmuru; hediyelerde 1 coin = 1 puan. Takımlar dengeli kalsın diye yorum 5 puan. */
  points: { wash: 5, foam: 10 },
  /** Aynı anda en çok kaç su ışını. */
  maxSprays: 6,
};

export const COLORS = {
  bg: '#0D0D0F',
  green: '#3DFFA2',
  red: '#FF4D5E',
  gold: '#FFC94D',
  mud: '#6B4423',
  text: '#F4F4F6',
  dim: '#8A8A96',
  panel: 'rgba(255,255,255,0.05)',
  panelEdge: 'rgba(255,255,255,0.09)',
};

/** Arayüz yazısı (Sora, OFL) ve büyük başlıklar (Anton, OFL). public/fonts içinde. */
export const FONT = "'Sora', system-ui, sans-serif";
export const DISPLAY_FONT = "'Anton', 'Sora', system-ui, sans-serif";
