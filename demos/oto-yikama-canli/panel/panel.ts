/** Kontrol paneli: düğmeler köprüye komut yollar, köprü sahte olayı bütün sahnelere yayar. */
import type { PanelCommand } from '../shared/events';
import { Bridge, bridgeUrlFromQuery } from '../src/net/bridge';
import './panel.css';

const status = document.getElementById('status') as HTMLSpanElement;
const crowdState = document.getElementById('crowdState') as HTMLParagraphElement;

const bridge = new Bridge({
  url: bridgeUrlFromQuery(new URLSearchParams(location.search).get('kopru')),
  onStatus: (s) => {
    status.className = `status ${s ? 'on' : 'off'}`;
    status.textContent = s ? `bağlı · sağlayıcı: ${s.provider}${s.detail ? ` (${s.detail})` : ''}` : 'köprü bağlı değil';
    if (s) crowdState.textContent = s.crowd ? 'çalışıyor' : 'kapalı';
  },
});

for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-cmd]')) {
  button.addEventListener('click', () => bridge.send(JSON.parse(button.dataset.cmd ?? '{}') as PanelCommand));
}

document.getElementById('say')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = (document.getElementById('sayName') as HTMLInputElement).value.trim();
  const text = (document.getElementById('sayText') as HTMLInputElement).value.trim();
  if (text) bridge.send({ name: 'comment', text, userName: name || undefined });
});
