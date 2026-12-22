/* story.js — the cutscene player, every scene's script, and the one-line "barks" the two of them trade in a fight. */
(function () {
'use strict';
const G = window.G, U = G.U, N = G.CFG.names;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const _p = V3(), _t = V3(), _a = V3(), _b = V3();

G.story = { thread: false, threadCut: false, knot: false, sync: false, fuse: false, bobbin: false, threadGlow: 0 };

/* --------------------------------------------------------------- cutscenes */
const cine = G.cine = {
  active: false, script: null, i: -1, shot: null, shotT: 0, typed: 0, full: '', done: false, resolve: null,
  camP: V3(), camT: V3(), loop: null, timers: [],
  el: {},

  init() {
    const $ = id => document.getElementById(id);
    this.el = { root: $('cine'), dlg: $('dialogue'), name: $('dlg-name'), text: $('dlg-text'), card: $('cine-card'), skip: $('cine-skip') };
    this.el.root.addEventListener('mousedown', e => { if (e.target === this.el.skip) return; if (this.active) this.advance(); });
    this.el.skip.addEventListener('click', e => { e.stopPropagation(); this.skip(); });
  },

  actor(who) { return G[who]; },
  headOf(who, out) {
    const a = G[who];
    if (a && a.model && a.model.J) { a.model.J.head.getWorldPosition(out); out.y += a.model.H * 0.06; }
    else if (a) { out.copy(a.pos); out.y += 0.22; }
    return out;
  },
  // Turn a camera description into a position and a look-at point. Re-run every frame so shots follow the actors.
  resolveCam(spec, k, outP, outT) {
    if (Array.isArray(spec)) { outP.set(spec[0], spec[1], spec[2]); outT.set(spec[3], spec[4], spec[5]); return; }
    const push = 1 - (spec.push === undefined ? 0.07 : spec.push) * k;
    if (spec.on && !spec.over) {
      const a = G[spec.on]; this.headOf(spec.on, outT);
      const yaw = a.yaw + (spec.turn || 0), d = (spec.d || 1.7) * push, s = spec.side === undefined ? 0.45 : spec.side;
      outP.set(outT.x + Math.sin(yaw) * d + Math.cos(yaw) * s, outT.y + (spec.h || 0), outT.z + Math.cos(yaw) * d - Math.sin(yaw) * s);
      outT.y += spec.up || 0;
    } else if (spec.two) {
      this.headOf(spec.two[0], _a); this.headOf(spec.two[1], _b);
      outT.addVectors(_a, _b).multiplyScalar(0.5);
      const dx = _b.x - _a.x, dz = _b.z - _a.z, l = Math.hypot(dx, dz) || 1, sd = spec.side || 1, d = (spec.d || 4.2) * push;
      outP.set(outT.x + dz / l * sd * d + dx / l * (spec.slide || 0), outT.y + (spec.h === undefined ? 0.2 : spec.h), outT.z - dx / l * sd * d + dz / l * (spec.slide || 0));
      outT.y += spec.up || -0.1;
    } else if (spec.over) {
      this.headOf(spec.over, _a); this.headOf(spec.on, outT);
      const dx = _a.x - outT.x, dz = _a.z - outT.z, l = Math.hypot(dx, dz) || 1, d = (spec.d || 1.3) * push, s = spec.side === undefined ? 0.55 : spec.side;
      outP.set(_a.x + dx / l * d + dz / l * s, _a.y + (spec.h === undefined ? 0.2 : spec.h), _a.z + dz / l * d - dx / l * s);
    }
  },

  play(script) {
    return new Promise(res => {
      this.resolve = res; this.script = script; this.active = true; this.i = -1; this.loop = null; this.timers = [];
      G.state = 'cine'; G.input.clear(); G.input.releaseLock();
      G.ui.showHud(false);
      this.el.root.classList.remove('hidden');
      for (const h of [G.kade, G.wren]) { h.resetForCine(); }
      if (script.setup) script.setup(ctx);
      this.next();
    });
  },
  next() {
    this.i++;
    if (this.i >= this.script.shots.length) { this.finish(); return; }
    const s = this.shot = this.script.shots[this.i];
    this.shotT = 0; this.done = false; this.loop = null;
    if (s.do) s.do(ctx);
    if (s.expr) for (const w in s.expr) G[w].model.setExpression(s.expr[w]);
    if (s.pose) for (const w in s.pose) G[w].cine.pose = s.pose[w];
    if (s.look) for (const w in s.look) G[w].cine.look = s.look[w];
    if (s.sfx) G.audio.sfx(s.sfx);
    if (s.music) G.audio.setMusic(s.music);
    for (const h of [G.kade, G.wren, G.vale]) if (h && h.model) h.model.talk = 0;
    // camera: a new description means a cut; none means hold the last one
    if (s.cam) { this.camSpec = s.cam; this.camTo = s.to || null; this.camDur = s.dur || 7; this.camT0 = 0; this.cut = true; }
    // words
    const e = this.el;
    e.card.classList.remove('on');
    if (s.card) { e.card.innerHTML = '<b>' + s.card[0] + '</b>' + s.card[1]; e.card.classList.add('on'); }
    if (s.text) {
      const who = s.who || 'narr';
      this.full = s.text.replace(/\{(\w+)\}/g, (m, k) => N[k] || m);
      this.typed = 0;
      const cls = who === 'kade' || who === 'wren' || who === 'vale' ? who : (who === 'narr' ? 'narr' : 'pet');
      e.dlg.className = 'on ' + cls;
      e.name.textContent = who === 'narr' ? '' : (who === 'vale' && s.voice ? 'A voice, from every speaker' : N[who]);
      e.name.style.display = who === 'narr' ? 'none' : '';
      e.text.textContent = '';
      this.speaker = (who !== 'narr' && G[who] && G[who].model && G[who].model.J) ? G[who] : null;
    } else { e.dlg.className = ''; this.full = ''; this.speaker = null; }
  },
  advance() {
    if (!this.active || !this.shot) return;
    if (this.full && this.typed < this.full.length) { this.typed = this.full.length; this.el.text.textContent = this.full; this.markDone(); return; }
    if (!this.full && this.shotT < (this.shot.wait || 0) * 0.5) return;
    G.audio.sfx('ui'); this.next();
  },
  markDone() { this.done = true; this.el.dlg.classList.add('done'); if (this.speaker) this.speaker.model.talk = 0; },
  skip() { if (this.active) { G.audio.sfx('uiOk'); this.finish(true); } },
  finish(skipped) {
    if (!this.active) return;
    this.active = false; this.loop = null; this.shot = null;
    for (const t of this.timers) clearTimeout(t); this.timers = [];
    const done = () => {
      if (this.script.finish) this.script.finish(ctx);
      for (const h of [G.kade, G.wren]) { h.model.talk = 0; h.model.setExpression('neutral'); h.cine.pose = 'idle'; h.cine.look = null; h.cine.walk = null; }
      this.el.root.classList.add('hidden'); this.el.dlg.className = ''; this.el.card.classList.remove('on');
      G.input.clear();
      const r = this.resolve; this.resolve = null; r(skipped);
    };
    if (skipped) { G.state = 'fade'; G.ui.fade(true, 0.25).then(done); } else done();
  },

  update(dt, rawDt) {
    if (!this.active) return;
    const s = this.shot; if (!s) return;
    this.shotT += rawDt;
    if (this.loop) this.loop(rawDt, this.shotT);
    // typewriter
    if (this.full && this.typed < this.full.length) {
      const before = Math.floor(this.typed);
      this.typed = Math.min(this.full.length, this.typed + rawDt * 44);
      const now = Math.floor(this.typed);
      if (now !== before) { this.el.text.textContent = this.full.slice(0, now); if (now % 3 === 0) G.audio.sfx('text', this.speaker === G.wren ? 2 : 1); }
      if (this.speaker) this.speaker.model.talk = 1;
      if (this.typed >= this.full.length) this.markDone();
    }
    if (!this.full && s.wait && this.shotT >= s.wait) { this.next(); return; }
    // camera
    this.camT0 += rawDt;
    const k = U.smooth(U.clamp(this.camT0 / this.camDur, 0, 1));
    this.resolveCam(this.camSpec, k, _p, _t);
    if (this.camTo) { this.resolveCam(this.camTo, k, _a, _b); _p.lerp(_a, k); _t.lerp(_b, k); }
    if (this.cut) { this.camP.copy(_p); this.camT.copy(_t); this.cut = false; }
    else { const f = 1 - Math.exp(-5 * rawDt); this.camP.lerp(_p, f); this.camT.lerp(_t, f); }
    const cam = G.camera, tt = performance.now() * 0.001;
    cam.position.copy(this.camP);
    cam.position.x += Math.sin(tt * 0.7) * 0.012; cam.position.y += Math.sin(tt * 0.9 + 1) * 0.012;
    cam.position.add(G.fx.shakeOff);
    cam.lookAt(this.camT);
    cam.fov = U.damp(cam.fov, s.fov || 42, 4, rawDt); cam.updateProjectionMatrix();
    G.focus = this.camT;
    // input
    if (G.input.pressed('skip') && !G.input.usingPad) { this.skip(); return; }
    if (G.input.usingPad && G.input.pressed('pause')) { this.skip(); return; }
    if (G.input.pressed('confirm') || G.input.pressed('light')) this.advance();
  }
};

/* What a scene's script can do to the stage. */
const ctx = {
  place(who, x, z, yaw, y) { const a = G[who]; a.pos.set(x, y || 0, z); if (yaw !== undefined) a.yaw = yaw; if (a.vel) a.vel.set(0, 0, 0); if (a.cine) a.cine.walk = null; a.syncModel(); },
  face(who, other) { const a = G[who], b = G[other]; a.yaw = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z); a.syncModel(); },
  pose(who, p) { G[who].cine.pose = p; },
  expr(who, e) { G[who].model.setExpression(e); },
  walk(who, x, z, speed) { G[who].cine.walk = { x, z, speed: speed || 2.2 }; },
  show(who, on) { G[who].model.root.visible = on; if (G[who].setVisible) G[who].setVisible(on); },
  loop(fn) { cine.loop = fn; },
  later(sec, fn) { cine.timers.push(setTimeout(() => { if (cine.active) fn(); }, sec * 1000)); },
  hand(who, side, out) { return G[who].handPos(side, out); },
  zap(a, b, o) { G.fx.lightning(a, b, o); },
  L() { return G.world.level; }
};
G.cine.ctx = ctx;

/* ------------------------------------------------------------------ scenes */
const S = G.scenes = {};

S.ch1_open = {
  setup(c) {
    const L = c.L();
    for (let i = 0; i < 3; i++) { G.world.powerZone(i, true); L.zones[i].pow = 0.99; }
    G.story.thread = false; G.story.fuse = true; G.kade.model.parts.yarn.visible = false;
    c.place('kade', 3.4, 1.42, Math.PI, 1.55); c.pose('kade', 'work');
    c.place('wren', 2.3, 3.1, 0); c.face('wren', 'kade'); c.pose('wren', 'crossed');
    G.fuse.cineAt(2.9, 2.1, 0.6); c.show('fuse', false);
    G.kade.model.setCharge(0.05); G.audio.setMusic('story');
  },
  shots: [
    { cam: [0, 8.5, -34, 0, 4, 0], to: [0.5, 3.2, -9, 2.5, 2.6, 2], dur: 9, card: ['Lantern Street', 'The night before the Festival of Lights.'], wait: 6.5, fov: 50 },
    { cam: { on: 'wren', d: 1.9, side: 0.7 }, who: 'wren', expr: { wren: 'smirk' }, look: { wren: 'kade' }, text: 'Forty minutes, {kade}. I knitted a whole sleeve down here.' },
    { cam: [1.6, 2.3, 3.6, 3.4, 3.2, 1.2], who: 'kade', text: "It's a ninety-year-old junction box held together by rust and optimism. Give me a minute." },
    { cam: { on: 'wren', d: 1.6, side: -0.5 }, who: 'wren', expr: { wren: 'neutral' }, text: 'You said that a sleeve ago.' },
    { cam: [2.2, 0.5, 3.3, 2.9, 0.25, 2.1], who: 'fuse', do(c) { c.show('fuse', true); G.audio.sfx('pet'); G.fx.burst(V3(2.9, 0.3, 2.1), 'elec', { count: 6, speed: 2 }); }, text: '{fuse} surfaces from the tool bag at the foot of the ladder, carrying a wire nut he has definitely stolen.' },
    { cam: [1.6, 2.3, 3.6, 3.4, 3.2, 1.2], who: 'kade', text: '{fuse}. Drop it. ...{fuse}.' },
    { cam: { on: 'wren', d: 1.7, side: 0.6 }, who: 'wren', expr: { wren: 'smile' }, text: "He's the only one on your crew who actually finishes a job." },
    { cam: { two: ['kade', 'wren'], d: 3.6, side: -1, h: 0.25 }, do(c) { c.place('kade', 3.2, 2.2, 0); c.face('kade', 'wren'); c.face('wren', 'kade'); c.pose('kade', 'idle'); c.pose('wren', 'reach'); }, who: 'wren', expr: { wren: 'neutral' }, look: { kade: 'wren' }, text: 'Hand.' },
    { who: 'kade', text: 'Why?' },
    { cam: { over: 'kade', on: 'wren', d: 1.2 }, who: 'wren', expr: { wren: 'soft' }, text: 'Because you climb things for a living and I worry for a hobby. Hand.' },
    { cam: { two: ['kade', 'wren'], d: 2.6, side: -1, h: -0.1, up: -0.35 }, pose: { kade: 'reach' }, do(c) { c.later(1.2, () => { G.kade.model.parts.yarn.visible = true; G.audio.sfx('bind', 0.5); G.fx.burst(G.kade.handPos('L', V3()), 'silk', { count: 10, speed: 1.2 }); }); }, text: 'She ties a length of red yarn around his wrist. Double knot.' },
    { cam: { on: 'wren', d: 1.4, side: 0.4 }, who: 'wren', pose: { wren: 'idle', kade: 'idle' }, text: 'Red thread. So you can always find your way back down to me.' },
    { cam: { on: 'kade', d: 1.5, side: -0.4 }, who: 'kade', expr: { kade: 'smile' }, text: "I was coming down anyway. You've got the snacks." },
    { cam: { on: 'wren', d: 1.4, side: 0.4 }, who: 'wren', expr: { wren: 'grin' }, text: "And he's romantic, too." },
    { cam: [0, 5.5, 9, 0, 4, -30], to: [0, 6, 6, 0, 5, -40], dur: 8, fov: 55, expr: { wren: 'surprised', kade: 'determined' },
      do(c) { for (let i = 0; i < 3; i++) c.later(i * 0.45, () => { G.world.powerZone(2 - i, false); G.audio.sfx('powerOff', 0.7); }); },
      text: 'Every light on Lantern Street goes out at once. Then every light in the city.' },
    { cam: [0, 2.5, -6, 0, 44, -430], to: [0, 3, -16, 0, 60, -430], dur: 14, fov: 30, who: 'vale', voice: true, music: 'sad', text: 'Good evening. Every wire in this city carries a promise: that the thing on the other end will still be there tomorrow. It never is.' },
    { who: 'vale', voice: true, text: "So tonight I am cutting the lines. All of them. You'll thank me, once there is nothing left to lose." },
    { cam: { two: ['kade', 'wren'], d: 3.4, side: -1, h: 0.3 }, who: 'kade', pose: { kade: 'point' }, do(c) { G.kade.yaw = Math.PI; G.kade.syncModel(); }, text: "That's Substation Nine. Whatever he's built, it's feeding back down the— {wren}, let go of the—" },
    { cam: { two: ['kade', 'wren'], d: 4.6, side: -1, h: 0.6 }, fov: 50,
      do(c) {
        G.audio.sfx('thunder'); G.fx.screenFlash('#cfeaff', 0.95, 1.1); G.fx.shake(0.9);
        c.zap(V3(3.4, 7, 0.5), () => G.kade.handPos('R', _a), { life: 0.9, width: 0.5, jag: 0.9 });
        c.zap(() => G.kade.handPos('L', _a), () => G.wren.handPos('L', _b), { life: 1.1, width: 0.3, color: 'mix' });
        c.pose('kade', 'down'); c.pose('wren', 'down'); c.expr('kade', 'hurt'); c.expr('wren', 'hurt');
        G.fx.burst(G.kade.pos.clone().setY(1.2), 'elec', { count: 60, speed: 9 }); G.fx.burst(G.wren.pos.clone().setY(1.1), 'silk', { count: 40, speed: 6 });
        G.kade.model.setCharge(0.9); G.story.thread = true; G.story.threadGlow = 1;
      },
      text: 'The surge takes the shortest path: down the line, through him, along the yarn, into her.' },
    { cam: { on: 'wren', d: 1.8, side: 0.5, h: 0.3 }, who: 'wren', music: 'story', pose: { wren: 'sit', kade: 'kneel' }, expr: { wren: 'grumpy' }, text: 'Ow. OW. Did you just electrocute me? Through my own yarn?' },
    { cam: { on: 'kade', d: 1.8, side: -0.5, h: 0.3 }, who: 'kade', expr: { kade: 'neutral' }, text: 'I think the yarn electrocuted both of us.' },
    { cam: { two: ['kade', 'wren'], d: 3.8, side: -1, h: 0.4 }, pose: { wren: 'idle', kade: 'idle' },
      do(c) { c.loop((dt, t) => { if (Math.random() < 0.2) G.fx.burst(G.kade.handPos(Math.random() < 0.5 ? 'L' : 'R', _a), 'elec', { count: 3, speed: 2 }); G.story.threadGlow = 0.6 + Math.sin(t * 5) * 0.4; }); },
      text: 'His quartz rig is glowing. Her thread is floating, and humming, and pointing at things.' },
    { cam: { on: 'wren', d: 1.5, side: 0.4 }, who: 'wren', expr: { wren: 'surprised' }, text: '{kade}. My yarn is floating.' },
    { cam: { on: 'kade', d: 1.5, side: -0.4 }, who: 'kade', expr: { kade: 'surprised' }, text: 'My hands are sparking.' },
    { cam: { on: 'wren', d: 1.5, side: 0.4 }, who: 'wren', expr: { wren: 'neutral' }, text: "Is this a hospital thing, or a don't-tell-the-landlord thing?" },
    { cam: [0, 1.6, -2, 0, 1.4, -26], to: [0, 1.5, -8, 0, 1.2, -26], dur: 8, fov: 38,
      do(c) { for (let i = 0; i < 4; i++) c.later(0.3 + i * 0.4, () => { const p = V3(U.rand(-4, 4), 0, -22 - i * 2); G.fx.ring(p, { color: 0xffb040, r0: 0.2, r1: 1.6, life: 0.5 }); G.fx.burst(p.setY(0.6), 'amber', { count: 12, speed: 3 }); G.audio.sfx('spawn', 0.6); }); },
      text: "Down the street, the city's maintenance drones are climbing out of their charging bays. Somebody has given them new orders." },
    { cam: { two: ['kade', 'wren'], d: 3.4, side: 1, h: 0.2 }, who: 'kade', expr: { kade: 'determined', wren: 'neutral' }, do(c) { G.kade.yaw = Math.PI; G.wren.yaw = Math.PI; G.kade.syncModel(); G.wren.syncModel(); }, text: "Utility drones. Somebody's rewired them. They're cutting the service lines." },
    { who: 'wren', expr: { wren: 'smirk' }, text: "They have scissors for hands. I'm calling them Snips." },
    { who: 'kade', text: 'One of them is looking at your stall.' },
    { cam: { on: 'wren', d: 1.3, side: 0.3 }, who: 'wren', expr: { wren: 'grumpy' }, text: 'If it touches my merino, it dies.' }
  ],
  finish(c) {
    for (let i = 0; i < 3; i++) G.world.powerZone(i, false);
    G.story.thread = true; G.story.threadGlow = 0; G.story.fuse = true; G.kade.model.parts.yarn.visible = true;
    c.show('fuse', true);
  }
};

S.ch1_end = {
  setup(c) { c.place('kade', 5.2, -110.2, Math.PI / 2); c.pose('kade', 'reachR'); c.place('wren', 2.6, -111.4, 0.6); c.face('wren', 'kade'); G.fuse.cineAt(1.6, -113, 0.3); G.audio.setMusic('story'); },
  shots: [
    { cam: [-3, 2.2, -106, 5, 1.4, -110], to: [-4, 4.5, -98, 2, 4, -70], dur: 7, fov: 50,
      do(c) { G.audio.sfx('powerOn'); for (let i = 0; i < 3; i++) G.world.powerZone(i, true); c.zap(() => G.kade.handPos('R', _a), V3(6.3, 1.4, -109), { life: 0.6 }); G.world.level.nodes[5].hot = 1; },
      text: 'He puts his palm on the last street cabinet. The lamps stutter, catch, and hold, the whole length of Lantern Street.' },
    { cam: { on: 'wren', d: 1.6, side: 0.5 }, who: 'wren', expr: { wren: 'smile' }, pose: { kade: 'idle' }, do(c) { c.face('kade', 'wren'); }, text: 'Okay. That was a little bit cool.' },
    { cam: { on: 'kade', d: 1.6, side: -0.5 }, who: 'kade', expr: { kade: 'smirk' }, text: 'A little?' },
    { cam: { on: 'wren', d: 1.6, side: 0.5 }, who: 'wren', expr: { wren: 'smirk' }, text: "Don't push it." },
    { cam: [0, 2.2, -104, 0, 30, -430], to: [0, 2.6, -110, 0, 40, -430], dur: 12, fov: 30, who: 'kade', expr: { kade: 'determined' }, do(c) { c.place('kade', 1, -116, Math.PI); c.place('wren', -1, -116.3, Math.PI); }, text: "That tower's sitting right on top of Substation Nine. If it fires at full load, every line in the city fuses solid. Permanently." },
    { who: 'wren', text: 'So. No lights.' },
    { who: 'kade', text: 'No lights. No phones, no trains, no hospitals. Nothing that connects to anything.' },
    { cam: { two: ['kade', 'wren'], d: 3.2, side: 1, h: 0.2 }, who: 'wren', expr: { wren: 'determined' }, do(c) { c.face('wren', 'kade'); c.face('kade', 'wren'); }, text: 'Then we go up there and unplug it.' },
    { who: 'kade', expr: { kade: 'neutral' }, text: "It isn't really a plug kind of—" },
    { cam: { on: 'wren', d: 1.3, side: 0.3 }, who: 'wren', expr: { wren: 'grumpy' }, text: '{kade}.' },
    { cam: { on: 'kade', d: 1.4, side: -0.3 }, who: 'kade', expr: { kade: 'smile' }, text: '...We go up there and unplug it.' },
    { cam: { two: ['kade', 'wren'], d: 3.2, side: 1, h: 0.2 }, who: 'wren', expr: { wren: 'neutral' }, text: "I need my good hook first. The mill's on the way." },
    { cam: [1.2, 0.45, -112, 1.6, 0.22, -113], who: 'fuse', do() { G.audio.sfx('pet'); }, text: '{fuse} has acquired a second wire nut. Nobody saw where from.' }
  ],
  finish() { for (let i = 0; i < 3; i++) G.world.powerZone(i, true); }
};

S.ch2_open = {
  setup(c) {
    G.story.sync = false; G.story.bobbin = false; c.show('bobbin', false);
    c.place('wren', 6.2, 3.35, 0); c.pose('wren', 'reach'); c.place('kade', 4.2, 2.2, 1.1); c.face('kade', 'wren');
    G.fuse.cineAt(3.4, 3.4, 2); G.audio.setMusic('story');
    G.world.level.props.cocoon.visible = true;
  },
  shots: [
    { cam: [-2, 3.2, -8, 5, 1.6, 3], to: [1.5, 2.2, -1.5, 5.6, 1.5, 3.2], dur: 8, card: ['Halloran Mill', "Wren's bench. Third window from the door."], wait: 5.5, fov: 48 },
    { cam: { on: 'wren', d: 1.7, side: 0.9, turn: 2.2 }, who: 'wren', expr: { wren: 'soft' }, text: "My nana's. Steel, hand-forged, older than this building." },
    { cam: { two: ['kade', 'wren'], d: 3.2, side: -1, h: 0.1 }, do(c) { c.face('wren', 'kade'); c.pose('wren', 'idle'); G.audio.sfx('hook', 0.6); }, text: 'She takes a crochet hook down from the wall. It has been ground to a point you could lose a fingertip on.' },
    { cam: { on: 'kade', d: 1.6, side: -0.4 }, who: 'kade', text: "That's a weapon." },
    { cam: { on: 'wren', d: 1.5, side: 0.4 }, who: 'wren', expr: { wren: 'smirk' }, text: "It's a size seven. Everything's a weapon if you're behind on a commission." },
    { cam: { two: ['kade', 'wren'], d: 3.4, side: -1, h: 0.15 }, who: 'kade', expr: { kade: 'neutral' }, pose: { kade: 'reach' }, text: 'Try something. Throw me the line.' },
    { fov: 46, pose: { wren: 'reachR' },
      do(c) {
        G.audio.sfx('silk'); c.later(0.5, () => { G.audio.sfx('combo'); G.fx.screenFlash('#ffffff', 0.35, 0.5); G.story.threadGlow = 1; });
        c.loop((dt, t) => { if (t > 0.5) { if (Math.random() < 0.1) c.zap(() => G.kade.handPos('L', _a), () => G.wren.handPos('R', _b), { life: 0.16, width: 0.07, color: Math.random() < 0.5 ? 'red' : 'blue', jag: 0.2 }); G.kade.model.setCharge(0.8); } });
      },
      text: 'She flicks the silk across the room. He catches it, and the whole length lights up, blue inside red, singing like a plucked string.' },
    { cam: { on: 'wren', d: 1.4, side: 0.4 }, who: 'wren', expr: { wren: 'surprised' }, pose: { wren: 'idle', kade: 'idle' }, text: 'I felt that. In my teeth.' },
    { cam: { on: 'kade', d: 1.5, side: -0.4 }, who: 'kade', expr: { kade: 'surprised' }, text: "Your silk's carrying my current. No loss at all. That shouldn't be possible." },
    { cam: { on: 'wren', d: 1.4, side: 0.4 }, who: 'wren', expr: { wren: 'soft' }, text: "It's the same thread, dummy. Your end and my end." },
    { cam: [5.4, 1.7, 3.3, 6.2, 1.4, 4.4], to: [5.7, 1.6, 3.6, 6.2, 1.4, 4.4], dur: 5, fov: 36,
      do(c) { const co = c.L().props.cocoon; c.loop((dt, t) => { co.rotation.z = Math.sin(t * 22) * 0.12 * Math.min(1, t); }); },
      text: 'In the basket on the bench, something that has been a cocoon for eleven weeks decides it has waited long enough.' },
    { cam: [4.6, 2.0, 2.4, 6.2, 1.9, 4.4], fov: 44,
      do(c) {
        const L = c.L(); L.props.cocoon.visible = false; G.audio.sfx('moth'); G.audio.sfx('silk');
        G.fx.burst(L.props.bench, 'white', { count: 40, speed: 3, life: 0.9, gravity: 1 }); G.fx.burst(L.props.bench, 'silk', { count: 20, speed: 2 });
        c.show('bobbin', true); G.bobbin.cineAt(6.2, 4.4, 2.0, 3); G.story.bobbin = true;
        c.loop((dt, t) => { const a = t * 2.2; G.bobbin.cineAt(5.4 + Math.sin(a) * 1.6, 3.4 + Math.cos(a) * 1.3, 2.1 + Math.sin(t * 3) * 0.3, a + Math.PI / 2); });
      },
      who: 'wren', expr: { wren: 'surprised', kade: 'surprised' }, text: '{bobbin}?!' },
    { cam: { on: 'kade', d: 1.6, side: -0.4 }, who: 'kade', expr: { kade: 'neutral' }, do(c) { c.loop((dt, t) => { const a = t * 2.2 + 2; G.bobbin.cineAt(5.4 + Math.sin(a) * 1.6, 3.4 + Math.cos(a) * 1.3, 2.1, a + Math.PI / 2); }); }, text: 'You named a cocoon.' },
    { cam: { on: 'wren', d: 1.5, side: 0.4 }, who: 'wren', expr: { wren: 'grin' }, text: 'I name everything. I named your van.' },
    { cam: { on: 'kade', d: 1.5, side: -0.4 }, who: 'kade', text: "...What's my van called?" },
    { cam: { on: 'wren', d: 1.3, side: 0.3 }, who: 'wren', expr: { wren: 'smile' }, text: 'Gerald.' },
    { cam: { on: 'kade', d: 1.9, side: 0.5, h: 0.2 },
      do(c) { c.loop(() => { G.kade.model.J.shL.getWorldPosition(_a); G.bobbin.cineAt(_a.x, _a.z, _a.y + 0.17, G.kade.yaw); }); G.audio.sfx('moth', 0.6); },
      text: 'The moth, which is the size of a cat, circles the room once and lands on the brightest thing in it. This is {kade}.' },
    { who: 'kade', expr: { kade: 'surprised' }, do(c) { c.loop(() => { G.kade.model.J.shL.getWorldPosition(_a); G.bobbin.cineAt(_a.x, _a.z, _a.y + 0.17, G.kade.yaw); }); }, text: "It's on me. {wren}. It's on me." },
    { cam: { on: 'wren', d: 1.4, side: 0.4 }, who: 'wren', expr: { wren: 'smile' }, text: "He likes you. Or you're a lamp. Probably the lamp thing." },
    { cam: [2.6, 0.5, 2.4, 3.4, 0.35, 3.4], fov: 40,
      do(c) { G.bobbin.cineAt(3.5, 3.9, 0.55, 3.6); c.later(1.8, () => { G.audio.sfx('zap', 0.5); G.fx.burst(V3(3.4, 0.3, 3.5), 'elec', { count: 14, speed: 3 }); G.fx.burst(V3(3.5, 0.5, 3.8), 'white', { count: 14, speed: 1.2, gravity: 0.5 }); }); },
      text: '{fuse} inspects the newcomer. {bobbin} dusts him, with dignity. {fuse} sneezes a small bolt of lightning.' },
    { cam: [0, 2, 4, 0, 1.6, -14], to: [0, 1.8, 1, 0, 1.4, -14], dur: 5, fov: 44, sfx: 'shieldOff', music: 'calm',
      do(c) { G.fx.shake(0.4); c.place('kade', 1.4, 3, Math.PI); c.place('wren', -1.2, 3.4, Math.PI); G.bobbin.cineAt(-1.6, 3.2, 1.7, Math.PI); },
      who: 'kade', expr: { kade: 'determined', wren: 'grumpy' }, text: 'Company.' },
    { cam: { on: 'wren', d: 1.4, side: 0.4 }, who: 'wren', text: 'In my mill? With my warp half-dressed? Oh, absolutely not.' }
  ],
  finish(c) { G.story.sync = true; G.story.bobbin = true; c.show('bobbin', true); c.L().props.cocoon.visible = false; G.kade.model.setCharge(0.3); G.story.threadGlow = 0; }
};

S.ch2_end = {
  setup(c) { c.place('kade', -8.4, -93.6, -Math.PI / 2); c.pose('kade', 'idle'); c.place('wren', -0.9, -100.2, Math.PI); G.fuse.cineAt(-7.2, -92.5, 1); G.bobbin.cineAt(0.4, -100.6, 2.4, 0); G.audio.setMusic('sad'); },
  shots: [
    { cam: [3, 2.4, -88, -4, 1.6, -98], to: [1, 2.0, -90, -6, 1.6, -96], dur: 8, fov: 50, text: "The dye room. Nobody has worked back here in years." },
    { cam: { on: 'kade', d: 1.8, side: 0.9, turn: 1.9 }, who: 'kade', expr: { kade: 'neutral' }, text: 'These are line crews. Thirty years of them. ...I know him.' },
    { who: 'kade', expr: { kade: 'sad' }, text: '{vale}. He trained half the linemen in this city. He trained me.' },
    { cam: { on: 'wren', d: 2.0, side: 0.8, turn: 2.4 }, who: 'wren', do(c) { c.face('wren', 'kade'); }, expr: { wren: 'neutral' }, text: "And he's the one on the speakers." },
    { cam: { on: 'kade', d: 1.6, side: -0.5, turn: 1.4 }, who: 'kade', do(c) { c.face('kade', 'wren'); }, text: "His wife worked here. Ilse. A weaver. There was a fire at Nine, years back. A line he'd signed off on failed. He was on the phone with her when it went dead." },
    { cam: [2.2, 1.7, -99.2, -0.6, 1.5, -101.6], fov: 44, who: 'wren', expr: { wren: 'soft' }, do(c) { c.place('wren', -0.9, -100.2, Math.PI); c.walk('kade', 0.9, -100.0, 3); }, text: '{kade}. Come and look at this.' },
    { cam: [-3.2, 1.9, -98.2, 0, 1.6, -102], to: [-2.6, 1.8, -98.6, 0, 1.6, -102], dur: 9, fov: 42, who: 'wren', do(c) { c.pose('wren', 'reach'); }, text: "This is her loom. It's still dressed. Red warp, every end tied on." },
    { who: 'wren', expr: { wren: 'sad' }, pose: { wren: 'idle' }, text: "You don't leave a loom strung unless you mean to come back to it." },
    { cam: { on: 'wren', d: 1.5, side: 0.7, turn: 2.6, h: -0.2, up: -0.3 }, pose: { wren: 'reach' }, do(c) { c.later(1.4, () => { G.audio.sfx('silk', 0.5); G.fx.burst(G.wren.handPos('L', V3()), 'silk', { count: 8, speed: 0.8 }); }); }, text: 'She unties one red thread from the loom, winds it around two fingers, and puts it in her pocket.' },
    { cam: { two: ['kade', 'wren'], d: 3.2, side: -1, h: 0.2 }, who: 'wren', pose: { wren: 'idle' }, do(c) { c.face('wren', 'kade'); c.face('kade', 'wren'); }, text: "He isn't cutting the city off because he hates it. He's doing it because he lost his other end." },
    { cam: { on: 'kade', d: 1.5, side: -0.4 }, who: 'kade', expr: { kade: 'determined' }, text: "That doesn't make it right." },
    { cam: { on: 'wren', d: 1.4, side: 0.4 }, who: 'wren', expr: { wren: 'grumpy' }, text: "No. It makes it sad. I hate when it's sad. It is so much easier to hit things when they aren't sad." },
    { cam: { on: 'kade', d: 1.5, side: -0.4 }, who: 'kade', expr: { kade: 'soft' }, music: 'story', text: "You can hit his robots. They aren't sad." },
    { cam: { on: 'wren', d: 1.4, side: 0.4 }, who: 'wren', expr: { wren: 'smirk' }, text: 'See, this is why I keep you.' }
  ]
};

S.ch3_open = {
  setup(c) { c.place('kade', 1.4, 4, Math.PI); c.place('wren', -1.2, 4.4, Math.PI); G.fuse.cineAt(2.4, 3, 3); G.bobbin.cineAt(-1.8, 4.2, 1.8, Math.PI); G.audio.setMusic('calm'); },
  shots: [
    { cam: [0, 12, 16, 0, 18, -170], to: [0, 4, 9, 0, 14, -170], dur: 9, fov: 46, card: ['Substation Nine', 'Forty thousand volts, and the rain will not stop.'], wait: 6 },
    { cam: { two: ['kade', 'wren'], d: 3.4, side: 1, h: 0.2 }, who: 'kade', do(c) { c.face('kade', 'wren'); c.face('wren', 'kade'); }, expr: { kade: 'determined' }, text: "Stay off the gravel pads, don't touch anything ceramic, and if your hair stands up—" },
    { cam: { on: 'wren', d: 1.4, side: 0.4 }, who: 'wren', expr: { wren: 'grumpy' }, text: 'My hair has been standing up for three hours, {kade}.' },
    { cam: { on: 'kade', d: 1.5, side: -0.4 }, who: 'kade', expr: { kade: 'neutral' }, text: "The generators still hold a charge. If I hit one, it dumps everything it's got into whatever is standing next to it." },
    { cam: { on: 'wren', d: 1.4, side: 0.4 }, who: 'wren', expr: { wren: 'smirk' }, text: 'And the puddles?' },
    { cam: { two: ['kade', 'wren'], d: 3.0, side: 1, h: 0.2 }, who: 'kade', text: 'Conduct.' },
    { who: 'wren', text: 'And me?' },
    { who: 'kade', expr: { kade: 'smile' }, text: '...Jump.' },
    { cam: [0, 1.8, 2, 6, 3, -22], to: [0, 1.8, 0, -6, 2, -24], dur: 3.5, fov: 50, sfx: 'tele',
      do(c) { c.place('kade', 1.4, 4, Math.PI); c.place('wren', -1.2, 4.4, Math.PI); for (let i = 0; i < 3; i++) c.later(i * 0.5, () => { const p = V3(8 - i * 7, 1.6, -22 - i * 2); G.fx.burst(p, 'amber', { count: 16, speed: 7, dir: V3(-1, -0.3, 0), spread: 0.4 }); G.audio.sfx('dodge'); }); },
      text: 'Something fast goes over the fence. Then two more.' },
    { cam: { on: 'wren', d: 1.5, side: 0.4 }, who: 'wren', expr: { wren: 'neutral' }, text: 'Those are new.' },
    { cam: { on: 'kade', d: 1.5, side: -0.4 }, who: 'kade', expr: { kade: 'determined' }, text: 'Shearers. Line-clearance units. They cut cable for a living.' },
    { cam: { on: 'wren', d: 1.4, side: 0.4 }, who: 'wren', expr: { wren: 'grumpy' }, text: "If they cut my silk, I'm billing someone." }
  ]
};

S.ch3_end = {
  setup(c) {
    c.place('kade', 1.1, -108.5, Math.PI); c.place('wren', -1.1, -108.8, Math.PI); c.show('vale', true); c.place('vale', 0, -114.5, 0);
    G.vale.cine.pose = 'idle'; G.fuse.cineAt(2.6, -107, 3); G.bobbin.cineAt(-1.7, -108.4, 1.8, Math.PI); G.audio.setMusic('sad'); G.story.threadGlow = 0.3;
  },
  shots: [
    { cam: [0, 1.4, -104, 0, 2.2, -115], to: [0, 1.7, -106.5, 0, 2.0, -115], dur: 10, fov: 44, text: 'The foot of the tower. He is waiting for them with the rain running off him, as if he has been standing there all night.' },
    { cam: { on: 'vale', d: 2.2, side: 0.5, h: -0.2 }, who: 'vale', text: '{kade}. You always did clean work. Good terminations.' },
    { cam: { on: 'kade', d: 1.6, side: -0.4 }, who: 'kade', expr: { kade: 'determined' }, text: 'Oren. Shut it down.' },
    { cam: { on: 'vale', d: 1.8, side: 0.4, h: -0.15 }, who: 'vale', text: 'I watched you on the street cameras. She tied a string around your wrist, and you let her.' },
    { who: 'vale', text: "Do you know what that is, on a circuit? That's a fuse. That is the place you have chosen to break." },
    { cam: { on: 'wren', d: 1.5, side: 0.4 }, who: 'wren', expr: { wren: 'grumpy' }, text: "It's a merino-silk blend, actually, and it's the place he's chosen to be held together, you enormous sad lamp-post." },
    { cam: { over: 'wren', on: 'vale', d: 1.4 }, who: 'vale', text: 'One of you will be on the phone, one day, when the line goes dead. I am sparing you that.' },
    { cam: { two: ['kade', 'wren'], d: 4.6, side: 1, h: 0.5 }, fov: 48, music: 'off',
      do(c) {
        c.place('vale', 0, -109.6, 0); G.vale.cine.pose = 'point'; G.vale.model.setShears(0.5);
        G.audio.sfx('dodge'); c.later(0.25, () => {
          G.vale.model.setShears(0.0); G.audio.sfx('snip'); G.fx.screenFlash('#ffffff', 0.8, 0.5); G.fx.shake(0.6); G.fx.hitstop(0.2);
          G.story.threadCut = true; G.story.threadGlow = 0;
          G.kade.model.setDark(true); G.wren.model.setDark(true);
          G.fx.burst(V3(0, 1.1, -108.6), 'silk', { count: 30, speed: 3, gravity: 6 });
          c.pose('kade', 'hurt'); c.pose('wren', 'hurt'); c.expr('kade', 'hurt'); c.expr('wren', 'hurt');
        });
      },
      text: "The shears close once. It's a very small sound." },
    { cam: { two: ['kade', 'wren'], d: 3.4, side: 1, h: 0.0, up: -0.3 }, pose: { kade: 'kneel', wren: 'kneel' }, text: 'The hum stops. His rig goes dark. Her silk falls out of the air like any other string.' },
    { cam: { on: 'vale', d: 2.4, side: -0.6, h: -0.4 }, who: 'vale', do(c) { G.vale.cine.pose = 'idle'; }, text: 'There. Now nothing can be taken from you.' },
    { cam: [0, 3, -102, 0, 1, -110], to: [0, 4.5, -99, 0, 1, -110], dur: 12, fov: 46, music: 'sad', wait: 3.2, do(c) { c.show('vale', false); c.pose('kade', 'sit'); c.pose('wren', 'sit'); c.place('kade', 1.3, -108.5, -2.4); c.place('wren', -1.3, -108.8, 2.6); G.fuse.model.root.visible = false; } },
    { cam: { on: 'wren', d: 1.7, side: 0.5, h: 0.2 }, who: 'wren', expr: { wren: 'sad', kade: 'sad' }, text: "I can't feel it. It's just... string." },
    { cam: { on: 'kade', d: 1.7, side: -0.5, h: 0.2 }, who: 'kade', text: "Rig's dead. I'm a guy in a vest full of rocks." },
    { cam: { on: 'wren', d: 1.6, side: 0.5, h: 0.2 }, who: 'wren', text: 'You were always a guy in a vest full of rocks.' },
    { who: 'wren', expr: { wren: 'soft' }, do(c) { c.face('wren', 'kade'); }, text: 'I liked that guy first.' },
    { cam: { on: 'kade', d: 1.5, side: -0.4, h: 0.15 }, who: 'kade', text: "He was right about one thing. It is where I'd break. If something happened to you, I wouldn't build a tower. I'd just stop. A house with the breaker off." },
    { cam: { on: 'wren', d: 1.4, side: 0.4, h: 0.15 }, who: 'wren', do(c) { c.face('kade', 'wren'); }, text: "Hey. Look at me. A thread isn't strong because nobody can cut it. Anyone with scissors can cut a thread." },
    { who: 'wren', expr: { wren: 'determined' }, text: "It's strong because somebody sits down and ties it again." },
    { cam: [0.6, 0.5, -106.2, 0, 0.3, -107.6], fov: 40, who: 'fuse', do(c) { G.fuse.model.root.visible = true; G.fuse.cineAt(0, -107.6, 0.3); G.audio.sfx('pet'); G.fx.burst(V3(0, 0.3, -107.6), 'silk', { count: 8, speed: 1 }); }, text: '{fuse} arrives: soaked, enormously pleased with himself, and dragging two metres of red yarn.' },
    { cam: { on: 'kade', d: 1.5, side: -0.4, h: 0.15 }, who: 'kade', expr: { kade: 'soft' }, text: 'He fetched it.' },
    { cam: { on: 'wren', d: 1.4, side: 0.4, h: 0.15 }, who: 'wren', expr: { wren: 'smile' }, text: 'Your thieving noodle fetched it.' },
    { cam: { two: ['kade', 'wren'], d: 2.8, side: 1, h: 0.0, up: -0.2 }, who: 'wren', pose: { wren: 'reach', kade: 'reach' }, do(c) { c.place('kade', 0.75, -108.6, -Math.PI / 2); c.place('wren', -0.75, -108.6, Math.PI / 2); c.pose('kade', 'kneel'); c.pose('wren', 'kneel'); }, text: 'Square knot. Right over left, left over right. Nana said it never slips.' },
    { who: 'kade', expr: { kade: 'determined' }, text: 'And a splice. Strip the ends, twist, bond. The joint comes out stronger than the line ever was.' },
    { who: 'wren', expr: { wren: 'soft' }, text: 'Then do your half.' },
    { fov: 40, music: 'story',
      do(c) {
        G.audio.sfx('combo'); G.audio.sfx('powerOn'); G.fx.screenFlash('#ffd6de', 0.7, 0.9); G.fx.shake(0.3);
        G.story.threadCut = false; G.story.knot = true; G.story.threadGlow = 1;
        G.kade.model.setDark(false); G.wren.model.setDark(false); G.kade.model.setCharge(1);
        const mid = V3(0, 0.9, -108.6); G.fx.burst(mid, 'silk', { count: 50, speed: 5 }); G.fx.burst(mid, 'elec', { count: 50, speed: 6 }); G.fx.ring(mid, { color: 0xff5a6e, r0: 0.2, r1: 6, life: 0.8 });
        G.bobbin.cineAt(0, -108.6, 1.25, 0);
        c.loop((dt, t) => { G.story.threadGlow = 0.7 + Math.sin(t * 6) * 0.3; if (Math.random() < 0.1) G.fx.burst(mid, Math.random() < 0.5 ? 'silk' : 'elec', { count: 3, speed: 1.5 }); });
      },
      text: 'Her knot. His spark. The thread comes back brighter than before: red, wound through with blue. {bobbin} lands on it, and approves.' },
    { cam: { on: 'kade', d: 1.6, side: -0.4 }, who: 'kade', pose: { kade: 'idle', wren: 'idle' }, expr: { kade: 'determined' }, text: "Let's go and get our city back." },
    { cam: { on: 'wren', d: 1.4, side: 0.4 }, who: 'wren', expr: { wren: 'grin' }, text: "After you. You're the lamp." }
  ],
  finish(c) { G.story.threadCut = false; G.story.knot = true; G.story.threadGlow = 0; G.kade.model.setDark(false); G.wren.model.setDark(false); c.show('vale', false); G.fuse.model.root.visible = true; }
};

S.ch4_open = {
  setup(c) { c.place('kade', 1.4, 12, Math.PI); c.place('wren', -1.3, 12.4, Math.PI); c.show('vale', true); c.place('vale', 0, -5, 0); G.vale.cine.pose = 'idle'; G.fuse.cineAt(2.6, 13, 3); G.bobbin.cineAt(-1.9, 12.2, 1.8, Math.PI); G.audio.setMusic('sad'); },
  shots: [
    { cam: [14, 9, 26, 0, 9, -29], to: [4, 3, 18, 0, 6, -29], dur: 9, fov: 50, card: ['The Null Coil', 'Ninety seconds from full load.'], wait: 6 },
    { cam: { on: 'vale', d: 2.4, side: 0.6, h: -0.3 }, who: 'vale', text: 'I cut that.' },
    { cam: { on: 'wren', d: 1.5, side: 0.4 }, who: 'wren', expr: { wren: 'smirk' }, text: "Yeah. We tied it back. It's sort of the whole point of thread." },
    { cam: { on: 'vale', d: 2.0, side: -0.5, h: -0.2 }, who: 'vale', text: 'Then I will cut it as many times as it takes.' },
    { cam: { on: 'kade', d: 1.5, side: -0.4 }, who: 'kade', expr: { kade: 'determined' }, text: "And we'll tie it once more than that." },
    { cam: [3.5, 1.2, -1.5, 0, 1.7, -5], to: [2.6, 1.6, -2.4, 0, 1.6, -5], dur: 8, fov: 40, do(c) { G.vale.cine.pose = 'point'; G.vale.model.setShears(0.45); G.audio.sfx('snip', 0.5); }, text: "He is wearing a lineman's insulating suit: ceramic, head to foot. Lightning slides straight off it. Silk does not." },
    { cam: { two: ['kade', 'wren'], d: 3.0, side: 1, h: 0.2 }, who: 'wren', expr: { wren: 'determined' }, music: 'boss', text: "I'll get his coat off." },
    { who: 'kade', expr: { kade: 'neutral' }, text: "That is not how I'd have put it." },
    { who: 'wren', expr: { wren: 'grin' }, text: 'Focus, {kade}.' }
  ],
  finish(c) { G.vale.model.setShears(0.08); }
};

S.ending = {
  setup(c) {
    c.show('vale', true); c.place('vale', 0, -6, 0); G.vale.cine.pose = 'kneel'; G.vale.model.setExpression('sad');
    c.place('kade', 1.2, 2, Math.PI); c.place('wren', -1.2, 2.4, Math.PI); G.fuse.cineAt(2.6, 3.4, 3); G.bobbin.cineAt(-1.8, 2.4, 1.8, Math.PI);
    G.audio.setMusic('boss'); G.kade.model.setCharge(1);
  },
  shots: [
    { cam: [0, 2, 10, 0, 16, -29], to: [0, 1.6, 7, 0, 20, -29], dur: 8, fov: 52, do(c) { c.loop((dt, t) => { G.fx.shake(0.05); if (Math.random() < 0.15) c.zap(V3(U.rand(-8, 8), U.rand(8, 26), -29), V3(U.rand(-16, 16), 0, U.rand(-16, 4)), { life: 0.2, color: 'amber', width: 0.4, jag: 1.2 }); }); }, sfx: 'thunder', text: 'The Coil screams. Ninety seconds of stolen load, and nowhere left for it to go.' },
    { cam: { on: 'kade', d: 1.6, side: -0.4 }, who: 'kade', expr: { kade: 'determined' }, do(c) { c.loop(() => G.fx.shake(0.04)); }, text: "It's going to discharge. All of it. If that goes into the grid, it fuses everything he wanted fused." },
    { cam: { on: 'wren', d: 1.5, side: 0.4 }, who: 'wren', expr: { wren: 'determined' }, text: 'Can you ground it?' },
    { cam: { on: 'kade', d: 1.5, side: -0.4 }, who: 'kade', text: "Through me? It's too much for one line." },
    { cam: { on: 'wren', d: 1.3, side: 0.3 }, who: 'wren', expr: { wren: 'soft' }, text: 'Then use two.' },
    { cam: [5, 1.4, 6, 0, 8, -26], to: [6, 1.8, 8, 0, 9, -26], dur: 8, fov: 50, pose: { wren: 'reachR', kade: 'brace' },
      do(c) {
        G.audio.sfx('silk'); c.later(0.35, () => G.audio.sfx('hook'));
        const tip = V3(0, 9, -26);
        c.loop((dt, t) => { if (Math.random() < 0.25) c.zap(() => G.wren.handPos('R', _a), tip, { life: 0.12, color: 'red', width: 0.09, jag: 0.15 }); if (Math.random() < 0.2) c.zap(() => G.kade.handPos('R', _a), () => G.wren.handPos('R', _b), { life: 0.12, color: 'blue', width: 0.12, jag: 0.15 }); });
      },
      text: 'She throws the hook. It bites deep into the Coil. He takes the silk in both hands.' },
    { cam: [-9, 3, 12, 0, 6, -20], to: [-16, 7, 17, 0, -10, -60], dur: 12, fov: 56, music: 'win',
      do(c) {
        const L = c.L(); G.audio.sfx('thunder'); G.audio.sfx('powerOn'); G.fx.screenFlash('#ffffff', 1, 1.6); G.fx.shake(1);
        L.coilOff = true; L.coil.glow.color.setRGB(0.25, 0.25, 0.3); L.coil.light.intensity = 0; L.cityTarget = 1; L.dawnTarget = 1; L.stormy = false; if (L.rain) L.group.remove(L.group.children.find(o => o.isLineSegments));
        L.rain = null; G.story.threadGlow = 1;
        const tip = V3(0, 9, -26);
        c.loop((dt, t) => { if (t < 2.5 && Math.random() < 0.6) { c.zap(tip, () => G.wren.handPos('R', _a), { life: 0.15, color: 'mix', width: 0.22, jag: 0.5 }); c.zap(() => G.kade.pos.clone().setY(0.1), V3(U.rand(-19, 19), 0, U.rand(-19, 19)), { life: 0.15, width: 0.25 }); } G.kade.model.setCharge(Math.max(0.3, 1 - t * 0.15)); });
      },
      text: 'The whole load of the city goes down one red thread and through one stubborn electrician. And instead of fusing the lines, it lights them.' },
    { cam: [-17, 6, 16, 30, -40, -120], to: [-19, 7, 12, -40, -50, -120], dur: 14, fov: 60, pose: { wren: 'idle', kade: 'idle' }, text: 'District by district. Street by street. Lantern Street last of all.' },
    { cam: { on: 'vale', d: 2.0, side: 0.5, h: 0.1 }, who: 'vale', do(c) { c.place('kade', 1.1, -2.6, Math.PI); c.place('wren', -1.1, -2.8, Math.PI); }, text: '...It held.' },
    { cam: { on: 'wren', d: 1.5, side: 0.4 }, who: 'wren', expr: { wren: 'soft', kade: 'soft' }, text: "It's already been cut once tonight. That's why it held." },
    { cam: { two: ['wren', 'vale'], d: 3.0, side: -1, h: 0.1, up: -0.3 }, pose: { wren: 'reach' }, do(c) { c.later(1, () => G.fx.burst(G.wren.handPos('L', V3()), 'silk', { count: 8, speed: 0.6 })); }, text: 'She takes something from her pocket: one red warp thread, wound in a figure-eight.' },
    { cam: { on: 'wren', d: 1.4, side: 0.4 }, who: 'wren', text: 'This was still on her loom. Every end tied. She meant to come back to it, Oren.' },
    { cam: { on: 'vale', d: 1.6, side: -0.4, h: 0.1 }, who: 'vale', pose: { wren: 'idle' }, text: 'I never could go into that room.' },
    { cam: { on: 'kade', d: 1.5, side: -0.4 }, who: 'kade', text: "There's a lot of line in this city that needs splicing by morning. I know a man who taught me how." },
    { cam: { on: 'vale', d: 1.5, side: 0.3, h: -0.1, up: -0.25 }, text: "He doesn't answer. But he closes his hand around the thread." },
    { cam: [0, 1.5, 12.6, 0, 0.9, 17.6], to: [0, 1.25, 13.6, 0, 0.9, 17.6], dur: 14, fov: 46,
      do(c) { c.show('vale', false); c.place('kade', 0.55, 17.4, 0); c.place('wren', -0.5, 17.4, 0); c.pose('kade', 'sit'); c.pose('wren', 'sit'); G.fuse.cineAt(1.4, 17.2, 0.4); G.bobbin.cineAt(-1.2, 17.6, 1.2, 0.4); G.story.threadGlow = 0.5; G.kade.model.setCharge(0.25); },
      who: 'wren', expr: { wren: 'smile', kade: 'neutral' }, text: 'So. You owe me a festival.' },
    { who: 'kade', expr: { kade: 'smile' }, text: "I owe you a sleeve's worth of time, apparently." },
    { cam: [-1.6, 1.0, 19.6, 0, 0.95, 17.4], to: [-1.2, 1.0, 19.9, 0, 0.95, 17.4], dur: 12, fov: 40, who: 'wren', do(c) { c.face('wren', 'kade'); c.face('kade', 'wren'); }, expr: { wren: 'smirk' }, text: "Two sleeves. I'm making you a sweater. It is going to be hideous, and you are going to wear it." },
    { who: 'kade', expr: { kade: 'soft' }, text: 'Is it red?' },
    { who: 'wren', expr: { wren: 'grin' }, text: "Obviously it's red." },
    { cam: [3.4, 0.6, 18.6, 1.2, 0.5, 17.4], fov: 44, who: 'narr',
      do(c) { G.audio.sfx('pet'); c.loop((dt, t) => { G.fuse.cineAt(1.4 + t * 1.3, 17.2 - t * 0.8, -1); G.bobbin.cineAt(-1.2 - t * 0.5, 17.6 + t * 0.2, 1.2 + t * 0.9, 0.4); }); },
      text: '{fuse} steals the yarn. {bobbin}, with tremendous dignity, flies directly into the nearest lit lantern.' },
    { cam: { on: 'wren', d: 1.5, side: 0.4, h: 0.1 }, who: 'wren', expr: { wren: 'surprised' }, text: '{bobbin}, NO—' },
    { cam: [0, 2.2, 10, 0, 1.2, 17.4], to: [0, 9, -4, 0, 0, 30], dur: 12, fov: 50, expr: { wren: 'smile', kade: 'smile' }, do(c) { c.face('wren', 'kade'); c.face('kade', 'wren'); G.story.threadGlow = 1; }, card: ['Red Thread, Live Wire', 'The end.'], wait: 9 }
  ]
};

/* ------------------------------------------------------------------- barks */
const BARKS = {
  swapWren: [[['wren', 'My turn. Try to keep up.']], [['wren', 'Tag. Go sit down, sparkplug.']], [['wren', 'Watch and learn. Mostly watch.']]],
  swapKade: [[['kade', 'On it.']], [['kade', 'Stand clear.']], [['kade', 'Let me see the problem.']]],
  kadeHurt: [[['wren', 'Was that the plan? Getting punched?'], ['kade', "It's piezoelectric. It's a feature."]], [['wren', "You're supposed to dodge those!"]], [['kade', "Good. I needed the charge."]]],
  wrenHurt: [[['kade', '{wren}! You good?'], ['wren', 'Ow. Rude.']], [['wren', 'That was my good jacket.']], [['kade', 'Behind you!']]],
  liveWire: [[['wren', "Thread's set. Light it up!"], ['kade', "Power's on."]], [['wren', "He's all yours, sparky."]], [['kade', 'Nice line. Mind your fingers.']]],
  pincushion: [[['wren', 'Hold still. This is delicate work.']], [['wren', 'Pinned and basted.']], [['kade', 'Remind me never to annoy you.']]],
  shieldOff: [[['wren', 'Yoink.']], [['wren', "That's mine now."]], [['kade', "That's it. Now it's just a big appliance."]]],
  insulated: [[['kade', "It's ceramic. I can't get through it."], ['wren', 'Then let me take it off him.']], [['kade', 'Insulated. {wren}, your hook!']]],
  absorb: [[['kade', 'Return to sender.']], [['kade', "Thanks. I'll use that."]], [['wren', 'Did you just catch that?']]],
  parry: [[['wren', 'Measure twice—']], [['wren', 'Nope.']], [['wren', 'Sixty inches of no.']]],
  fuse: [[['kade', '{fuse}! Good boy!']], [['wren', '...did he just bite a robot?']], [['kade', "That's my apprentice."]]],
  bobbin: [[['wren', "Get 'em, {bobbin}!"]], [['wren', "That's my moth."]], [['kade', "They're slowing down. Whatever he's shedding, it works."]]],
  waveClear: [[['kade', 'Clear. Next panel.']], [['wren', "And that's a finished row."]], [['kade', "That's that circuit closed."]], [['wren', 'Next!']]],
  kadeDown: [[['wren', "{kade}! Get up, you big lump. I'm holding your end!"]]],
  wrenDown: [[['kade', "{wren}! Hold on. I've got your end."]]],
  revive: [[['wren', 'Told you. Never slips.']], [['kade', 'Back on the line.']]],
  node: [[['kade', 'Jump-started.']], [['kade', 'That one still had a charge.']], [['wren', 'Okay, do that again.']]],
  ult: [[['wren', "Thread's set!"], ['kade', "Power's on."]], [['kade', 'Together.'], ['wren', 'Obviously.']]],
  cut: [[['wren', "He cut it. I can't reach you!"], ['kade', "Hold your end. I'm holding mine."]]],
  retied: [[['wren', 'Tied. Again.']], [['kade', 'Spliced. Stronger.']]],
  boss50: [[['vale', "You don't understand what I am sparing you."], ['wren', 'Ilse strung a loom with red warp, Oren. She was not afraid of thread!']]],
  pylons: [[['kade', "Those pylons are feeding him. Ceramic caps. I can't touch them."], ['wren', 'Caps off. Got it. Then you fry them.']]],
  exposed: [[['wren', "His coat's off. Now, {kade}!"]], [['kade', 'Bare conductor. Stand clear.']]],
  lowHp: [[['wren', 'Swap out! Catch your breath.']], [['kade', "Tag me in. You're hurt."]]]
};
const barkState = { cool: 0, queue: [], t: 0, el: null, last: {} };
G.story.bark = function (key, force) {
  const pool = BARKS[key]; if (!pool) return;
  if (!force && (barkState.cool > 0 || barkState.queue.length)) return;
  let pick = U.pick(pool); if (pool.length > 1 && pick === barkState.last[key]) pick = U.pick(pool);
  barkState.last[key] = pick;
  barkState.queue = pick.slice(); barkState.t = 0; barkState.cool = force ? 5 : 9;
};
G.story.updateBarks = function (rawDt) {
  const b = barkState; if (!b.el) b.el = document.getElementById('bark');
  b.cool -= rawDt; b.t -= rawDt;
  if (b.t <= 0) {
    if (b.queue.length) {
      const [who, text] = b.queue.shift();
      const col = who === 'kade' ? 'var(--blue)' : (who === 'wren' ? 'var(--red-hot)' : 'var(--amber)');
      b.el.innerHTML = '<b style="color:' + col + '">' + N[who] + '</b>' + text.replace(/\{(\w+)\}/g, (m, k) => N[k] || m);
      b.el.classList.add('on'); b.t = 1.4 + text.length * 0.045;
    } else b.el.classList.remove('on');
  }
};
G.story.clearBarks = function () { barkState.queue = []; barkState.t = 0; if (barkState.el) barkState.el.classList.remove('on'); };
})();
