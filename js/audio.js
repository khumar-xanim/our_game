/* audio.js — everything you hear is synthesised here with Web Audio: effects and an adaptive score. No audio files. */
(function () {
'use strict';
const G = window.G, U = G.U;

const A = G.audio = {
  ctx: null, master: null, musicBus: null, sfxBus: null, verb: null, noiseBuf: null,
  mode: 'off', nextMode: null, step: 0, nextT: 0, bar: 0, tempo: 84, _last: {},

  // Must be called from a click or key press: browsers only start audio after a gesture.
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const ctx = this.ctx = new AC();
      this.master = ctx.createGain(); this.master.connect(ctx.destination);
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(this.master);
      this.sfxBus = ctx.createGain(); this.sfxBus.connect(comp);
      this.musicBus = ctx.createGain(); this.musicBus.connect(comp);
      // a cheap feedback-delay "room" for the music
      const d = ctx.createDelay(1); d.delayTime.value = 0.31; const fb = ctx.createGain(); fb.gain.value = 0.36;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
      d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(this.musicBus);
      this.verb = d;
      const len = ctx.sampleRate * 1.2; this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      this.applyVolumes();
      this.nextT = ctx.currentTime + 0.1;
    } catch (e) { this.ctx = null; }
  },
  applyVolumes() {
    if (!this.ctx) return;
    const s = G.save.data.settings;
    this.master.gain.value = s.master / 100;
    this.musicBus.gain.value = (s.music / 100) * 0.5;
    this.sfxBus.gain.value = (s.sfx / 100) * 0.8;
  },

  /* ---- building blocks ---- */
  tone(type, f0, f1, dur, vol, opts) {
    const ctx = this.ctx; if (!ctx) return;
    opts = opts || {};
    const t = ctx.currentTime + (opts.delay || 0);
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(Math.max(1, f0), t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = ctx.createGain();
    const a = opts.attack || 0.004;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(opts.bus || this.sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
    return o;
  },
  noise(dur, vol, type, f0, f1, q, opts) {
    const ctx = this.ctx; if (!ctx) return;
    opts = opts || {};
    const t = ctx.currentTime + (opts.delay || 0);
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type || 'bandpass'; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (opts.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(opts.bus || this.sfxBus);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  },
  // crackle: a square wave hopping between random pitches
  crackle(dur, vol, lo, hi, opts) {
    const ctx = this.ctx; if (!ctx) return;
    opts = opts || {};
    const t = ctx.currentTime + (opts.delay || 0);
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    const n = Math.max(3, Math.floor(dur / 0.018));
    for (let i = 0; i < n; i++) o.frequency.setValueAtTime(U.rand(lo, hi), t + i * dur / n);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 700;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(hp); hp.connect(g); g.connect(this.sfxBus); o.start(t); o.stop(t + dur + 0.03);
  },

  /* ---- sound effects ---- */
  sfx(name, v) {
    if (!this.ctx) return;
    // don't stack the same sound many times in one frame
    const now = this.ctx.currentTime; if (this._last[name] && now - this._last[name] < 0.035) return; this._last[name] = now;
    v = v === undefined ? 1 : v;
    switch (name) {
      case 'whip':     this.noise(0.16, 0.5 * v, 'bandpass', 900, 5200, 1.2); this.noise(0.05, 0.8 * v, 'highpass', 3000, 0, 0.7, { delay: 0.11 }); this.crackle(0.12, 0.16 * v, 600, 3800, { delay: 0.05 }); break;
      case 'zap':      this.crackle(0.22, 0.3 * v, 300, 4200); this.noise(0.18, 0.3 * v, 'highpass', 2500, 900, 0.8); break;
      case 'chain':    this.crackle(0.36, 0.34 * v, 400, 5200); this.tone('sawtooth', 1400, 180, 0.3, 0.14 * v); this.noise(0.3, 0.3 * v, 'bandpass', 3800, 700, 0.9); break;
      case 'thunder':  this.noise(1.3, 0.9 * v, 'lowpass', 900, 60, 0.6); this.tone('sine', 90, 32, 0.9, 0.8 * v); this.crackle(0.3, 0.3 * v, 200, 3000); break;
      case 'slam':     this.tone('sine', 140, 36, 0.42, 0.95 * v); this.noise(0.4, 0.6 * v, 'lowpass', 1400, 120, 0.7); this.crackle(0.25, 0.2 * v, 300, 2600, { delay: 0.02 }); break;
      case 'hit':      this.tone('sine', 190, 60, 0.11, 0.6 * v); this.noise(0.06, 0.45 * v, 'bandpass', 2000, 800, 0.8); break;
      case 'hitHeavy': this.tone('sine', 150, 40, 0.24, 0.9 * v); this.noise(0.14, 0.6 * v, 'lowpass', 2600, 300, 0.8); break;
      case 'clank':    this.tone('square', 520, 300, 0.07, 0.2 * v); this.tone('sine', 1650, 1500, 0.16, 0.2 * v); this.noise(0.05, 0.3 * v, 'highpass', 2400, 0, 0.7); break;
      case 'silk':     this.noise(0.2, 0.34 * v, 'bandpass', 1400, 4200, 2.2); break;
      case 'silkLow':  this.noise(0.3, 0.36 * v, 'bandpass', 2600, 500, 1.6); break;
      case 'hook':     this.tone('sine', 2300, 2250, 0.3, 0.22 * v); this.tone('sine', 3460, 3400, 0.2, 0.12 * v); this.noise(0.03, 0.5 * v, 'highpass', 4000, 0, 0.7); this.tone('sine', 220, 80, 0.09, 0.4 * v); break;
      case 'yank':     this.noise(0.28, 0.45 * v, 'bandpass', 3200, 420, 1.8); this.tone('triangle', 520, 130, 0.22, 0.2 * v); break;
      case 'bind':     this.noise(0.4, 0.3 * v, 'bandpass', 900, 3600, 3.5); this.tone('triangle', 330, 660, 0.3, 0.14 * v); this.tone('triangle', 495, 990, 0.3, 0.1 * v, { delay: 0.08 }); break;
      case 'parry':    this.tone('sawtooth', 500, 2400, 0.09, 0.16 * v); this.tone('sine', 2640, 2600, 0.4, 0.26 * v); this.tone('sine', 3960, 3900, 0.3, 0.14 * v); this.noise(0.04, 0.6 * v, 'highpass', 3500, 0, 0.7); break;
      case 'absorb':   this.tone('sine', 240, 1500, 0.28, 0.3 * v); this.crackle(0.25, 0.22 * v, 800, 5000); break;
      case 'block':    this.tone('sine', 300, 180, 0.12, 0.4 * v); this.tone('sine', 1800, 1700, 0.22, 0.14 * v); break;
      case 'dodge':    this.noise(0.2, 0.26 * v, 'bandpass', 500, 2200, 1.1); break;
      case 'jump':     this.noise(0.1, 0.16 * v, 'bandpass', 420, 1200, 1); break;
      case 'land':     this.tone('sine', 120, 55, 0.1, 0.4 * v); this.noise(0.07, 0.2 * v, 'lowpass', 900, 200, 0.7); break;
      case 'step':     this.noise(0.05, 0.1 * v, 'lowpass', 700, 250, 0.7); break;
      case 'hurt':     this.tone('sawtooth', 260, 90, 0.24, 0.28 * v); this.tone('sine', 110, 50, 0.2, 0.6 * v); this.noise(0.1, 0.4 * v, 'lowpass', 1500, 300, 0.7); break;
      case 'down':     this.tone('sine', 330, 70, 0.9, 0.4 * v); this.tone('triangle', 247, 60, 1.0, 0.24 * v, { delay: 0.05 }); break;
      case 'revive':   this.tone('triangle', 294, 294, 0.3, 0.2 * v); this.tone('triangle', 440, 440, 0.3, 0.2 * v, { delay: 0.12 }); this.tone('triangle', 587, 587, 0.5, 0.22 * v, { delay: 0.24 }); break;
      case 'die':      this.tone('square', 480, 50, 0.34, 0.2 * v); this.noise(0.3, 0.5 * v, 'lowpass', 3200, 200, 0.7); this.crackle(0.2, 0.14 * v, 200, 2000); break;
      case 'bolt':     this.tone('sine', 880, 300, 0.2, 0.22 * v); this.noise(0.12, 0.14 * v, 'bandpass', 2200, 800, 2); break;
      case 'tele':     this.tone('square', 1320, 1320, 0.07, 0.09 * v); this.tone('square', 1760, 1760, 0.09, 0.09 * v, { delay: 0.08 }); break;
      case 'teleBig':  this.tone('sawtooth', 220, 440, 0.5, 0.16 * v); this.tone('square', 1100, 1100, 0.08, 0.08 * v); break;
      case 'spawn':    this.tone('sine', 1200, 200, 0.32, 0.16 * v); this.noise(0.26, 0.2 * v, 'bandpass', 3000, 600, 2); break;
      case 'pickup':   this.tone('triangle', 880, 880, 0.08, 0.16 * v); this.tone('triangle', 1318, 1318, 0.14, 0.16 * v, { delay: 0.06 }); break;
      case 'heal':     this.tone('sine', 523, 523, 0.14, 0.2 * v); this.tone('sine', 784, 784, 0.3, 0.2 * v, { delay: 0.1 }); break;
      case 'swap':     this.noise(0.16, 0.3 * v, 'bandpass', 600, 3000, 1.5); this.tone('triangle', 392, 587, 0.14, 0.2 * v); break;
      case 'combo':    this.tone('triangle', 587, 587, 0.12, 0.26 * v); this.tone('triangle', 880, 880, 0.12, 0.26 * v, { delay: 0.07 }); this.tone('triangle', 1175, 1175, 0.35, 0.28 * v, { delay: 0.14 }); this.crackle(0.3, 0.18 * v, 600, 4000, { delay: 0.1 }); break;
      case 'ultStart': this.tone('sine', 110, 880, 0.9, 0.34 * v, { attack: 0.3 }); this.noise(0.9, 0.3 * v, 'bandpass', 300, 5000, 2, { attack: 0.4 }); break;
      case 'ui':       this.tone('triangle', 660, 660, 0.05, 0.12 * v); break;
      case 'uiOk':     this.tone('triangle', 587, 587, 0.07, 0.16 * v); this.tone('triangle', 880, 880, 0.14, 0.16 * v, { delay: 0.06 }); break;
      case 'uiNo':     this.tone('square', 196, 150, 0.14, 0.1 * v); break;
      case 'text':     this.tone('triangle', v > 1 ? 520 : 400, 380, 0.025, 0.045); break;
      case 'upgrade':  this.tone('triangle', 523, 523, 0.1, 0.2); this.tone('triangle', 659, 659, 0.1, 0.2, { delay: 0.08 }); this.tone('triangle', 784, 784, 0.1, 0.2, { delay: 0.16 }); this.tone('triangle', 1047, 1047, 0.4, 0.22, { delay: 0.24 }); break;
      case 'gate':     this.tone('sine', 880, 110, 0.6, 0.2 * v); this.noise(0.5, 0.2 * v, 'bandpass', 2400, 300, 2); break;
      case 'powerOn':  this.tone('sine', 60, 240, 0.9, 0.3 * v, { attack: 0.2 }); this.tone('triangle', 587, 587, 0.5, 0.14 * v, { delay: 0.5 }); this.tone('triangle', 880, 880, 0.9, 0.14 * v, { delay: 0.62 }); break;
      case 'powerOff': this.tone('sawtooth', 400, 30, 1.4, 0.3 * v); this.noise(1.0, 0.3 * v, 'lowpass', 2000, 60, 0.7); break;
      case 'snip':     this.tone('square', 2400, 1800, 0.05, 0.22 * v); this.noise(0.05, 0.7 * v, 'highpass', 4500, 0, 0.7); this.tone('sine', 3200, 3100, 0.5, 0.2 * v, { delay: 0.04 }); break;
      case 'pet':      this.tone('sine', 1500, 2200, 0.07, 0.14 * v); this.tone('sine', 1900, 2600, 0.08, 0.14 * v, { delay: 0.09 }); break;
      case 'moth':     this.noise(0.5, 0.16 * v, 'bandpass', 5000, 2500, 4); this.tone('sine', 1760, 1320, 0.4, 0.07 * v); break;
      case 'shieldOff':this.tone('square', 300, 90, 0.2, 0.3 * v); this.noise(0.3, 0.6 * v, 'bandpass', 1800, 400, 1); this.tone('sine', 1300, 1200, 0.4, 0.16 * v); break;
    }
  },

  /* ---- music ---- */
  setMusic(mode) { if (mode !== this.mode) this.nextMode = mode; },

  pluck(midi, t, vol, dur, type) {
    const ctx = this.ctx; const f = 440 * Math.pow(2, (midi - 69) / 12);
    const o = ctx.createOscillator(); o.type = type || 'triangle'; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2.005;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const g2 = ctx.createGain(); g2.gain.value = 0.3;
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(this.musicBus); g.connect(this.verb);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  },
  pad(notes, t, dur, vol, cutoff) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff || 700; f.Q.value = 0.5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.15);
    f.connect(g); g.connect(this.musicBus); g.connect(this.verb);
    for (const m of notes) for (const det of [-6, 6]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 440 * Math.pow(2, (m - 69) / 12); o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + dur * 1.2);
    }
  },
  bass(midi, t, dur, vol) {
    const ctx = this.ctx; const f = 440 * Math.pow(2, (midi - 69) / 12);
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
    const s = ctx.createOscillator(); s.type = 'sine'; s.frequency.value = f / 2;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); s.connect(g); g.connect(this.musicBus); o.start(t); s.start(t); o.stop(t + dur + 0.05); s.stop(t + dur + 0.05);
  },
  drum(kind, t, vol) {
    const ctx = this.ctx;
    if (kind === 'kick') {
      const o = ctx.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.14);
      const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + 0.25);
    } else {
      const s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = kind === 'hat' ? 'highpass' : 'bandpass'; f.frequency.value = kind === 'hat' ? 7000 : 1900; f.Q.value = 0.8;
      const g = ctx.createGain(); const d = kind === 'hat' ? 0.04 : 0.16;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      s.connect(f); f.connect(g); g.connect(this.musicBus); s.start(t, Math.random()); s.stop(t + d + 0.02);
    }
  },

  // Called every frame; schedules notes a little ahead of the audio clock.
  update() {
    const ctx = this.ctx; if (!ctx || ctx.state !== 'running') return;
    if (this.nextT < ctx.currentTime - 0.3) this.nextT = ctx.currentTime + 0.05;
    while (this.nextT < ctx.currentTime + 0.14) { this.tick(this.nextT); }
  },

  tick(t) {
    if (this.step % 16 === 0 && this.nextMode) { this.mode = this.nextMode; this.nextMode = null; this.bar = 0; }
    const m = this.mode;
    const TEMPO = { menu: 72, story: 72, sad: 60, calm: 84, combat: 112, boss: 126, win: 80, off: 80 };
    this.tempo = TEMPO[m] || 80;
    const sixteenth = 60 / this.tempo / 4;
    const s = this.step % 16, bar = this.bar;
    if (m !== 'off') {
      // D minor: Dm  Bb  F  C   — and its relative major for the ending: F  C  Dm  Bb
      const minor = [[50, 62, 65, 69], [46, 58, 62, 65], [41, 57, 60, 65], [48, 60, 64, 67]];
      const major = [[41, 60, 65, 69], [48, 60, 64, 67], [50, 62, 65, 69], [46, 58, 62, 65]];
      const prog = m === 'win' ? major : minor;
      const slow = (m === 'story' || m === 'sad' || m === 'menu' || m === 'win' || m === 'calm');
      const ch = prog[(slow ? Math.floor(bar / 2) : bar) % 4];
      const barDur = sixteenth * 16;
      // the "red thread" motif — eight notes that come back in every quiet scene
      const motifMinor = [74, 77, 81, 79, 77, 76, 74, 69, 74, 77, 81, 84, 82, 81, 79, 81];
      const motifMajor = [77, 81, 84, 82, 81, 79, 77, 72, 77, 81, 84, 89, 86, 84, 82, 84];
      if (s === 0 && (!slow || bar % 2 === 0)) {
        const padVol = { menu: 0.05, story: 0.05, sad: 0.045, calm: 0.04, combat: 0.035, boss: 0.04, win: 0.055 }[m];
        this.pad(ch.slice(1), t, barDur * (slow ? 2 : 1), padVol, m === 'boss' ? 1100 : (m === 'combat' ? 900 : 650));
      }
      if (m === 'menu' || m === 'story' || m === 'win' || m === 'sad') {
        if (s % 4 === 0) {
          const idx = (bar * 4 + s / 4) % 16;
          const mot = m === 'win' ? motifMajor : motifMinor;
          if (m !== 'sad' || idx % 2 === 0) this.pluck(mot[idx] - (m === 'sad' ? 12 : 0), t, m === 'sad' ? 0.09 : 0.11, 1.6);
        }
        if (s === 0) this.bass(ch[0] - 12, t, barDur * 0.9, 0.16);
        if (m === 'win' && s % 2 === 0 && s % 4 !== 0) this.pluck(ch[1 + (s / 2) % 3] + 12, t, 0.04, 0.5);
      } else if (m === 'calm') {
        if (s === 0 || s === 10) this.bass(ch[0] - 12, t, sixteenth * 6, 0.16);
        if (s % 2 === 0 && Math.random() < 0.3) this.pluck(U.pick(ch.slice(1)) + 12 * U.pick([0, 1]), t, 0.05, 1.0);
        if (s === 8 && bar % 2 === 1) this.pluck(U.pick([74, 77, 81]), t, 0.06, 1.6);
      } else if (m === 'combat' || m === 'boss') {
        const boss = m === 'boss';
        const bp = boss ? [0, 2, 3, 6, 8, 10, 11, 14] : [0, 3, 6, 8, 11, 14];
        if (bp.includes(s)) this.bass(ch[0] - 12 + (s === 14 ? 7 : 0), t, sixteenth * 1.8, 0.24);
        if (s % (boss ? 4 : 8) === 0) this.drum('kick', t, 0.5);
        if (s === 4 || s === 12) this.drum('snare', t, 0.26);
        if (s % 2 === 0 || boss) this.drum('hat', t, s % 4 === 2 ? 0.1 : 0.05);
        if (s % 2 === 0) { const arp = [ch[1], ch[2], ch[3], ch[2] + 12, ch[1] + 12, ch[3], ch[2], ch[3] + 12]; this.pluck(arp[(s / 2 + bar) % 8], t, 0.045, 0.22, 'square'); }
        if (boss && s === 0 && bar % 4 === 0) { const mot = motifMinor; for (let i = 0; i < 4; i++) this.pluck(mot[i] - 12, t + i * sixteenth * 4, 0.07, 0.9, 'sawtooth'); }
      }
    }
    this.nextT += sixteenth;
    this.step++;
    if (this.step % 16 === 0) this.bar++;
  }
};
})();
