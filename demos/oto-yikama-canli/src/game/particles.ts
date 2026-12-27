/**
 * Basit parçacık sistemi: su damlası, köpük kabarcığı, parıltı, çamur parçası,
 * konfeti ve havai fişek. Hepsi dünya koordinatlarında.
 */
import { drawSparkle, rand, type Ctx } from '../render/draw';

export type ParticleKind = 'drop' | 'mist' | 'bubble' | 'spark' | 'mud' | 'confetti' | 'firework' | 'trickle';

export interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
  drag: number;
  rot: number;
  spin: number;
}

const MAX_PARTICLES = 2200;

export class Particles {
  private list: Particle[] = [];

  get count(): number {
    return this.list.length;
  }

  spawn(kind: ParticleKind, x: number, y: number, init: Partial<Particle> = {}): void {
    if (this.list.length >= MAX_PARTICLES) return;
    const life = init.maxLife ?? init.life ?? 1;
    this.list.push({
      kind, x, y,
      vx: 0, vy: 0,
      size: 6,
      color: '#fff',
      gravity: 0,
      drag: 0,
      rot: rand(0, Math.PI * 2),
      spin: 0,
      ...init,
      life,
      maxLife: life,
    });
  }

  /** Su sıçraması: damlalar + sis. */
  splash(x: number, y: number, power = 1): void {
    for (let i = 0; i < 5 * power; i++) {
      const a = rand(-Math.PI, 0);
      const s = rand(180, 520);
      this.spawn('drop', x, y, {
        vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.8,
        gravity: 1500, size: rand(3, 7), maxLife: rand(0.4, 0.8), color: 'rgba(190,230,255,0.95)',
      });
    }
    if (Math.random() < 0.6 * power) {
      this.spawn('mist', x + rand(-20, 20), y + rand(-20, 20), {
        vx: rand(-40, 40), vy: rand(-60, -10), size: rand(26, 46), maxLife: rand(0.5, 0.9), color: '255,255,255',
      });
    }
  }

  burstMud(x: number, y: number, power = 1): void {
    for (let i = 0; i < 14 * power; i++) {
      const a = rand(0, Math.PI * 2);
      const s = rand(150, 650) * power;
      this.spawn('mud', x, y, {
        vx: Math.cos(a) * s, vy: Math.sin(a) * s - 200,
        gravity: 1600, size: rand(5, 13) * Math.sqrt(power), maxLife: rand(0.5, 1.0),
        color: Math.random() < 0.5 ? '#6B4423' : '#4E321A', spin: rand(-8, 8),
      });
    }
  }

  sparkles(x: number, y: number, n: number, color: string, spread = 40): void {
    for (let i = 0; i < n; i++) {
      this.spawn('spark', x + rand(-spread, spread), y + rand(-spread, spread), {
        vx: rand(-30, 30), vy: rand(-80, -10), size: rand(10, 26), maxLife: rand(0.5, 1.1), color,
      });
    }
  }

  firework(x: number, y: number, colors: readonly string[]): void {
    const n = 46;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.05, 0.05);
      const s = rand(380, 620);
      this.spawn('firework', x, y, {
        vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        gravity: 420, drag: 1.6, size: rand(4, 7), maxLife: rand(1.0, 1.5),
        color: colors[i % colors.length],
      });
    }
    this.sparkles(x, y, 6, '#ffffff', 20);
  }

  confetti(x: number, y: number, n: number, colors: readonly string[]): void {
    for (let i = 0; i < n; i++) {
      this.spawn('confetti', x + rand(-60, 60), y, {
        vx: rand(-420, 420), vy: rand(-900, -350), gravity: 900, drag: 1.2,
        size: rand(10, 18), maxLife: rand(1.6, 2.6), color: colors[i % colors.length], spin: rand(-10, 10),
      });
    }
  }

  update(dt: number): void {
    const list = this.list;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) {
        list[i] = list[list.length - 1];
        list.pop();
        continue;
      }
      if (p.drag) {
        const k = Math.exp(-p.drag * dt);
        p.vx *= k;
        p.vy *= k;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
  }

  draw(ctx: Ctx): void {
    ctx.save();
    for (const p of this.list) {
      const t = p.life / p.maxLife; // 1 → 0
      switch (p.kind) {
        case 'drop': {
          const speed = Math.hypot(p.vx, p.vy);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.atan2(p.vy, p.vx));
          ctx.globalAlpha = Math.min(1, t * 2);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * (1 + speed / 600), p.size * 0.7, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          break;
        }
        case 'mist': {
          const r = p.size * (1.6 - t * 0.6);
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
          g.addColorStop(0, `rgba(${p.color},${0.22 * t})`);
          g.addColorStop(1, `rgba(${p.color},0)`);
          ctx.fillStyle = g;
          ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
          break;
        }
        case 'trickle': {
          // Boyadan aşağı süzülen su izi.
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const g = ctx.createLinearGradient(p.x, p.y - p.size, p.x, p.y);
          g.addColorStop(0, `rgba(${p.color},0)`);
          g.addColorStop(1, `rgba(${p.color},${0.55 * Math.min(1, t * 2)})`);
          ctx.strokeStyle = g;
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - p.size);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          ctx.restore();
          break;
        }
        case 'bubble':
          drawBubble(ctx, p.x, p.y, p.size, Math.min(1, t * 3));
          break;
        case 'spark': {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = Math.sin(t * Math.PI);
          drawSparkle(ctx, p.x, p.y, p.size * (0.6 + 0.4 * Math.sin(t * Math.PI)), p.color);
          ctx.restore();
          break;
        }
        case 'mud':
          ctx.globalAlpha = Math.min(1, t * 3);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size * 1.2, p.size, p.rot, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          break;
        case 'confetti':
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(1, Math.cos(p.rot * 1.7));
          ctx.globalAlpha = Math.min(1, t * 3);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          ctx.restore();
          break;
        case 'firework': {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = t;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
          ctx.stroke();
          ctx.restore();
          break;
        }
      }
    }
    ctx.restore();
  }
}

/** Parlak, yarı saydam köpük kabarcığı. */
export function drawBubble(ctx: Ctx, x: number, y: number, r: number, alpha: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, 'rgba(255,255,255,0.98)');
  g.addColorStop(0.7, 'rgba(235,245,255,0.92)');
  g.addColorStop(1, 'rgba(190,215,240,0.85)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,180,210,0.6)';
  ctx.lineWidth = Math.max(1, r * 0.08);
  ctx.stroke();
  ctx.restore();
}
