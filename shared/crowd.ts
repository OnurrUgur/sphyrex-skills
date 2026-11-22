/**
 * Kalabalık simülasyonu: gerçek bir yayına benzeyen sahte olay akışı üretir.
 * Çoğu olay yorum ve beğeni, ara sıra takip ve hediye, bazen hediye patlaması.
 * Hem köprü sunucusunda (mock) hem tarayıcıda (?demo=1) çalışır.
 */
import type { LiveEvent, LiveGift, LiveUser } from './events';
import { CHATTER, FAKE_NAMES } from './names';

/** Mock hediye kataloğu. Ad ve coin değerleri örnektir; eylem eşlemesi src/config/gifts.ts içindedir. */
export const MOCK_GIFTS = {
  rose: { name: 'Gül', coins: 1 },
  heart: { name: 'Parmak Kalp', coins: 5 },
  perfume: { name: 'Parfüm', coins: 20 },
  donut: { name: 'Donut', coins: 30 },
  confetti: { name: 'Konfeti', coins: 100 },
  galaxy: { name: 'Galaksi', coins: 1000 },
} as const;

type Emit = (event: LiveEvent) => void;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

/** Bazı izleyiciler daha aktif olsun diye ağırlıklı seçim (liderlik tablosu anlamlı olsun). */
export function randomUser(): LiveUser {
  const i = Math.floor(Math.pow(Math.random(), 1.8) * FAKE_NAMES.length);
  const name = FAKE_NAMES[i];
  return { id: `mock-${name}`, name };
}

export function makeEvent(fields: Omit<LiveEvent, 'at' | 'user'> & { user?: LiveUser }): LiveEvent {
  return { ...fields, user: fields.user ?? randomUser(), at: Date.now() };
}

export function giftEvent(gift: LiveGift, user = randomUser()): LiveEvent {
  return makeEvent({ type: 'gift', gift, user });
}

/** Tipik bir yayın anı: çoğu yorum ve beğeni, ara sıra takip ve hediye. */
export function randomEvent(): LiveEvent {
  const r = Math.random();
  if (r < 0.32) return makeEvent({ type: 'comment', text: pick(['yıka', 'yıka', 'YIKA', 'yıka!', 'yika']) });
  if (r < 0.44) return makeEvent({ type: 'comment', text: pick(CHATTER) });
  if (r < 0.76) return makeEvent({ type: 'like', count: randInt(3, 18) });
  if (r < 0.82) return makeEvent({ type: 'follow' });
  if (r < 0.84) return makeEvent({ type: 'share' });
  if (r < 0.955) return giftEvent({ ...pick([MOCK_GIFTS.rose, MOCK_GIFTS.rose, MOCK_GIFTS.heart]), count: pick([1, 1, 1, 3, 5]) });
  if (r < 0.994) return giftEvent({ ...pick([MOCK_GIFTS.perfume, MOCK_GIFTS.donut]), count: 1 });
  return giftEvent({ ...MOCK_GIFTS.confetti, count: 1 });
}

export class CrowdSimulator {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private nextBurstAt = 0;

  constructor(private readonly emit: Emit) {}

  get running(): boolean {
    return this.timer !== null;
  }

  start(): void {
    if (this.timer) return;
    this.nextBurstAt = Date.now() + rand(9_000, 14_000);
    this.schedule(200);
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private schedule(delay: number): void {
    this.timer = setTimeout(() => {
      this.tick();
      // Ortalama saniyede ~3 olay; aralar düzensiz (üstel dağılım).
      if (this.timer) this.schedule(Math.min(-Math.log(1 - Math.random()) * 330, 1500));
    }, delay);
  }

  private tick(): void {
    if (Date.now() > this.nextBurstAt) {
      this.giftBurst();
      this.nextBurstAt = Date.now() + rand(22_000, 38_000);
      return;
    }
    this.emit(randomEvent());
  }

  /** Birkaç kişi art arda hediye atar: kombo sayacını ve akışı canlandırır. */
  private giftBurst(): void {
    const n = randInt(7, 13);
    for (let i = 0; i < n; i++) {
      setTimeout(() => {
        const gift = Math.random() < 0.85 ? MOCK_GIFTS.rose : MOCK_GIFTS.perfume;
        this.emit(giftEvent({ ...gift, count: pick([1, 2, 3]) }));
      }, i * rand(180, 420));
    }
  }
}
