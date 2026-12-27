/**
 * Köprü sunucusu: olay sağlayıcısını (mock ya da tiktok) dinler, olayları WebSocket ile
 * bağlı bütün sahnelere ve panellere yayar. Panel buraya komut gönderir.
 *
 *   tsx server/index.ts --provider mock     (varsayılan)
 *   tsx server/index.ts --provider tiktok   (TIKTOK_USERNAME gerekir)
 *
 * Port: BRIDGE_PORT (varsayılan 5174). Yalnız 127.0.0.1'i dinler.
 *
 * Güvenlik: yalnız bu makinedeki sahne/panel sayfaları bağlanabilir (Origin kontrolü; başka bir sitenin
 * sekmesi köprüye bağlanıp sahte olay basamaz). Ek izinli adresler: BRIDGE_ORIGINS="http://localhost:8080,…".
 * Mesaj boyutu, istemci sayısı ve mesaj hızı sınırlı; komutlar şemaya göre doğrulanır.
 */
import { WebSocket, WebSocketServer } from 'ws';
import { normalizeLiveEvent, parseCommand, type BridgeMessage, type LiveEvent } from '../shared/events';
import { MockController } from './providers/mock';
import type { Provider } from './providers/types';

const PORT = Number(process.env.BRIDGE_PORT ?? 5174);
const providerArg = process.argv.indexOf('--provider');
const providerName = providerArg > -1 ? process.argv[providerArg + 1] : 'mock';

const log = (message: string) => console.log(`[köprü] ${message}`);

const VITE_PORTS = [5173, 4173]; // npm run dev, npm run preview
const ALLOWED_ORIGINS = new Set([
  ...VITE_PORTS.flatMap((p) => [`http://localhost:${p}`, `http://127.0.0.1:${p}`]),
  ...(process.env.BRIDGE_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean).flatMap((o) => {
    try {
      return [new URL(o).origin]; // "http://Localhost:8080/" → "http://localhost:8080"
    } catch {
      console.warn(`[köprü] BRIDGE_ORIGINS içinde geçersiz adres atlandı: ${o}`);
      return [];
    }
  }),
]);
const MAX_CLIENTS = 16;
const MAX_MESSAGES_PER_SECOND = 20;

const wss = new WebSocketServer({
  host: '127.0.0.1',
  port: PORT,
  maxPayload: 4096,
  verifyClient: ({ origin }: { origin?: string }) => {
    const ok = origin !== undefined && ALLOWED_ORIGINS.has(origin) && wss.clients.size < MAX_CLIENTS;
    if (!ok) log(`bağlantı reddedildi (origin: ${origin ?? 'yok'})`);
    return ok;
  },
});

function broadcast(message: BridgeMessage): void {
  const data = JSON.stringify(message);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) client.send(data);
  }
}

// Sağlayıcıdan gelen olay da sınırlanır (TikTok'tan dev sayı ya da uzun ad gelse bile).
const emit = (event: LiveEvent) => {
  const safe = normalizeLiveEvent(event);
  if (safe) broadcast({ kind: 'event', event: safe });
};

// Panel komutları her modda çalışır (TikTok modunda da sahneyi elle denemek için).
const mock = new MockController(emit);
let provider: Provider | null = null;
let detail = '';

const status = (): BridgeMessage => ({ kind: 'status', provider: providerName, crowd: mock.crowdRunning, detail });

wss.on('connection', (socket) => {
  log(`istemci bağlandı (toplam ${wss.clients.size})`);
  socket.send(JSON.stringify(status()));
  // Sınırı aşan ya da bozuk çerçeve: ws bağlantıyı kapatır; hata yakalanmazsa süreç düşer.
  socket.on('error', (err) => log(`istemci hatası: ${err.message}`));
  let windowStart = Date.now();
  let count = 0;
  socket.on('message', (raw) => {
    const now = Date.now();
    if (now - windowStart > 1000) {
      windowStart = now;
      count = 0;
    }
    if (++count > MAX_MESSAGES_PER_SECOND) return;
    try {
      const message = JSON.parse(String(raw)) as { kind?: unknown; command?: unknown } | null;
      if (message?.kind !== 'command') return;
      const command = parseCommand(message.command);
      if (!command) return;
      mock.handle(command);
      if (command.name === 'crowd') broadcast(status());
    } catch (err) {
      log(`mesaj işlenemedi: ${(err as Error).message}`);
    }
  });
});

wss.on('error', (err) => log(`sunucu hatası: ${err.message}`));

async function main(): Promise<void> {
  log(`ws://127.0.0.1:${PORT} dinleniyor · sağlayıcı: ${providerName}`);
  log(`izinli sayfalar: ${[...ALLOWED_ORIGINS].join(', ')}`);
  if (providerName === 'tiktok') {
    const username = process.env.TIKTOK_USERNAME?.replace(/^@/, '');
    if (!username) {
      detail = 'TIKTOK_USERNAME tanımlı değil';
      log(`${detail}. Örnek: TIKTOK_USERNAME=kullaniciadi npm run dev:tiktok`);
      return;
    }
    const { TikTokProvider } = await import('./providers/tiktok');
    provider = new TikTokProvider(username);
    try {
      await provider.start(emit, log);
      detail = `@${username}`;
    } catch (err) {
      detail = `bağlanamadı: ${(err as Error).message}`;
      log(detail);
    }
    broadcast(status());
  }
}

async function shutdown(): Promise<void> {
  mock.stop();
  await provider?.stop().catch(() => undefined);
  wss.close();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());

void main();
