/**
 * Yayın arayüzü (DOM + CSS). Oyun durumunu gösterir; kural içermez.
 * Sayılar sayarak değişir, adlar kayarak girer, hediye bildirimleri sırayla gelir.
 */
import { approach, nameColor } from '../render/draw';
import './hud.css';

export type Tone = 'wash' | 'mud' | 'gold' | 'follow' | 'like' | 'plain';
export type AlertKind = 'mud' | 'bucket' | 'gold' | 'foam' | 'follow';
export type ShoutTone = 'green' | 'red' | 'gold' | 'white';

export interface LeaderRow { id: string; name: string; score: number }

interface AlertCard {
  kind: AlertKind;
  name: string;
  detail: string;
  action: string;
  seconds: number;
  /** Aynı kişinin aynı hediyesini birleştirmek için. */
  key?: string;
  count?: number;
}

const FEED_ROWS = 6;

/** Hedef değere yumuşakça sayan sayı. */
class Counter {
  private shown = 0;
  private target = 0;
  constructor(private readonly el: HTMLElement, private readonly format: (n: number) => string = (n) => String(n)) {
    el.textContent = format(0);
  }
  set(value: number): void {
    this.target = value;
  }
  update(dt: number): void {
    if (this.shown === this.target) return;
    this.shown = approach(this.shown, this.target, 9, dt);
    if (Math.abs(this.shown - this.target) < 0.5) this.shown = this.target;
    this.el.textContent = this.format(Math.round(this.shown));
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}

/** Adın ilk harfiyle renkli daire. Uzak profil resmi bilerek yüklenmez: yayıncının IP'si dış sunuculara gitmesin. */
function avatar(name: string): HTMLElement {
  const node = el('span', 'av');
  node.style.backgroundColor = nameColor(name);
  const letter = name.match(/[\p{L}\p{N}]/u)?.[0] ?? '?';
  node.textContent = letter.toLocaleUpperCase('tr');
  return node;
}

export class Hud {
  private readonly q = <T extends HTMLElement>(sel: string) => this.root.querySelector(sel) as T;
  private readonly clean: Counter;
  private readonly wash: Counter;
  private readonly mud: Counter;
  private cleanTarget = 0;
  private cleanShown = 0;
  private alertQueue: AlertCard[] = [];
  private alertTimer = 0;
  private current: HTMLElement | null = null;
  private shoutTimer = 0;
  private lastLeaders = '';

  constructor(private readonly root: HTMLElement) {
    root.innerHTML = TEMPLATE;
    this.clean = new Counter(this.q('#cleanValue'), (n) => `%${n}`);
    this.wash = new Counter(this.q('#washScore'));
    this.mud = new Counter(this.q('#mudScore'));
  }

  // ---------------------------------------------------------------- üst bölüm

  setClean(value: number): void {
    this.cleanTarget = value;
    this.clean.set(value);
  }

  setTeams(wash: number, mud: number): void {
    this.wash.set(wash);
    this.mud.set(mud);
    const total = wash + mud;
    this.q('#teamFill').style.width = `${total ? (wash / total) * 100 : 50}%`;
  }

  setTimer(seconds: number): void {
    const s = Math.max(0, Math.ceil(seconds));
    const timer = this.q('#timer');
    const text = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (timer.textContent !== text) timer.textContent = text;
    timer.classList.toggle('hurry', s <= 10);
  }

  setSponsor(name: string | null, detail = ''): void {
    const box = this.q('#sponsor');
    box.replaceChildren();
    if (!name) {
      box.className = 'glass sponsor empty';
      box.append(el('span', 'tag', 'SPONSOR'), el('span', '', 'yeri boş · 100+ coin ile altın yıkama'));
      return;
    }
    box.className = 'glass sponsor active';
    box.append(el('span', 'tag', '★ SPONSOR'), el('span', 'name', name), el('span', '', detail));
    void box.offsetWidth;
    box.classList.add('flash');
  }

  setQueue(count: number): void {
    const lbl = this.q('#queueCount');
    lbl.textContent = String(count);
  }

  setFoam(likes: number, perFoam: number): void {
    this.q('#foamText').textContent = `${likes}/${perFoam}`;
    this.q('#foamFill').style.width = `${(likes / perFoam) * 100}%`;
  }

  setCombo(count: number, visible: boolean): void {
    const box = this.q('#combo');
    if (!visible) {
      box.classList.remove('on');
      return;
    }
    const n = this.q('#comboN');
    const text = `x${count}`;
    if (n.textContent !== text) {
      n.textContent = text;
      box.classList.remove('bump');
      void box.offsetWidth;
      box.classList.add('bump');
    }
    box.classList.add('on');
  }

  // ---------------------------------------------------------------- akış ve liderler

  feed(name: string, text: string, tone: Tone, mergeKey?: string): void {
    const list = this.q('#stream');
    list.querySelector('.none')?.remove();
    const first = list.firstElementChild as HTMLElement | null;
    if (mergeKey && first?.dataset.key === mergeKey) {
      // Aynı kişinin art arda beğenileri tek satırda toplanır.
      const span = first.querySelector('span:last-child');
      if (span) span.textContent = text;
      return;
    }
    const row = el('li', 'enter');
    if (mergeKey) row.dataset.key = mergeKey;
    const body = el('div', 'body');
    body.append(el('b', '', name), el('span', tone === 'plain' ? '' : `t-${tone}`, text));
    row.append(avatar(name), body);
    list.prepend(row);
    while (list.children.length > FEED_ROWS) list.lastElementChild?.remove();
  }

  setLeaders(washers: LeaderRow[], mudders: LeaderRow[]): void {
    const key = JSON.stringify([washers, mudders]);
    if (key === this.lastLeaders) return;
    this.lastLeaders = key;
    this.fillBoard(this.q('#washBoard'), washers, 'henüz kimse yıkamadı');
    this.fillBoard(this.q('#mudBoard'), mudders, 'henüz çamur yok');
  }

  private fillBoard(list: HTMLElement, rows: LeaderRow[], emptyText: string): void {
    const before = new Set(Array.from(list.children).map((c) => (c as HTMLElement).dataset.id));
    list.replaceChildren();
    if (!rows.length) {
      list.append(el('li', 'none', emptyText));
      return;
    }
    rows.forEach((r, i) => {
      const li = el('li', before.has(r.id) ? '' : 'enter');
      li.dataset.id = r.id;
      li.append(el('span', 'rank', String(i + 1)), avatar(r.name), el('span', 'nm', r.name), el('span', 'pt', String(r.score)));
      list.append(li);
    });
  }

  // ---------------------------------------------------------------- bildirimler

  /** Büyük hediye/olay kartı. Sıra çok uzarsa küçük olanlar atlanır. */
  alert(card: AlertCard): void {
    const last = this.alertQueue[this.alertQueue.length - 1];
    if (card.key && last?.key === card.key) {
      last.count = (last.count ?? 1) + (card.count ?? 1);
      last.action = card.action.replace(/×\d+/, `×${last.count}`);
      return;
    }
    if (this.alertQueue.length >= 3) {
      const important = card.kind === 'gold' || card.kind === 'bucket';
      if (!important) return;
      this.alertQueue = this.alertQueue.filter((a) => a.kind === 'gold' || a.kind === 'bucket');
    }
    this.alertQueue.push(card);
  }

  shout(text: string, tone: ShoutTone, sub = '', seconds = 1.8): void {
    const box = this.q('#shout');
    const node = el('div', `shout ${tone}`);
    const big = el('div', 'big', text);
    // Uzun yazı ekrandan taşmasın (Anton dar bir yazı tipi: harf başına ~0,5 em).
    big.style.setProperty('--size', `${Math.min(170, Math.floor(1800 / text.length))}px`);
    node.append(big);
    if (sub) node.append(el('div', 'sub', sub));
    box.replaceChildren(node);
    this.root.classList.add('shouting');
    this.shoutTimer = seconds;
  }

  setSoundHint(visible: boolean): void {
    this.q('#soundHint').classList.toggle('hide', !visible);
  }

  get soundHint(): HTMLElement {
    return this.q('#soundHint');
  }

  // ---------------------------------------------------------------- kare

  update(dt: number): void {
    this.clean.update(dt);
    this.wash.update(dt);
    this.mud.update(dt);

    this.cleanShown = approach(this.cleanShown, this.cleanTarget, 8, dt);
    this.q('#cleanFill').style.width = `${this.cleanShown.toFixed(2)}%`;
    const value = this.q('#cleanValue');
    value.style.color = this.cleanTarget >= 100 ? 'var(--green)' : this.cleanTarget >= 90 ? '#B8FFD9' : this.cleanTarget < 30 ? '#FF8A95' : '#fff';
    this.q('.clean').classList.toggle('full', this.cleanTarget >= 100);

    // Hediye kartları sırayla.
    this.alertTimer -= dt;
    if (this.alertTimer <= 0) {
      if (this.current) {
        const old = this.current;
        old.classList.add('out');
        setTimeout(() => old.remove(), 350);
        this.current = null;
      }
      const next = this.alertQueue.shift();
      if (next) {
        this.current = this.renderAlert(next);
        this.q('#alerts').append(this.current);
        this.alertTimer = this.alertQueue.length > 1 ? next.seconds * 0.6 : next.seconds;
      }
    }

    if (this.shoutTimer > 0) {
      this.shoutTimer -= dt;
      if (this.shoutTimer <= 0) {
        const node = this.q('#shout').firstElementChild;
        node?.classList.add('out');
        this.root.classList.remove('shouting');
        setTimeout(() => node?.remove(), 400);
      }
    }

  }

  private renderAlert(card: AlertCard): HTMLElement {
    const node = el('div', `glass alert ${card.kind}`);
    const who = el('div', 'who');
    who.append(el('b', '', card.name), el('span', '', card.detail));
    node.append(avatar(card.name), who, el('div', 'act', card.action));
    return node;
  }
}

const TEMPLATE = /* html */ `
  <div class="title display"><span>OTO YIKAMA</span><span class="live"><i class="dot"></i>CANLI</span></div>
  <div id="sponsor" class="glass sponsor empty"></div>
  <div class="glass clean">
    <div class="row"><span class="label">TEMİZLİK</span><span class="value" id="cleanValue">%0</span></div>
    <div class="bar"><div class="fill" id="cleanFill"></div><div class="mark"></div></div>
  </div>
  <div class="glass teams">
    <div class="top">
      <div class="side wash"><b>YIKAYANLAR</b><span id="washScore">0</span></div>
      <div class="timer" id="timer">3:00</div>
      <div class="side mud"><span id="mudScore">0</span><b>ÇAMURCULAR</b></div>
    </div>
    <div class="tbar"><div class="tfill" id="teamFill"></div></div>
  </div>
  <div id="alerts"></div>
  <div id="combo"><span class="n" id="comboN">x0</span><span class="l">KOMBO</span></div>
  <div id="shout"></div>
  <div class="queuebar">
    <span class="lbl">SIRADAKİLER<em id="queueCount">0</em></span>
    <span class="foam">KÖPÜK <span class="meter"><i id="foamFill"></i></span><span id="foamText">0/30</span></span>
  </div>
  <div class="glass leaders">
    <div class="ptitle g"><i></i>EN ÇOK YIKAYAN</div>
    <ol class="board wash" id="washBoard"></ol>
    <div class="ptitle r"><i></i>EN ÇOK ÇAMUR ATAN</div>
    <ol class="board mud" id="mudBoard"></ol>
  </div>
  <div class="glass feed">
    <div class="ptitle w"><i></i>CANLI AKIŞ</div>
    <ul class="stream" id="stream"><li class="none">yorum bekleniyor…</li></ul>
  </div>
  <div class="glass howto">
    <span><em>yorum:</em><b class="g">yıka</b></span>
    <span><em>beğeni:</em><b class="b">köpük</b></span>
    <span><em>takip:</em><b class="c">sıraya gir</b></span>
    <span><em>gül:</em><b class="r">çamur at</b></span>
    <span><em>10+ coin:</em><b class="r">kova çamur</b></span>
    <span><em>100+ coin:</em><b class="y">altın yıkama</b></span>
  </div>
  <div id="soundHint" class="hide">ses için tıkla</div>
`;
