import type { LiveEvent } from '../../shared/events';

/** Bir olay kaynağı. Köprü, sağlayıcının ürettiği olayları bütün sahnelere yayar. */
export interface Provider {
  readonly name: string;
  start(emit: (event: LiveEvent) => void, log: (message: string) => void): Promise<void>;
  stop(): Promise<void>;
}
