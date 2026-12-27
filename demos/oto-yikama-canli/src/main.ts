/**
 * Sahne girişi: http://localhost:5173/
 *
 * Sorgu parametreleri:
 *   ?demo=1            Tarayıcının kendi sahte kalabalığını başlatır (köprü gerekmez).
 *   ?durum=bos|camurlu|kutlama|azkaldi   Ekran görüntüsü/çekim için hazır an (geçmiş doldurulur).
 *   ?ses=0             Sesi kapatır.
 *   ?sanat=0           public/sanat görsellerini kullanmaz (kodla çizilen yer tutucular).
 *   ?kopru=ws://...    Köprü adresi, yalnız localhost/127.0.0.1 (varsayılan ws://127.0.0.1:5174); ?kopru=0 bağlanmaz.
 */
import { CrowdSimulator, giftEvent, makeEvent, MOCK_GIFTS, randomEvent, randomUser } from '../shared/crowd';
import type { LiveEvent } from '../shared/events';
import { Sfx } from './audio/sfx';
import { loadArt } from './game/artLoader';
import { Game } from './game/Game';
import { STAGE_H, STAGE_W } from './game/layout';
import { WashScene } from './game/WashScene';
import { Hud } from './hud/Hud';
import { Bridge, bridgeUrlFromQuery } from './net/bridge';

const params = new URLSearchParams(location.search);
const preset = params.get('durum');

async function boot(): Promise<void> {
  const stage = document.getElementById('stage') as HTMLDivElement;
  const canvas = document.getElementById('scene') as HTMLCanvasElement;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D desteklenmiyor');
  fitStage(stage);
  window.addEventListener('resize', () => fitStage(stage));

  await Promise.all([document.fonts.load('600 30px Sora'), document.fonts.load('40px Anton')]).catch(() => undefined);
  const art = await loadArt(params.get('sanat') !== '0');

  const sfx = new Sfx(params.get('ses') !== '0');
  const hud = new Hud(document.getElementById('hud') as HTMLDivElement);
  const scene = new WashScene(art, sfx);
  const game = new Game(scene, hud, sfx, art.cars);
  game.start(preset !== null);

  // Ses: OBS'te kendiliğinden açılır; tarayıcıda ilk tıklamayı bekler.
  const unlock = async () => hud.setSoundHint(!(await sfx.unlock()) && params.get('ses') !== '0');
  void unlock();
  setTimeout(() => hud.setSoundHint(false), 8000);
  window.addEventListener('pointerdown', () => void unlock());

  const handle = (event: LiveEvent) => game.handle(event);
  if (params.get('kopru') !== '0') new Bridge({ url: bridgeUrlFromQuery(params.get('kopru')), onEvent: handle });
  if (params.get('demo') === '1') new CrowdSimulator(handle).start();
  if (preset) runPreset(preset, game, scene);

  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    game.update(dt);
    ctx.clearRect(0, 0, STAGE_W, STAGE_H);
    scene.draw(ctx, game.queueView);
    nextFrame(frame);
  };
  nextFrame(frame);
}

/**
 * Normalde requestAnimationFrame. Hazır anlarda (?durum=) zamanlayıcı kullanılır:
 * headless Chrome'un sanal zamanı (--virtual-time-budget) zamanlayıcıları ilerletir, rAF'ı ilerletmez.
 */
const nextFrame = (fn: (now: number) => void) =>
  preset ? void setTimeout(() => fn(performance.now()), 1000 / 60) : void requestAnimationFrame(fn);

/** 1080x1920 sahneyi pencereye sığdırır (OBS'te 1080x1920 verilirse birebir). */
function fitStage(stage: HTMLElement): void {
  const scale = Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
  stage.style.transform = `scale(${scale})`;
  stage.style.left = `${(window.innerWidth - STAGE_W * scale) / 2}px`;
  stage.style.top = `${(window.innerHeight - STAGE_H * scale) / 2}px`;
}

/** Ekran görüntüsü anları: akış, liderler ve sıra dolu başlasın. */
function runPreset(name: string, game: Game, scene: WashScene): void {
  if (name === 'bos') return;
  for (let i = 0; i < 70; i++) {
    const event = randomEvent();
    // Geçmişte sponsor olmasın; sponsoru kutlama anı belirlesin.
    if (event.gift && event.gift.coins >= 100) continue;
    game.handle(event, true);
  }
  const later = (ms: number, event: LiveEvent) => setTimeout(() => game.handle(event), ms);
  if (name === 'camurlu') {
    later(200, makeEvent({ type: 'comment', text: 'yıka' }));
    later(300, giftEvent({ ...MOCK_GIFTS.rose, count: 3 }, { id: 'mock-camur_ninja', name: 'camur_ninja' }));
    later(500, giftEvent({ ...MOCK_GIFTS.rose, count: 2 }, randomUser()));
    later(700, giftEvent({ ...MOCK_GIFTS.rose, count: 4 }, randomUser()));
    later(900, giftEvent({ ...MOCK_GIFTS.donut, count: 1 }, { id: 'mock-lahmacun_lord', name: 'lahmacun_lord' }));
    later(1100, makeEvent({ type: 'comment', text: 'yıka' }));
    later(1300, makeEvent({ type: 'comment', text: 'yıka' }));
  }
  if (name === 'azkaldi') {
    // Herkes yıkar; temizlik %90'ı geçince biri kova çamur atar.
    const wash = setInterval(() => game.handle(makeEvent({ type: 'comment', text: 'yıka' })), 140);
    const watch = setInterval(() => {
      if (scene.cleanliness < 90 || !scene.canWash) return;
      clearInterval(wash);
      clearInterval(watch);
      game.handle(giftEvent({ ...MOCK_GIFTS.donut, count: 1 }, { id: 'mock-camur_ninja', name: 'camur_ninja' }));
    }, 50);
  }
  if (name === 'kutlama') {
    later(300, giftEvent({ ...MOCK_GIFTS.galaxy, count: 1 }, { id: 'mock-kaptan_kofte', name: 'kaptan_kofte' }));
  }
}

void boot();
