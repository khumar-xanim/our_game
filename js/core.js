/* core.js — namespace, config, maths helpers, save data, input (keyboard, mouse, gamepad) */
(function () {
'use strict';
const G = window.G = {};

/* ------------------------------------------------------------------ config */
G.CFG = {
  title: 'Red Thread, Live Wire',
  // Change a name here and it changes everywhere (HUD, dialogue, banners).
  names: { kade: 'Kade', wren: 'Wren', fuse: 'Fuse', bobbin: 'Bobbin', vale: 'Oren Vale' },
  // The look of the two leads. Edit these to match the real people: heights are in metres.
  look: {
    kade: { height: 1.87, skin: 0xc79a7c, hair: 0x241c16, stubble: true,  eyes: 0x3a2a1c },
    wren: { height: 1.61, skin: 0xd7a98c, hair: 0x4a2c1c, eyes: 0x3d2a1a }
  },
  col: {
    blue: 0x2fb4ff, blueHot: 0xc4ebff, red: 0xd0142c, redHot: 0xff5a6e,
    amber: 0xffb040, bone: 0xe6dfd0, steel: 0x3a4046, ink: 0x101214
  },
  difficulty: {
    story:  { hp: 0.75, dmg: 0.65, tokens: 2, label: 'Story'  },
    normal: { hp: 1.0,  dmg: 1.35, tokens: 3, label: 'Normal' },
    hard:   { hp: 1.3,  dmg: 1.9,  tokens: 4, label: 'Hard'   }
  },
  chapters: [
    { id: 1, name: 'Blackout',        place: 'Lantern Street' },
    { id: 2, name: 'Warp and Weft',   place: 'Halloran Mill' },
    { id: 3, name: 'Substation Nine', place: 'The switchyard' },
    { id: 4, name: 'The Null Coil',   place: 'Top of the tower' }
  ]
};

/* ------------------------------------------------------------------- utils */
const U = G.U = {
  clamp: (v, a, b) => v < a ? a : (v > b ? b : v),
  lerp: (a, b, t) => a + (b - a) * t,
  // Frame-rate independent smoothing toward a target.
  damp: (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt)),
  rand: (a, b) => a + Math.random() * (b - a),
  randInt: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
  pick: arr => arr[Math.floor(Math.random() * arr.length)],
  chance: p => Math.random() < p,
  angDiff: (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; },
  angDamp: (a, b, lambda, dt) => a + U.angDiff(a, b) * (1 - Math.exp(-lambda * dt)),
  smooth: t => t * t * (3 - 2 * t),
  easeOut: t => 1 - (1 - t) * (1 - t) * (1 - t),
  easeIn: t => t * t * t,
  easeInOut: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  // 0→1 between a and b
  seg: (t, a, b) => U.clamp((t - a) / (b - a), 0, 1),
  dist2: (a, b) => { const dx = a.x - b.x, dz = a.z - b.z; return Math.sqrt(dx * dx + dz * dz); },
  yawTo: (from, to) => Math.atan2(to.x - from.x, to.z - from.z),
  // Seeded RNG so levels look the same every run.
  rng: seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; },
  wait: s => new Promise(r => setTimeout(r, s * 1000))
};

/* -------------------------------------------------------------------- save */
const SAVE_KEY = 'redthread.save.v1';
const defaults = () => ({
  chapter: 1,            // highest chapter reached
  scrap: 0,
  upgrades: {},
  done: false,
  settings: { difficulty: 'normal', quality: 'high', master: 80, music: 60, sfx: 85, sens: 100, invertY: 'off', shake: 'on', numbers: 'on' }
});
G.save = {
  data: defaults(),
  load(extra) {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { d = null; }
    if (extra && extra.chapter) d = extra;           // state handed back after a page refresh
    const base = defaults();
    if (d && typeof d === 'object') {
      Object.assign(base, d);
      base.settings = Object.assign(defaults().settings, d.settings || {});
      base.upgrades = Object.assign({}, d.upgrades || {});
    }
    this.data = base;
  },
  store() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch (e) { /* storage may be unavailable */ } },
  reset() { const s = this.data.settings; this.data = defaults(); this.data.settings = s; this.store(); }
};

/* ------------------------------------------------------------------- input */
const KEYMAP = {
  jump: ['Space'], dodge: ['ShiftLeft', 'ShiftRight'],
  light: ['Mouse0', 'KeyJ'], heavy: ['Mouse2', 'KeyK'],
  sp1: ['KeyE'], sp2: ['KeyQ'], guard: ['KeyF'],
  swap: ['Tab', 'KeyC'], ult: ['KeyR'], lock: ['KeyT', 'Mouse1'],
  pause: ['Escape', 'KeyP'], confirm: ['Enter', 'Space', 'Mouse0'], skip: ['Escape'],
  up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], back: ['Escape', 'Backspace']
};
const PADMAP = {
  jump: [0], dodge: [1], light: [2], heavy: [3], guard: [4], sp1: [5], swap: [6], sp2: [7],
  pause: [9], lock: [11], ult: [12], confirm: [0], skip: [9], up: [12], down: [13], left: [14], right: [15], back: [1]
};
const codeToActions = {};
for (const a in KEYMAP) for (const c of KEYMAP[a]) (codeToActions[c] = codeToActions[c] || []).push(a);

const input = G.input = {
  down: {}, padDown: {}, just: {}, pressT: {},
  move: { x: 0, y: 0 }, lookDX: 0, lookDY: 0, padLook: { x: 0, y: 0 },
  locked: false, everLocked: false, usingPad: false, canvas: null, _mdx: 0, _mdy: 0, _stickNav: 0,

  init(canvas) {
    this.canvas = canvas;
    const press = code => {
      this.down[code] = true;
      const acts = codeToActions[code]; if (!acts) return;
      const now = performance.now() / 1000;
      for (const a of acts) { this.just[a] = true; this.pressT[a] = now; }
    };
    window.addEventListener('keydown', e => {
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && !(e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) e.preventDefault();
      if (e.repeat) return;
      this.usingPad = false;
      press(e.code);
    });
    window.addEventListener('keyup', e => { this.down[e.code] = false; });
    window.addEventListener('blur', () => { this.down = {}; });
    canvas.addEventListener('mousedown', e => {
      this.usingPad = false;
      if (G.state === 'play' && !this.locked) this.requestLock();
      press('Mouse' + e.button);
      e.preventDefault();
    });
    window.addEventListener('mouseup', e => { this.down['Mouse' + e.button] = false; });
    window.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('mousemove', e => {
      if (this.locked || (G.state === 'play' && e.target === canvas)) { this._mdx += e.movementX || 0; this._mdy += e.movementY || 0; }
    });
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === canvas;
      if (this.locked) this.everLocked = true;
      // Esc releases the pointer before the page sees the key, so treat a lost lock as "pause".
      if (was && !this.locked && G.state === 'play' && G.main) G.main.pause();
    });
    document.addEventListener('pointerlockerror', () => { this.locked = false; });
  },

  requestLock() {
    try { const p = this.canvas.requestPointerLock && this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* refused: arrow keys still turn the camera */ }
  },
  releaseLock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {} },

  held(a) {
    const ks = KEYMAP[a]; if (ks) for (const k of ks) if (this.down[k]) return true;
    const ps = PADMAP[a]; if (ps) for (const p of ps) if (this.padDown[p]) return true;
    return false;
  },
  pressed(a) { return !!this.just[a]; },
  // Was the action pressed within the last `win` seconds? Consumes it, so one press triggers one thing.
  buffered(a, win) {
    const t = this.pressT[a];
    if (t !== undefined && performance.now() / 1000 - t <= (win === undefined ? 0.16 : win)) { this.pressT[a] = -9; return true; }
    return false;
  },
  clear() { this.just = {}; this.pressT = {}; this._mdx = this._mdy = 0; },

  update(dt) {
    // gamepad
    let pad = null;
    try { const pads = navigator.getGamepads ? navigator.getGamepads() : []; for (const p of pads) if (p && p.connected && p.mapping === 'standard') { pad = p; break; } if (!pad) for (const p of pads) if (p && p.connected) { pad = p; break; } } catch (e) {}
    let mx = 0, my = 0;
    if (this.down.KeyA) mx -= 1; if (this.down.KeyD) mx += 1;
    if (this.down.KeyW) my += 1; if (this.down.KeyS) my -= 1;
    this.padLook.x = this.padLook.y = 0;
    if (pad) {
      const now = performance.now() / 1000;
      for (let i = 0; i < pad.buttons.length && i < 17; i++) {
        const d = pad.buttons[i].pressed || pad.buttons[i].value > 0.5;
        if (d && !this.padDown[i]) {
          this.usingPad = true;
          for (const a in PADMAP) if (PADMAP[a].includes(i)) { this.just[a] = true; this.pressT[a] = now; }
        }
        this.padDown[i] = d;
      }
      const dz = v => Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82;
      const lx = dz(pad.axes[0] || 0), ly = dz(pad.axes[1] || 0);
      if (lx || ly) { mx = lx; my = -ly; this.usingPad = true; }
      this.padLook.x = dz(pad.axes[2] || 0); this.padLook.y = dz(pad.axes[3] || 0);
      // stick as menu navigation
      this._stickNav -= dt;
      if (Math.abs(ly) > 0.6 && this._stickNav <= 0) { this.just[ly < 0 ? 'up' : 'down'] = true; this._stickNav = 0.22; }
      if (Math.abs(lx) > 0.6 && this._stickNav <= 0) { this.just[lx < 0 ? 'left' : 'right'] = true; this._stickNav = 0.22; }
    } else this.padDown = {};
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    this.move.x = mx; this.move.y = my;
    // look
    const s = G.save.data.settings.sens / 100;
    let dx = this._mdx * 0.0024 * s, dy = this._mdy * 0.0024 * s;
    this._mdx = this._mdy = 0;
    dx += this.padLook.x * 2.9 * s * dt; dy += this.padLook.y * 1.9 * s * dt;
    if (this.down.ArrowLeft) dx -= 2.4 * s * dt; if (this.down.ArrowRight) dx += 2.4 * s * dt;
    if (G.state === 'play') { if (this.down.ArrowUp) dy -= 1.4 * s * dt; if (this.down.ArrowDown) dy += 1.4 * s * dt; }
    if (G.save.data.settings.invertY === 'on') dy = -dy;
    this.lookDX = dx; this.lookDY = dy;
  },
  endFrame() { this.just = {}; }
};

/* -------------------------------------------------------------------- time */
G.time = { now: 0, dt: 0, raw: 0, scale: 1, freeze: 0, slowT: 0, slowScale: 1 };
G.state = 'boot';
})();
