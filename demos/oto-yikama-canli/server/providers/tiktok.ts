/**
 * TikTok LIVE sağlayıcısı (salt okunur). TEST EDİLMEDİ.
 *
 * - `tiktok-live-connector` (AGPL-3.0) projenin bağımlılığı değildir; kullanan elle kurar, yüklü değilse bu sağlayıcı açılmaz.
 * - Yalnız herkese açık bir yayını okur: oturum çerezi, sessionId ya da giriş bilgisi KULLANMAZ.
 * - Bağlantı için kütüphane üçüncü taraf bir imza servisine (Euler Stream) gider.
 * - TikTok kullanım şartları resmî olmayan erişime izin vermez; kullanmak kendi sorumluluğunuzdadır.
 *
 * Kullanıcı adı `TIKTOK_USERNAME` ortam değişkeninden okunur.
 */
import type { LiveEvent, LiveUser } from '../../shared/events';
import type { Provider } from './types';

/* Kütüphanenin mesaj tipleri sürümden sürüme değişebildiği için yalnız kullandığımız alanları
 * burada yapısal olarak tanımlıyoruz; hepsi isteğe bağlı. */
interface TikTokUser {
  userId?: string;
  id?: string;
  uniqueId?: string;
  displayId?: string;
  nickname?: string;
}
interface ChatMessage { user?: TikTokUser; content?: string; comment?: string }
interface LikeMessage { user?: TikTokUser; count?: number; likeCount?: number }
interface SocialMessage { user?: TikTokUser }
interface GiftMessage {
  user?: TikTokUser;
  giftId?: string | number;
  repeatCount?: number;
  repeatEnd?: number | boolean;
  gift?: { id?: string | number; name?: string; type?: number; diamondCount?: number };
  giftDetails?: { giftName?: string; giftType?: number; diamondCount?: number };
}

/** Seri (streak) hediyeleri: TikTok aynı seriyi artan `repeatCount` ile tekrar tekrar yollar,
 * seri bitince bir kez de `repeatEnd` ile yollar. Her kullanıcı+hediye için son görülen sayıyı
 * tutup yalnız ARTIŞI yayınlıyoruz; böylece hem anında tepki verilir hem toplam doğru kalır. */
export class GiftStreakCounter {
  private readonly seen = new Map<string, number>();
  private static readonly MAX = 2000; // bitmeyen seriler birikmesin

  /** Bu mesajla gelen yeni hediye adedini döndürür (0 olabilir). */
  delta(key: string, repeatCount: number, streakable: boolean, ended: boolean): number {
    const count = Math.max(1, repeatCount || 1);
    if (!streakable) return count;
    const before = this.seen.get(key) ?? 0;
    if (ended) this.seen.delete(key);
    else {
      if (!this.seen.has(key) && this.seen.size >= GiftStreakCounter.MAX) this.seen.delete(this.seen.keys().next().value as string);
      this.seen.set(key, Math.max(before, count));
    }
    return Math.max(0, count - before);
  }
}

/** Kütüphanenin kullandığımız kısmı (paket kurulu olmadan da tip kontrolü geçsin). */
interface Connection {
  on(event: string, listener: (data: never) => void): void;
  connect(): Promise<unknown>;
  disconnect(): Promise<void>;
}
interface ConnectorLib {
  TikTokLiveConnection: new (username: string, options: { processInitialData: boolean }) => Connection;
  WebcastEvent: Record<'CHAT' | 'LIKE' | 'FOLLOW' | 'SHARE' | 'GIFT', string>;
  ControlEvent: Record<'DISCONNECTED' | 'ERROR', string>;
}

function toUser(user: TikTokUser | undefined): LiveUser {
  const handle = user?.uniqueId || user?.displayId || 'izleyici';
  return {
    id: String(user?.userId ?? user?.id ?? handle),
    name: user?.nickname || handle,
  };
}

export class TikTokProvider implements Provider {
  readonly name = 'tiktok';
  private connection: { disconnect(): Promise<void> } | null = null;
  private readonly streaks = new GiftStreakCounter();

  constructor(private readonly username: string) {}

  async start(emit: (event: LiveEvent) => void, log: (message: string) => void): Promise<void> {
    let lib: ConnectorLib;
    try {
      // Paket depoya bağımlılık olarak girmez (AGPL-3.0); TikTok modunu kullanan elle kurar.
      const moduleName = 'tiktok-live-connector';
      lib = (await import(moduleName)) as ConnectorLib;
    } catch {
      throw new Error('tiktok-live-connector yüklü değil. `npm install tiktok-live-connector` ile kurun.');
    }
    const { TikTokLiveConnection, WebcastEvent, ControlEvent } = lib;

    // Oturum bilgisi verilmez: salt okunur, anonim bağlantı. Eski mesaj yığını işlenmez.
    const connection = new TikTokLiveConnection(this.username, { processInitialData: false });
    this.connection = connection;
    const now = () => Date.now();

    connection.on(WebcastEvent.CHAT, (raw: unknown) => {
      const data = raw as unknown as ChatMessage;
      emit({ type: 'comment', user: toUser(data.user), text: data.content ?? data.comment ?? '', at: now() });
    });

    connection.on(WebcastEvent.LIKE, (raw: unknown) => {
      const data = raw as unknown as LikeMessage;
      emit({ type: 'like', user: toUser(data.user), count: data.count ?? data.likeCount ?? 1, at: now() });
    });

    connection.on(WebcastEvent.FOLLOW, (raw: unknown) => {
      emit({ type: 'follow', user: toUser((raw as unknown as SocialMessage).user), at: now() });
    });

    connection.on(WebcastEvent.SHARE, (raw: unknown) => {
      emit({ type: 'share', user: toUser((raw as unknown as SocialMessage).user), at: now() });
    });

    connection.on(WebcastEvent.GIFT, (raw: unknown) => {
      const data = raw as unknown as GiftMessage;
      const user = toUser(data.user);
      const giftId = String(data.giftId ?? data.gift?.id ?? data.giftDetails?.giftName ?? 'hediye');
      const giftType = data.giftDetails?.giftType ?? data.gift?.type;
      const count = this.streaks.delta(
        `${user.id}:${giftId}`,
        data.repeatCount ?? 1,
        giftType === 1,
        Boolean(data.repeatEnd),
      );
      if (count === 0) return;
      emit({
        type: 'gift',
        user,
        gift: {
          name: data.giftDetails?.giftName ?? data.gift?.name ?? 'Hediye',
          coins: data.giftDetails?.diamondCount ?? data.gift?.diamondCount ?? 1,
          count,
        },
        at: now(),
      });
    });

    connection.on(ControlEvent.DISCONNECTED, () => log('TikTok bağlantısı kapandı.'));
    connection.on(ControlEvent.ERROR, (err: { message?: string } | undefined) => log(`TikTok hatası: ${String(err?.message ?? err)}`));

    log(`TikTok'a salt okunur bağlanılıyor: @${this.username}`);
    const state = await connection.connect();
    log(`Bağlandı. Oda: ${String((state as { roomId?: string }).roomId ?? '?')}`);
  }

  async stop(): Promise<void> {
    await this.connection?.disconnect();
    this.connection = null;
  }
}
