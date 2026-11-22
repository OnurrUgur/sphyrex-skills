/**
 * Yıkama sahnesi: araba, kir maskesi, su ışınları, çamur, köpük, kutlama ve kamera.
 * Kuralları bilmez; Game ne yapılacağını söyler, sahne gösterir.
 */
import type { Sfx } from '../audio/sfx';
import { COLORS } from '../config/game';
import {
  approach, clamp, drawPill, easeInCubic, easeOutBack, easeOutCubic, lerp, makeCanvas, rand, type Ctx,
} from '../render/draw';
import { CAR_FLOOR, CAR_H, CAR_W, CarArt, type CarStyle } from './Car';
import { DirtMask } from './DirtMask';
import type { LoadedArt } from './artLoader';
import { buildBackground } from './Background';
import {
  BAY_TOP, CAR_CENTER_X, CAR_SCALE as S, CAR_X, CAR_Y, carToWorld, FLOOR_Y, GANTRY_Y, NOZZLES_X, QUEUE, STAGE_H, STAGE_W,
  WASHER_BOX, worldToCar,
} from './layout';
import { drawBubble, Particles } from './particles';

type Phase = 'washing' | 'celebrating' | 'leaving' | 'entering';
type Point = { x: number; y: number };

interface Spray {
  user: string;
  nozzle: number; // -1 = yıkayıcı karakter, 0.. = tepedeki memeler
  t: number;
  duration: number;
  center: Point; // araba koordinatı
  spin: number;
  target: Point; // dünya koordinatı (her karede güncellenir)
}

interface MudBall { user: string; from: Point; to: Point; t: number; duration: number; spin: number }
interface Bucket { user: string; t: number; x: number; poured: boolean }
interface FallingFoam { x: number; y: number; landY: number; vy: number; r: number }
interface FoamPatch { x: number; y: number; r: number; life: number; maxLife: number; bubbles: [number, number, number][] }
interface Label { text: string; x: number; y: number; life: number; maxLife: number; color: string }

const SPRAY_SECONDS = 1.5;
const CELEBRATE_SECONDS = 2.6;
const LEAVE_SECONDS = 1.1;
const ENTER_SECONDS = 1.4;

export class WashScene {
  readonly particles = new Particles();
  private readonly background: HTMLCanvasElement;
  private car!: CarArt;
  private dirt!: DirtMask;
  /** Islak parlaklık maskesi: püskürtülen yer bir süre parlar. */
  private readonly wet: HTMLCanvasElement;
  private readonly wetCtx: Ctx;
  private reflectTexture!: HTMLCanvasElement;
  private readonly scratch: HTMLCanvasElement;
  private readonly scratchCtx: Ctx;
  private readonly composite: HTMLCanvasElement;
  private readonly compositeCtx: Ctx;
  private readonly mirror: HTMLCanvasElement;
  private readonly mirrorCtx: Ctx;

  phase: Phase = 'entering';
  private phaseTime = 0;
  private carOffset = -1100;
  private wheelAngle = 0;
  private time = 0;
  private measureTimer = 0;
  private sweep = -1; // parıltı süpürmesi ilerlemesi (0-1), -1 = yok

  private sprays: Spray[] = [];
  private balls: MudBall[] = [];
  private buckets: Bucket[] = [];
  private falling: FallingFoam[] = [];
  private patches: FoamPatch[] = [];
  private labels: Label[] = [];
  private golden: { t: number } | null = null;

  private readonly camera = { zoom: 1, punch: 0, shake: 0, sx: 0, sy: 0 };
  private queueArts = new Map<number, CarArt>();

  /** Temizlik yüzdesi (0-100), kir maskesinden ölçülür. */
  cleanliness = 0;
  /** Sıradaki araba istendiğinde çağrılır. */
  onNeedNextCar: () => CarStyle = () => ({ id: 0, shape: 'bubble', color: '#4D8DFF', owner: null, image: null });
  /** Kirli hücre oranı bu eşiğin altına inince %100 sayılır. */
  cleanThreshold = 0.006;

  constructor(private readonly art: LoadedArt, private readonly sfx: Sfx) {
    this.background = buildBackground(art.background);
    [this.wet, this.wetCtx] = makeCanvas(CAR_W, CAR_H);
    [this.scratch, this.scratchCtx] = makeCanvas(CAR_W, CAR_H);
    [this.composite, this.compositeCtx] = makeCanvas(CAR_W, CAR_H);
    [this.mirror, this.mirrorCtx] = makeCanvas(CAR_W, 80);
  }

  // ---------------------------------------------------------------- araba döngüsü

  /** İlk arabayı yerleştirir (kirli, içeri giriyor). */
  start(style: CarStyle, instant = false): void {
    this.loadCar(style);
    this.phase = instant ? 'washing' : 'entering';
    this.carOffset = instant ? 0 : -1100;
    this.phaseTime = 0;
  }

  get currentCar(): CarStyle {
    return this.car.style;
  }

  private loadCar(style: CarStyle): void {
    this.car = new CarArt(style);
    this.dirt = new DirtMask(this.car.silhouette);
    this.dirt.fillInitial();
    this.cleanliness = this.measuredCleanliness();
    this.wetCtx.clearRect(0, 0, CAR_W, CAR_H);
    this.reflectTexture = buildReflectTexture();
    this.queueArts.delete(style.id);
  }

  get canWash(): boolean {
    return this.phase === 'washing' && !this.golden;
  }

  /** %100 olunca Game çağırır. */
  celebrate(): void {
    if (this.phase !== 'washing') return;
    this.phase = 'celebrating';
    this.phaseTime = 0;
    // Havadaki çamur ve köpük iptal: kutlamada araba tertemiz görünsün.
    this.sprays = [];
    this.balls = [];
    this.buckets = [];
    this.falling = [];
    this.patches = [];
    this.dirt.clear();
    this.cleanliness = 100;
    this.sweep = 0;
    this.sfx.chime();
    const top = CAR_Y + 100 * S;
    this.particles.confetti(CAR_X + CAR_W * S * 0.3, top, 70, [COLORS.green, '#ffffff', COLORS.gold]);
    this.particles.confetti(CAR_X + CAR_W * S * 0.7, top, 70, [COLORS.green, '#ffffff', COLORS.gold]);
    this.particles.firework(rand(450, 1000), rand(600, 780), [COLORS.green, '#ffffff']);
    this.shake(6, 0.03);
  }

  // ---------------------------------------------------------------- eylemler

  /** Bir izleyicinin su ışını. */
  spray(user: string): void {
    if (!this.canWash) return;
    if (this.sprays.length >= 6) {
      // En eski ışını devral, ad güncellensin.
      this.sprays.sort((a, b) => b.t - a.t);
      this.sprays.shift();
    }
    const center = this.dirt.dirtyPoint();
    const busy = new Set(this.sprays.map((s) => s.nozzle));
    const world = carToWorld(center.x, center.y);
    // Yıkayıcı karakter boştaysa ve hedef arabanın sol/alt yarısındaysa o tutar.
    let nozzle = -1;
    if (busy.has(-1) || !this.art.washer || center.x > CAR_W * 0.55 || center.y < 140) {
      let best = Infinity;
      NOZZLES_X.forEach((nx, i) => {
        const d = Math.abs(nx - world.x) + (busy.has(i) ? 10_000 : 0);
        if (d < best) {
          best = d;
          nozzle = i;
        }
      });
    }
    this.sprays.push({
      user, nozzle, t: 0, duration: SPRAY_SECONDS, center, spin: rand(0, Math.PI * 2),
      target: world,
    });
    this.sfx.spray(SPRAY_SECONDS);
  }

  /** Çamur topu fırlatır. delay saniye sonra çıkar. */
  /** Çamur yalnız yıkanan ya da içeri giren arabaya atılır. */
  private get canMud(): boolean {
    return (this.phase === 'washing' || this.phase === 'entering') && !this.golden;
  }

  mudBall(user: string, delay = 0): void {
    if (!this.canMud) return;
    const local = this.dirt.cleanPoint();
    const fromLeft = Math.random() < 0.5;
    this.balls.push({
      user,
      from: { x: fromLeft ? -60 : STAGE_W + 60, y: rand(560, 760) },
      to: carToWorld(local.x, local.y, this.carOffset),
      t: -delay,
      duration: rand(0.5, 0.65),
      spin: rand(-12, 12),
    });
  }

  mudBucket(user: string): void {
    if (!this.canMud) return;
    this.buckets.push({ user, t: 0, x: rand(CAR_CENTER_X - 160, CAR_CENTER_X + 160), poured: false });
  }

  foamRain(): void {
    for (let i = 0; i < 46; i++) {
      const p = this.dirt.pointOnCar();
      const w = carToWorld(p.x, p.y, this.carOffset);
      this.falling.push({ x: w.x, y: rand(560, 760) - i * 5, landY: w.y, vy: rand(260, 420), r: rand(9, 17) });
    }
    this.sfx.bubbles(14);
  }

  goldenWash(): void {
    if (this.phase !== 'washing') return;
    this.golden = { t: 0 };
    this.sprays = [];
    this.sfx.chime(true);
  }

  // ---------------------------------------------------------------- güncelleme

  update(dt: number): void {
    this.time += dt;
    this.phaseTime += dt;
    this.updateCamera(dt);
    this.updatePhase(dt);
    this.updateSprays(dt);
    this.updateBalls(dt);
    this.updateBuckets(dt);
    this.updateFoam(dt);
    this.updateGolden(dt);
    // Boştaki memelerden ara sıra damla düşer: sahne hiç donmasın.
    if (Math.random() < dt * 2.5) {
      this.particles.spawn('drop', NOZZLES_X[Math.floor(Math.random() * NOZZLES_X.length)], GANTRY_Y + 42, {
        vy: 60, gravity: 1300, size: 4, maxLife: 0.7, color: 'rgba(190,230,255,0.9)',
      });
    }
    this.particles.update(dt);
    for (const l of this.labels) l.life -= dt;
    this.labels = this.labels.filter((l) => l.life > 0);

    // Islaklık yavaşça kurur.
    this.wetCtx.save();
    this.wetCtx.globalCompositeOperation = 'destination-out';
    this.wetCtx.fillStyle = `rgba(0,0,0,${clamp(dt * 0.45, 0, 1)})`;
    this.wetCtx.fillRect(0, 0, CAR_W, CAR_H);
    this.wetCtx.restore();

    this.measureTimer -= dt;
    if (this.measureTimer <= 0 && this.phase === 'washing') {
      this.measureTimer = 0.12;
      this.dirt.measure();
      this.cleanliness = this.measuredCleanliness();
    }
    if (this.sweep >= 0) {
      this.sweep += dt / 0.9;
      if (this.sweep > 1) this.sweep = this.phase === 'celebrating' && this.phaseTime < 1.4 ? 0 : -1;
    }
  }

  private measuredCleanliness(): number {
    if (this.dirt.dirtyRatio <= this.cleanThreshold) return 100;
    return Math.min(99, Math.floor((1 - this.dirt.dirtyRatio) * 100));
  }

  private updateCamera(dt: number): void {
    const c = this.camera;
    c.punch = approach(c.punch, 0, 4, dt);
    c.shake = approach(c.shake, 0, 7, dt);
    c.sx = rand(-1, 1) * c.shake;
    c.sy = rand(-1, 1) * c.shake;
    // Yavaş nefes alan yakınlaşma.
    c.zoom = 1.004 + Math.sin(this.time * 0.35) * 0.004 + c.punch;
  }

  /** Ekran sarsıntısı ve kısa yakınlaşma; üst üste binince bile sınırlı kalır (araba ekrandan taşmasın). */
  private shake(amount: number, punch: number): void {
    this.camera.shake = Math.min(20, Math.max(this.camera.shake, amount));
    this.camera.punch = Math.min(0.025, this.camera.punch + punch);
  }

  private updatePhase(dt: number): void {
    if (this.phase === 'celebrating') {
      if (Math.random() < 0.7) {
        const p = this.dirt.pointOnCar();
        const w = carToWorld(p.x, p.y, this.carOffset);
        this.particles.sparkles(w.x, w.y, 1, Math.random() < 0.7 ? '#ffffff' : COLORS.green, 4);
      }
      if (this.phaseTime > CELEBRATE_SECONDS) {
        this.phase = 'leaving';
        this.phaseTime = 0;
      }
    } else if (this.phase === 'leaving') {
      const t = this.phaseTime / LEAVE_SECONDS;
      const prev = this.carOffset;
      this.carOffset = easeInCubic(clamp(t, 0, 1)) * 1250;
      this.wheelAngle += (this.carOffset - prev) / 64;
      if (Math.random() < 0.6) this.particles.splash(CAR_X + this.carOffset + 100 * S, FLOOR_Y - 4, 0.4);
      if (t >= 1) {
        this.loadCar(this.onNeedNextCar());
        this.phase = 'entering';
        this.phaseTime = 0;
        this.carOffset = -1200;
      }
    } else if (this.phase === 'entering') {
      const t = clamp(this.phaseTime / ENTER_SECONDS, 0, 1);
      const prev = this.carOffset;
      this.carOffset = lerp(-1200, 0, easeOutCubic(t));
      this.wheelAngle += (this.carOffset - prev) / 64;
      if (t >= 1) {
        this.carOffset = 0;
        this.phase = 'washing';
        this.phaseTime = 0;
        this.shake(4, 0.01);
      }
    }
    void dt;
  }

  private nozzlePoint(s: Spray): Point {
    if (s.nozzle < 0 && this.art.washer) {
      const { image, nozzle } = this.art.washer;
      const k = WASHER_BOX.size / image.width;
      // Tabancanın ucu: elden hedefe doğru 24 px ileride.
      const hand = { x: WASHER_BOX.x + nozzle.x * k, y: washerTop(image) + nozzle.y * k };
      const a = Math.atan2(s.target.y - hand.y, s.target.x - hand.x);
      return { x: hand.x + Math.cos(a) * 24, y: hand.y + Math.sin(a) * 24 };
    }
    return { x: NOZZLES_X[Math.max(0, s.nozzle)], y: GANTRY_Y + 40 };
  }

  private updateSprays(dt: number): void {
    const strength = 1 - Math.pow(1 - 0.2, dt * 60);
    for (const s of this.sprays) {
      s.t += dt;
      const k = s.t / s.duration;
      // Hedef, kirli noktanın çevresinde sekiz çizer: silme izi doğal görünsün.
      const a = s.spin + k * Math.PI * 3;
      const lx = clamp(s.center.x + Math.cos(a) * 95, 20, CAR_W - 20);
      const ly = clamp(s.center.y + Math.sin(a * 2) * 42, 20, CAR_FLOOR - 70);
      s.target = carToWorld(lx, ly, this.carOffset);
      if (k > 0.06 && k < 0.94) {
        this.dirt.erase(lx, ly, 64, strength);
        paintSoft(this.wetCtx, lx, ly, 80, 0.5 * strength * 3);
        this.particles.splash(s.target.x, s.target.y, 0.6);
        if (Math.random() < 0.25) {
          this.particles.spawn('trickle', s.target.x + rand(-30, 30), s.target.y + rand(0, 20), {
            vy: rand(50, 110), size: rand(14, 30), maxLife: rand(0.8, 1.4), color: '200,235,255',
          });
        }
        if (Math.random() < 0.12) this.particles.sparkles(s.target.x, s.target.y, 1, '#ffffff', 50);
        // Işın boyunca dökülen damlalar.
        const n = this.nozzlePoint(s);
        const u = Math.random();
        this.particles.spawn('drop', lerp(n.x, s.target.x, u), lerp(n.y, s.target.y, u), {
          vx: rand(-60, 60), vy: rand(0, 120), gravity: 1400, size: rand(2, 4), maxLife: 0.5, color: 'rgba(200,235,255,0.9)',
        });
      }
    }
    this.sprays = this.sprays.filter((s) => s.t < s.duration);
  }

  private updateBalls(dt: number): void {
    for (const b of this.balls) {
      b.t += dt;
      if (b.t < 0) continue;
      const p = this.ballPos(b);
      if (Math.random() < 0.5) {
        this.particles.spawn('mud', p.x, p.y, { vx: rand(-40, 40), vy: rand(-20, 60), gravity: 900, size: rand(3, 6), maxLife: 0.4, color: '#5A3A1E' });
      }
      if (b.t >= b.duration) {
        const local = worldToCar(b.to.x, b.to.y, this.carOffset);
        this.dirt.splat(local.x, local.y, rand(40, 64));
        this.particles.burstMud(b.to.x, b.to.y, 1);
        this.shake(12, 0.012);
        this.sfx.splat();
        this.addLabel(b.user, b.to.x, b.to.y - 50, COLORS.red);
        this.measureTimer = 0;
      }
    }
    this.balls = this.balls.filter((b) => b.t < b.duration);
  }

  private ballPos(b: MudBall): Point {
    const k = clamp(b.t / b.duration, 0, 1);
    return {
      x: lerp(b.from.x, b.to.x, k),
      y: lerp(b.from.y, b.to.y, k) - Math.sin(k * Math.PI) * 220,
    };
  }

  private updateBuckets(dt: number): void {
    for (const b of this.buckets) {
      b.t += dt;
      if (!b.poured && b.t > 0.62) {
        b.poured = true;
        for (let i = 0; i < 7; i++) {
          const lx = clamp(worldToCar(b.x, 0, this.carOffset).x + rand(-300, 300), 60, CAR_W - 60);
          this.dirt.splat(lx, rand(50, 240), rand(70, 115));
        }
        this.particles.burstMud(b.x, CAR_Y + 110 * S, 2.2);
        this.particles.burstMud(b.x - 200, CAR_Y + 160 * S, 1.4);
        this.particles.burstMud(b.x + 200, CAR_Y + 160 * S, 1.4);
        this.shake(30, 0.05);
        this.sfx.splat(true);
        this.addLabel(b.user, b.x, CAR_Y + 20, COLORS.red);
        this.measureTimer = 0;
      }
      if (b.t > 0.5 && b.t < 0.75) {
        for (let i = 0; i < 6; i++) {
          this.particles.spawn('mud', b.x + rand(-40, 40), 830 + rand(-10, 10), {
            vx: rand(-80, 80), vy: rand(500, 900), gravity: 1500, size: rand(10, 20), maxLife: 0.5, color: '#5A3A1E',
          });
        }
      }
    }
    this.buckets = this.buckets.filter((b) => b.t < 1.3);
  }

  private updateFoam(dt: number): void {
    for (const f of this.falling) {
      f.vy += 300 * dt;
      f.y += f.vy * dt;
      f.x += Math.sin(this.time * 6 + f.r) * 20 * dt;
      if (f.y >= f.landY) {
        const local = worldToCar(f.x, f.landY, this.carOffset);
        const lx = local.x;
        const ly = local.y;
        const r = rand(24, 40);
        const bubbles: [number, number, number][] = [];
        for (let i = 0; i < 8; i++) bubbles.push([rand(-r, r) * 0.8, rand(-r, r) * 0.5, rand(r * 0.3, r * 0.6)]);
        this.patches.push({ x: lx, y: ly, r, life: rand(2.2, 3.2), maxLife: 3.2, bubbles });
      }
    }
    this.falling = this.falling.filter((f) => f.y < f.landY);

    const strength = 1 - Math.pow(1 - 0.03, dt * 60);
    for (const p of this.patches) {
      p.life -= dt;
      if (this.dirt.isOnCar(p.x, p.y + p.r * 0.6)) p.y += 14 * dt; // arabanın kenarına kadar yavaşça kayar
      if (this.canWash) this.dirt.erase(p.x, p.y, p.r * 1.4, strength);
      paintSoft(this.wetCtx, p.x, p.y, p.r * 1.6, 0.06);
      if (p.life <= 0) {
        for (let i = 0; i < 5; i++) {
          const w = carToWorld(p.x + rand(-p.r, p.r), p.y + rand(-p.r, p.r) * 0.5, this.carOffset);
          this.particles.spawn('bubble', w.x, w.y, {
            vx: rand(-30, 30), vy: rand(-90, -30), size: rand(4, 9), maxLife: rand(0.4, 0.9),
          });
        }
      }
    }
    this.patches = this.patches.filter((p) => p.life > 0);
  }

  private updateGolden(dt: number): void {
    const g = this.golden;
    if (!g) return;
    const before = g.t;
    g.t += dt;
    this.dirt.fadeAll(clamp(dt * 2.5 * (g.t + 0.2), 0, 1));
    paintSoft(this.wetCtx, rand(0, CAR_W), rand(0, CAR_H), 140, 0.4);
    for (let i = 0; i < 4; i++) {
      const p = this.dirt.pointOnCar();
      const w = carToWorld(p.x, p.y, this.carOffset);
      this.particles.sparkles(w.x, w.y, 1, COLORS.gold, 6);
    }
    for (const at of [0.25, 0.55, 0.85, 1.15, 1.45]) {
      if (before < at && g.t >= at) {
        this.particles.firework(rand(380, 1020), rand(560, 800), [COLORS.gold, '#ffffff', COLORS.green]);
        this.sfx.pop();
        this.shake(6, 0.012);
      }
    }
    this.measureTimer = 0;
    if (g.t > 1.0) {
      this.dirt.clear();
      this.cleanliness = 100;
    }
    if (g.t > 1.6) this.golden = null;
  }

  private addLabel(text: string, x: number, y: number, color: string): void {
    // Aynı kişinin etiketi zaten varsa yenisi açılmaz, süresi uzar.
    const same = this.labels.find((l) => l.text === text);
    if (same) {
      same.life = Math.max(same.life, same.maxLife * 0.8);
      return;
    }
    // Başka etiketle çakışıyorsa yukarı/aşağı kaydır.
    let ly = y;
    for (let i = 0; i < 6 && this.labels.some((l) => Math.abs(l.x - x) < 200 && Math.abs(l.y - ly) < 38); i++) {
      ly += i % 2 ? -40 * (i + 1) : 40 * (i + 1);
    }
    this.labels.push({ text, x, y: ly, life: 2, maxLife: 2, color });
    if (this.labels.length > 2) this.labels.shift();
  }

  // ---------------------------------------------------------------- çizim

  draw(ctx: Ctx, queue: readonly CarStyle[]): void {
    const c = this.camera;
    ctx.save();
    // Yakınlaşma merkezi arabanın ortası: kenarlar ekrandan taşmasın.
    ctx.translate(CAR_CENTER_X + c.sx, 1000 + c.sy);
    ctx.scale(c.zoom, c.zoom);
    ctx.translate(-CAR_CENTER_X, -1000);

    ctx.drawImage(this.background, -40, -40, STAGE_W + 80, STAGE_H + 80);
    this.drawLights(ctx);
    this.drawGoldenRays(ctx);

    const x = CAR_X + this.carOffset;
    const bob = this.phase === 'washing' ? Math.sin(this.time * 2.2) * 1.5 : Math.sin(this.time * 18) * 2;
    this.composeCar();
    this.drawReflection(ctx, x);
    // Temas gölgesi.
    const cw = CAR_W * S;
    const shadow = ctx.createRadialGradient(x + cw / 2, FLOOR_Y, 10, x + cw / 2, FLOOR_Y, cw * 0.5);
    shadow.addColorStop(0, 'rgba(0,0,0,0.55)');
    shadow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.translate(0, FLOOR_Y);
    ctx.scale(1, 0.07);
    ctx.translate(0, -FLOOR_Y);
    ctx.fillStyle = shadow;
    ctx.fillRect(x - 40, FLOOR_Y - cw / 2, cw + 80, cw);
    ctx.restore();

    ctx.drawImage(this.composite, x, CAR_Y + bob, cw, CAR_H * S);
    this.drawOwnerSign(ctx, x, CAR_Y + bob);
    this.drawFoam(ctx, x, CAR_Y + bob);

    this.drawSprays(ctx);
    this.drawBalls(ctx);
    this.drawBuckets(ctx);
    this.particles.draw(ctx);
    this.drawWasher(ctx);
    this.drawQueue(ctx, queue);
    this.drawSprayLabels(ctx);
    this.drawLabels(ctx);
    ctx.restore();
  }

  /** Gövde + kir + ıslak parlaklık + tekerlekler → tek tuval. */
  private composeCar(): void {
    const ctx = this.compositeCtx;
    ctx.clearRect(0, 0, CAR_W, CAR_H);
    ctx.drawImage(this.car.body, 0, 0);
    ctx.drawImage(this.dirt.canvas, 0, 0);

    // Islak parlaklık: yansıma dokusu × ıslaklık maskesi × araba şekli, ışık gibi eklenir.
    const s = this.scratchCtx;
    s.globalCompositeOperation = 'source-over';
    s.clearRect(0, 0, CAR_W, CAR_H);
    s.drawImage(this.reflectTexture, 0, 0);
    s.globalCompositeOperation = 'destination-in';
    s.drawImage(this.wet, 0, 0);
    s.drawImage(this.car.silhouette, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.75;
    ctx.drawImage(this.scratch, 0, 0);
    ctx.restore();

    // %100: çapraz ışık süpürmesi.
    if (this.sweep >= 0) {
      s.globalCompositeOperation = 'source-over';
      s.clearRect(0, 0, CAR_W, CAR_H);
      const cx = lerp(-300, CAR_W + 300, easeOutCubic(this.sweep));
      const g = s.createLinearGradient(cx - 160, 0, cx + 160, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.85)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      s.save();
      s.translate(cx, CAR_H / 2);
      s.transform(1, 0, -0.45, 1, 0, 0);
      s.translate(-cx, -CAR_H / 2);
      s.fillStyle = g;
      s.fillRect(cx - 160, -200, 320, CAR_H + 400);
      s.restore();
      s.globalCompositeOperation = 'destination-in';
      s.drawImage(this.car.silhouette, 0, 0);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(this.scratch, 0, 0);
      ctx.restore();
    }

    this.car.drawWheels(ctx, 0, 0, this.wheelAngle);
  }

  private drawReflection(ctx: Ctx, x: number): void {
    const m = this.mirrorCtx;
    const h = this.mirror.height;
    m.globalCompositeOperation = 'source-over';
    m.clearRect(0, 0, CAR_W, h);
    m.save();
    m.translate(0, CAR_FLOOR);
    m.scale(1, -1);
    m.drawImage(this.composite, 0, 0);
    m.restore();
    m.globalCompositeOperation = 'destination-in';
    const g = m.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(0,0,0,0.3)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    m.fillStyle = g;
    m.fillRect(0, 0, CAR_W, h);
    ctx.drawImage(this.mirror, x, FLOOR_Y + 2, CAR_W * S, this.mirror.height * S);
  }

  private drawLights(ctx: Ctx): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pulse = 0.06 + Math.sin(this.time * 1.3) * 0.015;
    const cone = ctx.createLinearGradient(0, BAY_TOP + 40, 0, FLOOR_Y);
    cone.addColorStop(0, `rgba(190,225,255,${pulse * 1.6})`);
    cone.addColorStop(1, 'rgba(190,225,255,0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(CAR_CENTER_X - 140, BAY_TOP + 40);
    ctx.lineTo(CAR_CENTER_X + 140, BAY_TOP + 40);
    ctx.lineTo(CAR_CENTER_X + 420, FLOOR_Y);
    ctx.lineTo(CAR_CENTER_X - 420, FLOOR_Y);
    ctx.closePath();
    ctx.fill();
    // Kutlamada yeşil, çamurda hafif kırmızı ortam ışığı.
    const mood = this.phase === 'celebrating' ? COLORS.green : null;
    if (mood) {
      const g = ctx.createRadialGradient(CAR_CENTER_X, 1000, 50, CAR_CENTER_X, 1000, 640);
      g.addColorStop(0, 'rgba(61,255,162,0.18)');
      g.addColorStop(1, 'rgba(61,255,162,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, BAY_TOP, STAGE_W, FLOOR_Y - BAY_TOP);
    }
    ctx.restore();
  }

  private drawGoldenRays(ctx: Ctx): void {
    if (!this.golden) return;
    const t = this.golden.t;
    const a = Math.sin(clamp(t / 1.6, 0, 1) * Math.PI);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) {
      const x = CAR_X + 20 + i * 108 + Math.sin(t * 3 + i) * 24;
      const g = ctx.createLinearGradient(x - 50, 0, x + 50, 0);
      g.addColorStop(0, 'rgba(255,201,77,0)');
      g.addColorStop(0.5, `rgba(255,214,120,${0.35 * a})`);
      g.addColorStop(1, 'rgba(255,201,77,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 50, BAY_TOP, 100, FLOOR_Y - BAY_TOP);
    }
    ctx.restore();
  }

  /** Işının eğrisi: memeden hedefe ikinci dereceden Bezier. Başta uç, memeden hedefe doğru uzar. */
  private beamCurve(s: Spray): { n: Point; ctrl: Point; end: Point } {
    const n = this.nozzlePoint(s);
    const t = s.target;
    const ctrl = s.nozzle < 0
      ? { x: lerp(n.x, t.x, 0.35), y: Math.min(n.y, t.y) - 200 } // hortum: yukarı kavis
      : { x: lerp(n.x, t.x, 0.2), y: lerp(n.y, t.y, 0.55) }; // tepe memesi: hafif kavis
    const reach = clamp(s.t / s.duration / 0.08, 0, 1);
    return { n, ctrl, end: { x: lerp(n.x, t.x, reach), y: lerp(n.y, t.y, reach) } };
  }

  private drawSprays(ctx: Ctx): void {
    for (const s of this.sprays) {
      const { n, ctrl, end } = this.beamCurve(s);
      const k = s.t / s.duration;
      const grow = clamp(k / 0.08, 0, 1) * clamp((1 - k) / 0.12, 0, 1);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const layers: [number, string][] = [
        [40, `rgba(90,170,255,${0.16 * grow})`],
        [20, `rgba(150,215,255,${0.4 * grow})`],
        [8, `rgba(235,250,255,${0.85 * grow})`],
      ];
      for (const [w, color] of layers) {
        ctx.beginPath();
        ctx.moveTo(n.x, n.y);
        ctx.quadraticCurveTo(ctrl.x, ctrl.y, end.x, end.y);
        ctx.lineWidth = w * (0.6 + 0.4 * grow);
        ctx.strokeStyle = color;
        ctx.stroke();
      }
      // Akış hissi: kesik çizgi ilerler.
      ctx.setLineDash([26, 22]);
      ctx.lineDashOffset = -this.time * 900;
      ctx.lineWidth = 4;
      ctx.strokeStyle = `rgba(255,255,255,${0.9 * grow})`;
      ctx.beginPath();
      ctx.moveTo(n.x, n.y);
      ctx.quadraticCurveTo(ctrl.x, ctrl.y, end.x, end.y);
      ctx.stroke();
      ctx.setLineDash([]);
      // Çarpma parlaması.
      const flash = ctx.createRadialGradient(end.x, end.y, 0, end.x, end.y, 90);
      flash.addColorStop(0, `rgba(220,245,255,${0.55 * grow})`);
      flash.addColorStop(1, 'rgba(220,245,255,0)');
      ctx.fillStyle = flash;
      ctx.fillRect(end.x - 90, end.y - 90, 180, 180);
      ctx.restore();
    }
  }

  /** Su ışınının yanında, ışını tutan izleyicinin adı (parçacıkların üstünde, okunur). */
  private drawSprayLabels(ctx: Ctx): void {
    // Çamur etiketlerinin yeri dolu sayılır; su etiketleri onlardan kaçar.
    const placed: { x: number; y: number; w: number }[] = this.labels.map((l) => ({ x: l.x, y: l.y, w: 220 }));
    // Aynı anda en çok 3 etiket (çamur en çok 2, su en az 1): araba etiketle kaplanmasın.
    const room = Math.max(1, 3 - this.labels.length);
    for (const s of [...this.sprays].sort((a, b) => a.t - b.t).slice(0, room)) {
      const { n, ctrl, end } = this.beamCurve(s);
      const k = s.t / s.duration;
      const labelAlpha = clamp(k / 0.1, 0, 1) * clamp((1 - k) / 0.2, 0, 1);
      const mid = { x: lerp(lerp(n.x, ctrl.x, 0.5), lerp(ctrl.x, end.x, 0.5), 0.5), y: lerp(lerp(n.y, ctrl.y, 0.5), lerp(ctrl.y, end.y, 0.5), 0.5) };
      const side = mid.x > STAGE_W - 220 ? -1 : 1;
      ctx.save();
      ctx.font = '600 22px Sora';
      const w = Math.min(ctx.measureText(s.user).width + 50, 260);
      ctx.restore();
      // Etiketler üst üste binmesin: çakışırsa aşağı kaydır.
      const lx = mid.x + side * (w / 2 + 22);
      let ly = mid.y - 10;
      for (let i = 0; i < 8 && placed.some((p) => Math.abs(p.x - lx) < (p.w + w) / 2 + 6 && Math.abs(p.y - ly) < 38); i++) ly += 40;
      placed.push({ x: lx, y: ly, w });
      drawPill(ctx, s.user, lx, ly, {
        size: 22, bg: 'rgba(8,52,84,0.9)', fg: '#FFFFFF', prefix: '●', prefixColor: '#7FD8FF', maxWidth: 240, alpha: labelAlpha,
      });
    }
  }

  private drawBalls(ctx: Ctx): void {
    for (const b of this.balls) {
      if (b.t < 0) continue;
      const p = this.ballPos(b);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(b.t * b.spin);
      const g = ctx.createRadialGradient(-8, -8, 2, 0, 0, 30);
      g.addColorStop(0, '#8A6038');
      g.addColorStop(0.6, '#5A3A1E');
      g.addColorStop(1, '#3A2410');
      ctx.fillStyle = g;
      ctx.beginPath();
      for (let i = 0; i <= 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r = 28 + Math.sin(i * 2.7) * 4;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#1F140A';
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawBuckets(ctx: Ctx): void {
    for (const b of this.buckets) {
      const dropIn = easeOutBack(clamp(b.t / 0.35, 0, 1));
      const fly = clamp((b.t - 0.8) / 0.5, 0, 1);
      const y = lerp(560, 820, dropIn) - easeInCubic(fly) * 700;
      const tilt = lerp(0, 2.1, easeOutCubic(clamp((b.t - 0.35) / 0.3, 0, 1)));
      ctx.save();
      ctx.translate(b.x, y);
      ctx.rotate(tilt);
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#111114';
      // Sap.
      ctx.beginPath();
      ctx.arc(0, -50, 70, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      // Gövde.
      const body = ctx.createLinearGradient(-75, 0, 75, 0);
      body.addColorStop(0, '#7C8494');
      body.addColorStop(0.4, '#D4D9E3');
      body.addColorStop(1, '#5D6472');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(-80, -55);
      ctx.lineTo(80, -55);
      ctx.lineTo(60, 65);
      ctx.lineTo(-60, 65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Ağız: çamur.
      ctx.fillStyle = '#5A3A1E';
      ctx.beginPath();
      ctx.ellipse(0, -55, 80, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawFoam(ctx: Ctx, x: number, y: number): void {
    for (const f of this.falling) drawBubble(ctx, f.x, f.y, f.r, 0.95);
    for (const p of this.patches) {
      const a = clamp(p.life / 0.5, 0, 1) * clamp((p.maxLife - p.life) / 0.15 + 0.3, 0, 1);
      for (const [bx, by, br] of p.bubbles) drawBubble(ctx, x + (p.x + bx) * S, y + (p.y + by) * S, br * S, a);
    }
  }

  private drawOwnerSign(ctx: Ctx, x: number, y: number): void {
    const owner = this.car.style.owner;
    if (!owner) return;
    drawPill(ctx, owner, x + (CAR_W * S) / 2, y - 4, {
      size: 26, prefix: 'SAHİBİ', prefixColor: COLORS.green, bg: 'rgba(13,13,15,0.9)', maxWidth: 520,
    });
  }

  private drawWasher(ctx: Ctx): void {
    const w = this.art.washer;
    if (!w) return;
    const size = WASHER_BOX.size;
    const k = size / w.image.width;
    const h = w.image.height * k;
    const top = washerTop(w.image);
    const n = { x: WASHER_BOX.x + w.nozzle.x * k, y: top + w.nozzle.y * k };
    const spray = this.sprays.find((s) => s.nozzle < 0);
    const busy = Boolean(spray);

    // Zemindeki gölge: karakter yerde dursun.
    const feetX = WASHER_BOX.x + size * 0.47;
    const sh = ctx.createRadialGradient(feetX, FLOOR_Y, 4, feetX, FLOOR_Y, size * 0.45);
    sh.addColorStop(0, 'rgba(0,0,0,0.6)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.translate(0, FLOOR_Y);
    ctx.scale(1, 0.12);
    ctx.translate(0, -FLOOR_Y);
    ctx.fillStyle = sh;
    ctx.fillRect(feetX - size * 0.45, FLOOR_Y - size * 0.45, size * 0.9, size * 0.9);
    ctx.restore();

    // Hortum: tabancadan karakterin arkasından yere iner.
    ctx.save();
    ctx.lineCap = 'round';
    for (const [width, color] of [[22, '#111114'], [14, '#1F7A55']] as const) {
      ctx.beginPath();
      ctx.moveTo(n.x - 20, n.y + 6);
      ctx.bezierCurveTo(n.x - 60, n.y + 120, n.x + 40, FLOOR_Y - 10, n.x - 140, FLOOR_Y - 8);
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    ctx.restore();

    // Karakter: püskürtürken hafifçe sallanır (ayakları yerde kalır).
    const squash = busy ? Math.sin(this.time * 14) * 0.02 : Math.sin(this.time * 2) * 0.008;
    const feetY = top + h * WASHER_BOX.feet;
    ctx.save();
    ctx.translate(WASHER_BOX.x + size / 2, feetY);
    ctx.scale(1 - squash, 1 + squash);
    ctx.drawImage(w.image, -size / 2, top - feetY, size, h);
    ctx.restore();

    // Tabanca: suyun çıktığı yer, hedefe döner.
    const angle = spray ? Math.atan2(spray.target.y - n.y, spray.target.x - n.x) : -0.5;
    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.rotate(angle);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#111114';
    ctx.fillStyle = '#3A3F4B';
    ctx.beginPath();
    ctx.roundRect(-46, -13, 62, 26, 8); // gövde
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-38, 6, 18, 30, 6); // kabza
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COLORS.green;
    ctx.beginPath();
    ctx.roundRect(10, -9, 12, 18, 4); // meme ucu
    ctx.fill();
    ctx.stroke();
    if (busy) {
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(22, 0, 0, 22, 0, 40);
      g.addColorStop(0, 'rgba(200,240,255,0.8)');
      g.addColorStop(1, 'rgba(200,240,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-18, -40, 80, 80);
    }
    ctx.restore();
  }

  private drawQueue(ctx: Ctx, queue: readonly CarStyle[]): void {
    const visible = queue.slice(0, QUEUE.max);
    const w = CAR_W * QUEUE.scale;
    // Boş yerler: kesik çizgili park yeri.
    for (let i = visible.length; i < QUEUE.max; i++) {
      const x = QUEUE.x + i * QUEUE.gap;
      ctx.save();
      ctx.setLineDash([8, 7]);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.roundRect(x, QUEUE.floorY - 46, w, 44, 12);
      ctx.stroke();
      ctx.font = '600 17px Sora';
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+ boş', x + w / 2, QUEUE.floorY - 24);
      ctx.restore();
    }
    visible.forEach((style, i) => {
      let art = this.queueArts.get(style.id);
      if (!art) {
        art = new CarArt(style);
        this.queueArts.set(style.id, art);
      }
      const x = QUEUE.x + i * QUEUE.gap + Math.sin(this.time * 3 + i) * 1.2;
      const y = QUEUE.floorY - CAR_FLOOR * QUEUE.scale;
      ctx.drawImage(art.body, x, y, w, CAR_H * QUEUE.scale);
      art.drawWheels(ctx, x, y, 0, QUEUE.scale);
      drawPill(ctx, style.owner ?? 'misafir', x + w / 2, y - 6, {
        size: 17, maxWidth: 160,
        bg: i === 0 ? 'rgba(61,255,162,0.92)' : 'rgba(255,255,255,0.12)',
        fg: i === 0 ? '#0D0D0F' : '#F4F4F6',
      });
    });
    // Artık kullanılmayan küçük çizimleri unut.
    const ids = new Set(visible.map((s) => s.id));
    for (const id of this.queueArts.keys()) if (!ids.has(id)) this.queueArts.delete(id);
  }

  private drawLabels(ctx: Ctx): void {
    for (const l of this.labels) {
      const k = 1 - l.life / l.maxLife;
      const alpha = clamp(k / 0.08, 0, 1) * clamp(l.life / 0.4, 0, 1);
      const pop = easeOutBack(clamp(k / 0.15, 0, 1));
      ctx.save();
      ctx.translate(l.x, l.y - k * 30);
      ctx.scale(pop, pop);
      drawPill(ctx, l.text, 0, 0, { size: 21, bg: 'rgba(60,20,20,0.85)', fg: '#FFD0D4', prefix: '●', prefixColor: l.color, alpha, maxWidth: 240 });
      ctx.restore();
    }
  }
}

/** Yıkayıcı görselinin üst kenarı (ayakları zemine basacak şekilde). */
function washerTop(image: HTMLCanvasElement): number {
  const h = image.height * (WASHER_BOX.size / image.width);
  return FLOOR_Y - WASHER_BOX.feet * h;
}

/** Islaklık maskesine yumuşak bir leke boyar. */
function paintSoft(ctx: Ctx, x: number, y: number, r: number, alpha: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(255,255,255,${clamp(alpha, 0, 1)})`);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Islak boyada görünen yansıma: omuzda parlak bant, çapraz parıltılar, gökyüzü tonu. */
function buildReflectTexture(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(CAR_W, CAR_H);
  const sky = ctx.createLinearGradient(0, 0, 0, CAR_H);
  sky.addColorStop(0, 'rgba(190,225,255,0.5)');
  sky.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  sky.addColorStop(0.5, 'rgba(120,160,200,0.15)');
  sky.addColorStop(0.75, 'rgba(255,255,255,0.35)');
  sky.addColorStop(1, 'rgba(80,110,150,0.1)');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, CAR_W, CAR_H);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (const x of [140, 420, 660]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 40, 0);
    ctx.lineTo(x - 80, CAR_H);
    ctx.lineTo(x - 120, CAR_H);
    ctx.closePath();
    ctx.fill();
  }
  return canvas;
}
