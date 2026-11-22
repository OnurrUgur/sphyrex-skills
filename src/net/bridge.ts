/** Köprü sunucusuna WebSocket bağlantısı; kopunca kendiliğinden yeniden dener. */
import { normalizeLiveEvent, type BridgeMessage, type LiveEvent, type PanelCommand } from '../../shared/events';

export interface BridgeOptions {
  url: string;
  onEvent?: (event: LiveEvent) => void;
  onStatus?: (status: Extract<BridgeMessage, { kind: 'status' }> | null) => void;
}

export function defaultBridgeUrl(): string {
  return 'ws://127.0.0.1:5174';
}

/** ?kopru= yalnız bu makinedeki bir köprüyü gösterebilir (ws://localhost ya da ws://127.0.0.1). */
export function bridgeUrlFromQuery(value: string | null): string {
  if (!value) return defaultBridgeUrl();
  try {
    const url = new URL(value);
    if (url.protocol === 'ws:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')) return url.toString();
  } catch {
    /* geçersiz adres: varsayılana düş */
  }
  console.warn('[köprü] ?kopru= yalnız ws://localhost ya da ws://127.0.0.1 olabilir; varsayılan kullanılıyor');
  return defaultBridgeUrl();
}

export class Bridge {
  private socket: WebSocket | null = null;
  private retry = 1000;
  private closed = false;

  constructor(private readonly options: BridgeOptions) {
    this.connect();
  }

  send(command: PanelCommand): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ kind: 'command', command } satisfies BridgeMessage));
    }
  }

  close(): void {
    this.closed = true;
    this.socket?.close();
  }

  private connect(): void {
    const socket = new WebSocket(this.options.url);
    this.socket = socket;
    socket.onopen = () => {
      this.retry = 1000;
    };
    socket.onmessage = (msg) => {
      let data: BridgeMessage;
      try {
        data = JSON.parse(String(msg.data)) as BridgeMessage;
      } catch {
        return;
      }
      if (data?.kind === 'event') {
        const event = normalizeLiveEvent(data.event);
        if (event) this.options.onEvent?.(event);
      }
      else if (data?.kind === 'status') this.options.onStatus?.(data);
    };
    socket.onclose = () => {
      this.options.onStatus?.(null);
      if (this.closed) return;
      setTimeout(() => this.connect(), this.retry);
      this.retry = Math.min(this.retry * 1.6, 8000);
    };
  }
}
