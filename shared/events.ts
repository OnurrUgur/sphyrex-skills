/**
 * Ortak olay şeması. Sağlayıcı (mock ya da TikTok) ne olursa olsun sahneye
 * bu biçimde ulaşır. Sahne yalnız bu tipi tanır.
 */
export type LiveEventType = 'comment' | 'like' | 'follow' | 'share' | 'gift';

export interface LiveUser {
  id: string;
  name: string;
}

export interface LiveGift {
  name: string;
  /** Tek bir hediyenin coin değeri. */
  coins: number;
  /** Bu olayda kaç adet geldi (seri hediyelerde artış miktarı). */
  count: number;
}

export interface LiveEvent {
  type: LiveEventType;
  user: LiveUser;
  /** Yorum metni (type === 'comment'). */
  text?: string;
  gift?: LiveGift;
  /** Beğeni sayısı (type === 'like'). TikTok beğenileri toplu gönderir; yoksa 1 sayılır. */
  count?: number;
  /** Olayın zamanı, ms (Date.now()). */
  at: number;
}

/** Köprü ile sahne/panel arasındaki mesajlar. */
export type BridgeMessage =
  | { kind: 'event'; event: LiveEvent }
  | { kind: 'status'; provider: string; crowd: boolean; detail?: string }
  | { kind: 'command'; command: PanelCommand };

/** Kontrol panelinin köprüye gönderdiği komutlar (yalnız mock olay üretir). */
export type PanelCommand =
  | { name: 'comment'; text: string; userName?: string }
  | { name: 'likes'; count: number }
  | { name: 'follow' }
  | { name: 'share' }
  | { name: 'gift'; giftName: string; coins: number; count: number }
  | { name: 'crowd'; on: boolean };

/** Dış girdinin üst sınırları: köprü ve sahne aynı sınırları uygular (dev sayı sahneyi dondurmasın). */
export const LIMITS = { name: 40, text: 200, giftName: 40, likes: 1000, coins: 50000, giftCount: 100 } as const;

const str = (v: unknown, max: number): string | undefined =>
  typeof v === 'string' ? v.slice(0, max) : undefined;
const int = (v: unknown, min: number, max: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : undefined;

const EVENT_TYPES: readonly LiveEventType[] = ['comment', 'like', 'follow', 'share', 'gift'];

/** Köprüden gelen olayı doğrular ve sınırlar; geçersizse null. Uzak avatar adresi alınmaz. */
export function normalizeLiveEvent(value: unknown): LiveEvent | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  const type = EVENT_TYPES.find((t) => t === v.type);
  const u = v.user as Record<string, unknown> | null | undefined;
  const name = str(u?.name, LIMITS.name);
  if (!type || !name) return null;
  const event: LiveEvent = {
    type,
    user: { id: str(u?.id, 80) ?? name, name },
    at: int(v.at, 0, Number.MAX_SAFE_INTEGER) ?? Date.now(),
  };
  const text = str(v.text, LIMITS.text);
  if (text !== undefined) event.text = text;
  const count = int(v.count, 1, LIMITS.likes);
  if (count !== undefined) event.count = count;
  if (type === 'gift') {
    const g = v.gift as Record<string, unknown> | null | undefined;
    const giftName = str(g?.name, LIMITS.giftName);
    const coins = int(g?.coins, 0, LIMITS.coins);
    if (!giftName || coins === undefined) return null;
    event.gift = { name: giftName, coins, count: int(g?.count, 1, LIMITS.giftCount) ?? 1 };
  }
  return event;
}

/** Panelden gelen komutu doğrular ve sınırlar; geçersizse null. */
export function parseCommand(value: unknown): PanelCommand | null {
  if (typeof value !== 'object' || value === null) return null;
  const c = value as Record<string, unknown>;
  switch (c.name) {
    case 'comment': {
      const text = str(c.text, LIMITS.text);
      if (!text) return null;
      const userName = str(c.userName, LIMITS.name);
      return userName ? { name: 'comment', text, userName } : { name: 'comment', text };
    }
    case 'likes':
      return { name: 'likes', count: int(c.count, 1, LIMITS.likes) ?? 1 };
    case 'follow':
    case 'share':
      return { name: c.name };
    case 'gift': {
      const giftName = str(c.giftName, LIMITS.giftName);
      const coins = int(c.coins, 0, LIMITS.coins);
      if (!giftName || coins === undefined) return null;
      return { name: 'gift', giftName, coins, count: int(c.count, 1, LIMITS.giftCount) ?? 1 };
    }
    case 'crowd':
      return { name: 'crowd', on: c.on === true };
    default:
      return null;
  }
}
