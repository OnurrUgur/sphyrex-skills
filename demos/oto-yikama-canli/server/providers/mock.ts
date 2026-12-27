/**
 * Mock sağlayıcı: kontrol panelinden gelen komutları ve kalabalık simülasyonunu
 * ortak olay şemasına çevirir. İnternete bağlanmaz.
 */
import type { LiveEvent, PanelCommand } from '../../shared/events';
import { CrowdSimulator, giftEvent, makeEvent, randomUser } from '../../shared/crowd';

export class MockController {
  private readonly crowd: CrowdSimulator;

  constructor(private readonly emit: (event: LiveEvent) => void) {
    this.crowd = new CrowdSimulator(emit);
  }

  get crowdRunning(): boolean {
    return this.crowd.running;
  }

  handle(command: PanelCommand): void {
    switch (command.name) {
      case 'comment': {
        const user = command.userName ? { id: `panel-${command.userName}`, name: command.userName } : randomUser();
        this.emit(makeEvent({ type: 'comment', text: command.text, user }));
        break;
      }
      case 'likes':
        this.emit(makeEvent({ type: 'like', count: command.count }));
        break;
      case 'follow':
        this.emit(makeEvent({ type: 'follow' }));
        break;
      case 'share':
        this.emit(makeEvent({ type: 'share' }));
        break;
      case 'gift':
        this.emit(giftEvent({ name: command.giftName, coins: command.coins, count: command.count }));
        break;
      case 'crowd':
        if (command.on) this.crowd.start();
        else this.crowd.stop();
        break;
    }
  }

  stop(): void {
    this.crowd.stop();
  }
}
