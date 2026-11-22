/**
 * Sesler WebAudio ile anında sentezlenir; ses dosyası yok.
 * - Fıs (su): filtrelenmiş beyaz gürültü.
 * - Şlap (çamur): kısa alçak geçirgen gürültü + düşen bir "güm".
 * - Kabarcık, zil, havai fişek: kısa sinüs/gürültü darbeleri.
 * Tarayıcılar sesi ilk tıklamaya kadar kapalı tutar; OBS Browser Source'ta kendiliğinden açılır.
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private activeSprays = 0;

  constructor(private readonly enabled: boolean) {}

  /** Ses bağlamını başlatır. Kullanıcı etkileşimi gerekiyorsa false döner. */
  async unlock(): Promise<boolean> {
    if (!this.enabled) return false;
    if (!this.ctx) {
      const ctx = new AudioContext();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 6;
      const master = ctx.createGain();
      master.gain.value = 0.7;
      master.connect(comp).connect(ctx.destination);
      const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.ctx = ctx;
      this.master = master;
      this.noise = noise;
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume().catch(() => undefined);
    return this.ctx.state === 'running';
  }

  get ready(): boolean {
    return this.ctx?.state === 'running';
  }

  private out(): { ctx: AudioContext; master: GainNode; noise: AudioBuffer } | null {
    if (!this.ctx || !this.master || !this.noise || this.ctx.state !== 'running') return null;
    return { ctx: this.ctx, master: this.master, noise: this.noise };
  }

  /** Su püskürtme: fıııs. */
  spray(seconds: number): void {
    const o = this.out();
    if (!o || this.activeSprays >= 3) return;
    const { ctx, master, noise } = o;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(2600, t);
    band.frequency.linearRampToValueAtTime(3400, t + seconds);
    band.Q.value = 0.8;
    const high = ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 900;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.32, t + 0.06);
    gain.gain.setValueAtTime(0.32, t + seconds - 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    src.connect(band).connect(high).connect(gain).connect(master);
    src.start(t, Math.random());
    src.stop(t + seconds + 0.05);
    this.activeSprays++;
    src.onended = () => this.activeSprays--;
  }

  /** Çamur: şlap. big = kova. */
  splat(big = false): void {
    const o = this.out();
    if (!o) return;
    const { ctx, master, noise } = o;
    const t = ctx.currentTime;
    const dur = big ? 0.5 : 0.18;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.setValueAtTime(big ? 1400 : 2200, t);
    low.frequency.exponentialRampToValueAtTime(220, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(big ? 0.9 : 0.6, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(low).connect(g).connect(master);
    src.start(t, Math.random());
    src.stop(t + dur);
    // Güm.
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(big ? 140 : 190, t);
    osc.frequency.exponentialRampToValueAtTime(big ? 40 : 70, t + dur);
    const og = ctx.createGain();
    og.gain.setValueAtTime(big ? 0.9 : 0.5, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(og).connect(master);
    osc.start(t);
    osc.stop(t + dur);
  }

  /** Köpük kabarcıkları: art arda küçük "pıt"lar. */
  bubbles(n = 10): void {
    const o = this.out();
    if (!o) return;
    const { ctx, master } = o;
    for (let i = 0; i < n; i++) {
      const t = ctx.currentTime + i * 0.05 + Math.random() * 0.04;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const f = 500 + Math.random() * 900;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.8, t + 0.05);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(g).connect(master);
      osc.start(t);
      osc.stop(t + 0.08);
    }
  }

  /** Temizlik kutlaması / altın yıkama: parlak arpej. */
  chime(golden = false): void {
    const o = this.out();
    if (!o) return;
    const { ctx, master } = o;
    const notes = golden ? [523, 659, 784, 1047, 1319, 1568] : [784, 988, 1175, 1568];
    notes.forEach((f, i) => {
      const t = ctx.currentTime + i * 0.08;
      for (const [type, mul, vol] of [['triangle', 1, 0.22], ['sine', 2, 0.08]] as const) {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.value = f * mul;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
        osc.connect(g).connect(master);
        osc.start(t);
        osc.stop(t + 1);
      }
    });
  }

  /** Havai fişek patlaması. */
  pop(): void {
    const o = this.out();
    if (!o) return;
    const { ctx, master, noise } = o;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    src.connect(band).connect(g).connect(master);
    src.start(t, Math.random());
    src.stop(t + 0.4);
  }

  /** Uyarı ("AZ KALMIŞTI!"): iki düşen nota. */
  alarm(): void {
    const o = this.out();
    if (!o) return;
    const { ctx, master } = o;
    [0, 0.16].forEach((d, i) => {
      const t = ctx.currentTime + d;
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(i ? 330 : 440, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.connect(g).connect(master);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }
}
