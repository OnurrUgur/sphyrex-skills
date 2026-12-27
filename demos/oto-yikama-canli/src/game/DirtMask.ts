/**
 * Kir maskesi: arabanın üstündeki çamur ayrı bir tuvalde durur.
 * - Çamur atılınca bu tuvale leke çizilir (yalnız araba yüzeyine).
 * - Yıkayınca 'destination-out' ile yumuşak bir fırçayla silinir.
 * - Temizlik oranı bu tuvalin pikselleri sayılarak GERÇEKTEN ölçülür.
 */
import { makeCanvas, rand, type Ctx } from '../render/draw';

/** Ölçüm için küçültme oranı: 860x380 → 143x63 hücre. */
const CELL = 6;
/** Bu opaklığın üstündeki hücre kirli sayılır (0-255). */
const DIRTY_ALPHA = 48;

const MUD_TONES = ['#5A3A1E', '#6B4423', '#4E321A', '#7A5230'];

export class DirtMask {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: Ctx;
  private readonly measureCtx: Ctx;
  private readonly onCar: Uint8Array;
  private readonly carCells: number;
  private readonly cols: number;
  private readonly rows: number;
  /** Son ölçümdeki hücre opaklıkları. */
  private alpha: Uint8ClampedArray;
  /** Son ölçülen kirli oran (0-1). */
  dirtyRatio = 1;
  /** Arabanın en üst noktası (araba koordinatı): tavan. */
  readonly topY: number;
  /** Arabanın en alt noktası (araba koordinatı). */
  readonly bottomY: number;

  constructor(private readonly silhouette: HTMLCanvasElement) {
    const w = silhouette.width;
    const h = silhouette.height;
    [this.canvas, this.ctx] = makeCanvas(w, h);
    this.cols = Math.ceil(w / CELL);
    this.rows = Math.ceil(h / CELL);
    this.measureCtx = makeCanvas(this.cols, this.rows, true)[1];
    this.measureCtx.imageSmoothingQuality = 'high';

    // Hangi hücreler arabanın üstünde? (Bir kez hesaplanır.)
    this.measureCtx.drawImage(silhouette, 0, 0, this.cols, this.rows);
    const sil = this.measureCtx.getImageData(0, 0, this.cols, this.rows).data;
    this.onCar = new Uint8Array(this.cols * this.rows);
    let count = 0;
    for (let i = 0; i < this.onCar.length; i++) {
      if (sil[i * 4 + 3] > 200) {
        this.onCar[i] = 1;
        count++;
      }
    }
    this.carCells = count;
    let top = this.rows;
    let bottom = 0;
    for (let i = 0; i < this.onCar.length; i++) {
      if (!this.onCar[i]) continue;
      const row = Math.floor(i / this.cols);
      top = Math.min(top, row);
      bottom = Math.max(bottom, row);
    }
    this.topY = top * CELL;
    this.bottomY = (bottom + 1) * CELL;
    this.alpha = new Uint8ClampedArray(this.cols * this.rows);
  }

  /** Yeni araba için başlangıç kiri: toz tabakası + çamur lekeleri. */
  fillInitial(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    // Toz/kir tabakası: üst üste binen yarı saydam lekeler.
    for (let i = 0; i < 260; i++) {
      const x = rand(0, this.canvas.width);
      const y = rand(this.topY, this.bottomY);
      const r = rand(30, 80);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(96,70,42,${rand(0.45, 0.7)})`);
      g.addColorStop(1, 'rgba(96,70,42,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // Alt kısım daha çamurlu (yol sıçratması).
    const road = ctx.createLinearGradient(0, this.bottomY - 160, 0, this.bottomY);
    road.addColorStop(0, 'rgba(80,55,30,0)');
    road.addColorStop(1, 'rgba(80,55,30,0.85)');
    ctx.fillStyle = road;
    ctx.fillRect(0, this.bottomY - 160, this.canvas.width, 160);
    for (let i = 0; i < 16; i++) {
      const p = this.randomCarPoint();
      this.drawSplat(p.x, p.y, rand(26, 60));
    }
    this.speckle(350);
    this.clipToCar();
    this.measure();
  }

  /** Çamur lekesi ekler (araba koordinatlarında). */
  splat(x: number, y: number, r: number): void {
    this.drawSplat(x, y, r);
    this.clipToCar();
  }

  /** Yumuşak fırçayla siler. strength: bu karede merkezde silinecek opaklık (0-1). */
  erase(x: number, y: number, r: number, strength: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(0.55, `rgba(0,0,0,${strength * 0.7})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }

  /** Bütün kiri biraz azaltır (altın yıkama, son kalıntılar). */
  fadeAll(strength: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = `rgba(0,0,0,${strength})`;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.restore();
  }

  clear(): void {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.dirtyRatio = 0;
    this.alpha.fill(0);
  }

  /** Kirli oranı ölçer: araba hücrelerinden kaçının opaklığı eşiğin üstünde. */
  measure(): number {
    const m = this.measureCtx;
    m.clearRect(0, 0, this.cols, this.rows);
    m.drawImage(this.canvas, 0, 0, this.cols, this.rows);
    const data = m.getImageData(0, 0, this.cols, this.rows).data;
    let dirty = 0;
    for (let i = 0; i < this.onCar.length; i++) {
      const a = this.onCar[i] ? data[i * 4 + 3] : 0;
      this.alpha[i] = a;
      if (a > DIRTY_ALPHA) dirty++;
    }
    this.dirtyRatio = this.carCells ? dirty / this.carCells : 0;
    return this.dirtyRatio;
  }

  /** Kirli bir nokta seç (püskürtme hedefi). Kir yoksa arabada rastgele bir nokta. */
  dirtyPoint(): { x: number; y: number } {
    const candidates: number[] = [];
    for (let i = 0; i < this.alpha.length; i++) if (this.alpha[i] > DIRTY_ALPHA) candidates.push(i);
    if (candidates.length === 0) return this.pointOnCar();
    const i = candidates[Math.floor(Math.random() * candidates.length)];
    return this.cellCenter(i);
  }

  /** Temiz bir nokta seç (çamur görünsün diye). Hepsi kirliyse rastgele. */
  cleanPoint(): { x: number; y: number } {
    const candidates: number[] = [];
    for (let i = 0; i < this.alpha.length; i++) if (this.onCar[i] && this.alpha[i] < DIRTY_ALPHA) candidates.push(i);
    if (candidates.length === 0) return this.pointOnCar();
    return this.cellCenter(candidates[Math.floor(Math.random() * candidates.length)]);
  }

  /** Ölçümden bağımsız rastgele araba noktası (başlangıç kiri için). */
  private randomCarPoint(): { x: number; y: number } {
    return this.pointOnCar();
  }

  pointOnCar(): { x: number; y: number } {
    for (let tries = 0; tries < 200; tries++) {
      const i = Math.floor(Math.random() * this.onCar.length);
      if (this.onCar[i]) return this.cellCenter(i);
    }
    return { x: this.canvas.width / 2, y: this.canvas.height / 2 };
  }

  /** Nokta arabanın boyanabilir yüzeyinde mi? */
  isOnCar(x: number, y: number): boolean {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows) return false;
    return this.onCar[cy * this.cols + cx] === 1;
  }

  private cellCenter(i: number): { x: number; y: number } {
    return { x: (i % this.cols) * CELL + CELL / 2, y: Math.floor(i / this.cols) * CELL + CELL / 2 };
  }

  /** Kiri yalnız araba yüzeyinde bırak. */
  private clipToCar(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(this.silhouette, 0, 0);
    ctx.restore();
  }

  private speckle(n: number): void {
    const ctx = this.ctx;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = Math.random() < 0.7 ? 'rgba(60,40,20,0.6)' : 'rgba(150,120,85,0.5)';
      ctx.beginPath();
      ctx.arc(rand(0, this.canvas.width), rand(0, this.canvas.height), rand(0.8, 2.4), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Kodla çamur lekesi: düzensiz gövde, sıçrayan damlalar, aşağı akan bir damla. */
  private drawSplat(x: number, y: number, r: number): void {
    const ctx = this.ctx;
    const tone = MUD_TONES[Math.floor(Math.random() * MUD_TONES.length)];

    // Sıçrayan damlalar ve çizgiler.
    ctx.fillStyle = tone;
    const drops = Math.floor(rand(8, 16));
    for (let i = 0; i < drops; i++) {
      const a = rand(0, Math.PI * 2);
      const d = r * rand(1.05, 2.1);
      const s = r * rand(0.05, 0.16);
      ctx.save();
      ctx.translate(x + Math.cos(a) * d, y + Math.sin(a) * d);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(0, 0, s * rand(1.2, 2.6), s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Ana gövde: gürültülü yarıçaplı çokgen.
    const points = 22;
    const radii: number[] = [];
    for (let i = 0; i < points; i++) radii.push(r * rand(0.72, 1.12));
    ctx.beginPath();
    for (let i = 0; i <= points; i++) {
      const a0 = ((i - 0.5) / points) * Math.PI * 2;
      const a1 = (i / points) * Math.PI * 2;
      const rr = radii[i % points];
      const px = x + Math.cos(a1) * rr;
      const py = y + Math.sin(a1) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.quadraticCurveTo(x + Math.cos(a0) * rr * 1.08, y + Math.sin(a0) * rr * 1.08, px, py);
    }
    ctx.closePath();
    const body = ctx.createRadialGradient(x - r * 0.2, y - r * 0.25, r * 0.1, x, y, r * 1.1);
    body.addColorStop(0, '#7E5631');
    body.addColorStop(0.6, tone);
    body.addColorStop(1, '#3F2813');
    ctx.fillStyle = body;
    ctx.fill();

    // Aşağı akan damla.
    if (Math.random() < 0.8) {
      const dx = x + rand(-r * 0.4, r * 0.4);
      const len = r * rand(0.6, 1.4);
      const w = r * rand(0.14, 0.24);
      ctx.fillStyle = tone;
      ctx.beginPath();
      ctx.roundRect(dx - w / 2, y + r * 0.5, w, len, w / 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(dx, y + r * 0.5 + len, w * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }

    // Islak parlama ve doku.
    ctx.fillStyle = 'rgba(255,225,190,0.18)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.3, y - r * 0.35, r * 0.28, r * 0.12, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(40,24,10,0.45)';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(x + rand(-r, r) * 0.6, y + rand(-r, r) * 0.6, r * rand(0.04, 0.1), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
