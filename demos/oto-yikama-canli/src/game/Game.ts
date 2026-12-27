/**
 * Oyun kuralları: canlı yayın olaylarını sahnedeki eylemlere, puanlara ve arayüze çevirir.
 * Her mekanik bir psikoloji ilkesini göstermek için var (README'deki tablo).
 */
import type { LiveEvent } from '../../shared/events';
import type { Sfx } from '../audio/sfx';
import { GAME } from '../config/game';
import { actionForGift, GIFT_CONFIG } from '../config/gifts';
import type { Hud, LeaderRow } from '../hud/Hud';
import { randomCarStyle, type CarStyle } from './Car';
import type { WashScene } from './WashScene';

interface Player { id: string; name: string; wash: number; mud: number }

/** Bellek sınırları: uzun bir canlı yayında listeler sınırsız büyümesin. */
const MAX_PLAYERS = 5000;
const MAX_QUEUE = 50;

export class Game {
  private readonly players = new Map<string, Player>();
  private readonly queue: CarStyle[] = [];
  private teams = { wash: 0, mud: 0 };
  private roundLeft = GAME.roundSeconds;
  private likesTowardFoam = 0;
  private sponsor: { name: string; coins: number } | null = null;
  private combo = { count: 0, lastAt: -Infinity };
  private now = 0;
  private washedCars = 0;

  constructor(
    private readonly scene: WashScene,
    private readonly hud: Hud,
    private readonly sfx: Sfx,
    private readonly carImages: readonly HTMLImageElement[],
  ) {
    scene.cleanThreshold = GAME.cleanThreshold;
    scene.onNeedNextCar = () => {
      const next = this.queue.shift() ?? randomCarStyle(null, carImages);
      this.hud.setQueue(this.queue.length);
      return next;
    };
    hud.setSponsor(null);
    hud.setFoam(0, GAME.likesPerFoam);
    hud.setQueue(0);
    hud.setLeaders([], []);
  }

  start(instant: boolean): void {
    this.scene.start(randomCarStyle(null, this.carImages), instant);
  }

  get queueView(): readonly CarStyle[] {
    return this.queue;
  }

  /**
   * Bir olayı işler. quiet = true: yalnız sayılar, akış ve sıra güncellenir;
   * sahnede efekt oynatılmaz (ekran görüntüsü için geçmişi doldururken).
   */
  handle(event: LiveEvent, quiet = false): void {
    const user = event.user;
    const name = user.name;
    const player = this.player(user.id, name);

    switch (event.type) {
      case 'comment': {
        const text = (event.text ?? '').trim();
        if (isWashCommand(text)) {
          // 1) Ücretsiz katılım: yorum yazan herkes su ışını tutar.
          player.wash += GAME.points.wash;
          this.teams.wash += GAME.points.wash;
          if (!quiet) this.scene.spray(name);
          this.hud.feed(name, '"yıka" dedi · su ışını', 'wash');
        } else if (text) {
          this.hud.feed(name, text, 'plain');
        }
        break;
      }

      case 'like': {
        // 2) Anında geri bildirim: her N beğenide köpük yağmuru.
        const n = Math.max(1, event.count ?? 1);
        this.likesTowardFoam += n;
        this.hud.feed(name, `${n} beğeni`, 'like', `like-${user.id}`);
        while (this.likesTowardFoam >= GAME.likesPerFoam) {
          this.likesTowardFoam -= GAME.likesPerFoam;
          this.teams.wash += GAME.points.foam;
          if (!quiet) {
            this.scene.foamRain();
            this.hud.alert({ kind: 'foam', name, detail: `${GAME.likesPerFoam} beğeni doldu`, action: 'KÖPÜK YAĞMURU!', seconds: 1.4 });
          }
        }
        this.hud.setFoam(this.likesTowardFoam, GAME.likesPerFoam);
        break;
      }

      case 'follow': {
        // 3) Beklenti: takip edenin arabası sıraya girer, üstünde adı yazar.
        if (this.queue.length < MAX_QUEUE && !this.queue.some((c) => c.owner === name)) {
          this.queue.push(randomCarStyle(name, this.carImages));
          this.hud.setQueue(this.queue.length);
        }
        this.hud.feed(name, `takip etti · ${this.queue.length}. sırada`, 'follow');
        if (!quiet) this.hud.alert({ kind: 'follow', name, detail: 'takip etti', action: 'SIRAYA GİRDİ', seconds: 1.3 });
        break;
      }

      case 'share':
        this.hud.feed(name, 'yayını paylaştı', 'follow');
        break;

      case 'gift':
        this.handleGift(event, player, quiet);
        break;
    }
    this.refreshScores();
  }

  private handleGift(event: LiveEvent, player: Player, quiet: boolean): void {
    const gift = event.gift;
    if (!gift) return;
    const name = event.user.name;
    const count = Math.max(1, gift.count);
    const total = gift.coins * count;
    const action = actionForGift(gift.name, gift.coins);
    const label = count > 1 ? `${gift.name} ×${count}` : gift.name;

    // 8) Kombo: art arda gelen hediyeler sayılır.
    if (this.now - this.combo.lastAt > GAME.comboWindowMs / 1000) this.combo.count = 0;
    this.combo.count += count;
    this.combo.lastAt = this.now;

    if (action === 'mud-ball') {
      // 4) Görünürlük + şakacı sabotaj: çamur topu, lekenin yanında atanın adı.
      player.mud += total;
      this.teams.mud += total;
      this.hud.feed(name, `${label} · çamur topu`, 'mud');
      if (quiet) return;
      const balls = Math.min(count, GIFT_CONFIG.maxBallsPerEvent);
      for (let i = 0; i < balls; i++) this.scene.mudBall(name, i * 0.13);
      this.hud.alert({
        kind: 'mud', name, detail: label, action: count > 1 ? `ÇAMUR ×${count}` : 'ÇAMUR!', seconds: 1.3,
        key: `${event.user.id}:${gift.name}`, count,
      });
    } else if (action === 'mud-bucket') {
      // 5) Zeigarnik: bitmek üzereyken bozulan iş akılda kalır.
      player.mud += total;
      this.teams.mud += total;
      this.hud.feed(name, `${label} · KOVA ÇAMUR`, 'mud');
      if (quiet) return;
      const almost = this.scene.canWash && this.scene.cleanliness >= GAME.almostThreshold;
      this.scene.mudBucket(name);
      this.hud.alert({ kind: 'bucket', name, detail: label, action: 'KOVA ÇAMUR!', seconds: 2 });
      if (almost) {
        setTimeout(() => {
          this.hud.shout('AZ KALMIŞTI!', 'red', `${name} kova çamur attı`, 2);
          this.sfx.alarm();
        }, 650);
      }
    } else {
      // 6) Statü: altın yıkama, gönderen sponsor olur (biri geçene kadar).
      player.wash += total;
      this.teams.wash += total;
      this.hud.feed(name, `${label} · ALTIN YIKAMA`, 'gold');
      if (!this.sponsor || total >= this.sponsor.coins) {
        this.sponsor = { name, coins: total };
        this.hud.setSponsor(name, `${total} coin`);
      }
      if (quiet) return;
      this.scene.goldenWash();
      this.hud.alert({ kind: 'gold', name, detail: label, action: 'ALTIN YIKAMA!', seconds: 2.6 });
      this.hud.shout('ALTIN YIKAMA', 'gold', `yeni sponsor: ${name}`, 2.2);
    }
  }

  update(dt: number): void {
    this.now += dt;
    this.scene.update(dt);

    // %100 → kutlama, sonra sıradaki araba.
    if (this.scene.phase === 'washing' && this.scene.cleanliness >= 100) {
      this.scene.celebrate();
      this.washedCars++;
      const owner = this.scene.currentCar.owner;
      this.hud.shout('PIRIL PIRIL!', 'green', owner ? `${owner} · araba teslim` : `bugün ${this.washedCars}. araba`, 2.2);
    }
    this.hud.setClean(this.scene.cleanliness);

    // 7) Rekabet: 3 dakikalık takım turları.
    this.roundLeft -= dt;
    if (this.roundLeft <= 0) this.endRound();
    this.hud.setTimer(this.roundLeft);

    const comboOn = this.combo.count >= GAME.comboMin && this.now - this.combo.lastAt < GAME.comboWindowMs / 1000;
    this.hud.setCombo(this.combo.count, comboOn);
    this.hud.update(dt);
  }

  private endRound(): void {
    const { wash, mud } = this.teams;
    const winner = wash === mud ? 'BERABERE' : wash > mud ? 'YIKAYANLAR KAZANDI' : 'ÇAMURCULAR KAZANDI';
    this.hud.shout('TUR BİTTİ', 'white', `${winner} · ${wash}–${mud}`, 3.5);
    this.sfx.chime(wash >= mud);
    this.teams = { wash: 0, mud: 0 };
    this.roundLeft = GAME.roundSeconds;
    this.refreshScores();
  }

  private refreshScores(): void {
    this.hud.setTeams(this.teams.wash, this.teams.mud);
    // 9) Liderlik tablosu: ilk 3.
    const all = [...this.players.values()];
    const top = (key: 'wash' | 'mud'): LeaderRow[] =>
      all.filter((p) => p[key] > 0).sort((a, b) => b[key] - a[key]).slice(0, 3).map((p) => ({ id: p.id, name: p.name, score: p[key] }));
    this.hud.setLeaders(top('wash'), top('mud'));
  }

  private player(id: string, name: string): Player {
    let p = this.players.get(id);
    if (!p) {
      // Uzun yayında liste sınırsız büyümesin: sınırda en eski oyuncu çıkar.
      if (this.players.size >= MAX_PLAYERS) this.players.delete(this.players.keys().next().value as string);
      p = { id, name, wash: 0, mud: 0 };
      this.players.set(id, p);
    }
    p.name = name;
    return p;
  }
}

function isWashCommand(text: string): boolean {
  const norm = text.toLocaleLowerCase('tr').replace(/ı/g, 'i');
  return GAME.washWords.some((w) => norm.startsWith(w.toLocaleLowerCase('tr').replace(/ı/g, 'i')));
}
