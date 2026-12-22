/* main.js — boot, the frame loop, the camera, and the flow of a chapter: cutscene → fights → cutscene → workbench. */
(function () {
'use strict';
const G = window.G, U = G.U, W = G.world, fx = G.fx, N = G.CFG.names;
const V3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
const _a = V3(), _b = V3();

/* ---- lights ----
   In a forward renderer every point light is paid for by every lit pixel, and a change in how many there are recompiles
   every shader (a hitch). So only a fixed handful of real point lights render. Each frame they are handed to whichever
   lamps, flashes and glows matter most near the action; all the others exist only as data (moved to a layer the
   camera doesn't see). Lamps fade between slots, so nothing pops. */
const HIDDEN = 31;
const lightPool = G.lightPool = {
  slots: [], K: 0, cands: [], frame: 0,
  init(scene) {
    for (let i = 0; i < 8; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 2); l.userData.real = true; scene.add(l); this.slots.push({ light: l, src: null, k: 0 }); }
  },
  setCount(k) { this.K = k; this.slots.forEach((s, i) => { s.light.visible = i < k; if (i >= k) s.src = null; }); },
  update(raw) {
    const f = G.focus, C = this.cands, id = ++this.frame; C.length = 0;
    G.scene.traverseVisible(o => {
      if (!o.isPointLight || o.userData.real) return;
      const u = o.userData; if (!u.wp) { u.wp = V3(); o.layers.set(HIDDEN); }
      if (o.intensity <= 0.01) return;
      const d2 = o.getWorldPosition(u.wp).distanceToSquared(f);
      u.score = o.intensity / (1 + d2 * 0.04) * (u.instant ? 6 : 1); u.seen = id; C.push(o);
    });
    const K = this.K, S = this.slots;
    for (let i = 0; i < K; i++) if (S[i].src && S[i].src.userData.seen === id) S[i].src.userData.score *= 1.35;   // hysteresis
    C.sort((a, b) => b.userData.score - a.userData.score);
    const n = Math.min(K, C.length), fade = raw * 3.5;
    for (let i = 0; i < n; i++) C[i].userData.want = id;
    for (let i = 0; i < K; i++) {
      const s = S[i]; if (!s.src) continue;
      const u = s.src.userData;
      if (u.seen !== id) { s.src = null; continue; }                                   // switched off, hidden or gone
      if (u.want === id) s.k = Math.min(1, s.k + fade); else if ((s.k -= fade) <= 0) s.src = null;
    }
    for (let i = 0; i < n; i++) {
      const o = C[i]; let slot = null, worst = Infinity;
      for (let j = 0; j < K; j++) { if (S[j].src === o) { slot = -1; break; } if (!S[j].src && !slot) slot = S[j]; }
      if (slot === -1) continue;
      if (!slot && o.userData.instant) for (let j = 0; j < K; j++) { const sc = S[j].src.userData; if (!sc.instant && sc.score < worst) { worst = sc.score; slot = S[j]; } }
      if (slot) { slot.src = o; slot.k = o.userData.instant ? 1 : 0; }
    }
    for (let i = 0; i < K; i++) {
      const s = S[i], l = s.light;
      if (!s.src) { l.intensity = 0; continue; }
      const o = s.src; l.position.copy(o.userData.wp); l.color.copy(o.color); l.distance = o.distance; l.decay = o.decay; l.intensity = o.intensity * s.k;
    }
  }
};

const main = G.main = {
  last: 0, busy: false, run: null, focusPos: V3(), slowFor: 0, lookIdle: 0, composer: null, bloom: null, titleT: 0,
  resScale: 1, ftAvg: 1 / 60, ftBest: 1 / 60, resT: 0, upT: 0,

  boot() {
    const hot = window.claude && window.claude.hot;
    const start = data => { G.save.load(data && data.chapter ? data : null); this.init(); };
    try { if (hot && hot.snapshot) hot.snapshot(() => G.save.data); } catch (e) {}
    if (hot && hot.ready) hot.ready(start); else start(hot && hot.data ? hot.data : null);
  },

  init() {
    const canvas = document.getElementById('game');
    // no multisampling on the canvas itself: on Medium/High the scene is anti-aliased in the post-processing target
    // instead, and a multisampled canvas would just be a second full-screen buffer to resolve every frame
    const r = G.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.25;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.debug.checkShaderErrors = false;   // asking for each shader's error log makes the browser wait for it to finish compiling
    // Integrated graphics (most laptops, where the browser usually runs) are short on memory bandwidth, and multisampled
    // anti-aliasing on a high-precision buffer is the most expensive thing in a frame there: measured on Intel UHD it
    // cost 7 ms of an 18 ms frame. Those get FXAA instead, a single cheap pass. Dedicated GPUs keep MSAA on High.
    const gl = r.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
    this.gpuName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    this.integrated = !/nvidia|geforce|rtx|gtx|quadro|radeon\s*(rx|pro)|arc\(tm\) a\d|arc a\d/i.test(this.gpuName) || /swiftshader|llvmpipe|basic render/i.test(this.gpuName);
    G.scene = new THREE.Scene();
    G.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 1200);
    G.cam = { yaw: 0, pitch: 0.26, dist: 5.8 }; G.focus = V3();
    this.fill = new THREE.PointLight(0xdfe6ff, 0, 16, 1.5); this.fill.userData.real = true; G.scene.add(this.fill);
    lightPool.init(G.scene);
    fx.init(G.scene); G.game.init(); G.cine.init(); G.ui.init(); G.input.init(canvas);
    this.applyQuality();
    window.addEventListener('resize', () => this.resize());
    // any first click or key wakes the audio
    const wake = () => { G.audio.init(); if (G.state === 'title') G.audio.setMusic('menu'); };
    window.addEventListener('pointerdown', wake); window.addEventListener('keydown', wake);
    document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') this.pause(); });
    this.toTitle(true);
    requestAnimationFrame(t => this.frame(t));
  },

  /* ---- graphics quality ---- */
  applyQuality() {
    const q = G.save.data.settings.quality, r = G.renderer, w = window.innerWidth, h = window.innerHeight;
    this.basePr = q === 'high' ? Math.min(window.devicePixelRatio || 1, 1.5) : (q === 'medium' ? 1 : 0.8);
    this.resScale = 1; this.ftBest = 1 / 60; this.upT = 0; this.downT = 0; this.settle = 3;
    const pr = this.pr = this.basePr; r.setPixelRatio(pr); r.setSize(w, h, false);
    if (this.composer) { this.composer.dispose(); this.composer = null; }
    this.fxaa = null;
    if (q !== 'low') {
      const X = window.THREEX, msaa = q === 'high' && !this.integrated ? 4 : 0;
      const rt = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: msaa });
      const c = this.composer = new X.EffectComposer(r, rt); c.setPixelRatio(pr); c.setSize(w, h);
      c.addPass(new X.RenderPass(G.scene, G.camera));
      this.bloom = new X.UnrealBloomPass(new THREE.Vector2(w, h), q === 'high' ? 0.48 : 0.4, 0.5, 1.0); c.addPass(this.bloom);
      c.addPass(new X.OutputPass());
      if (!msaa) { this.fxaa = new X.ShaderPass(X.FXAAShader); c.addPass(this.fxaa); }   // after tone mapping, as FXAA expects
    }
    lightPool.setCount(q === 'high' ? 6 : (q === 'medium' ? 4 : 3));
    this.syncSize();
    W.applyQuality();
  },
  // things that depend on the drawing-buffer size in pixels
  syncSize() {
    const c = G.renderer.domElement;
    fx.pMat.uniforms.scale.value = c.height * 0.9;
    if (this.fxaa) this.fxaa.material.uniforms.resolution.value.set(1 / c.width, 1 / c.height);
  },
  /* Shader warm-up. The first frame that uses a material compiles its shader, and on Windows (Direct3D under the
     browser) that can take a tenth of a second per shader, freezing the game. So while the screen is covered (the
     loading screen, or black between chapters) every shader the scene will need is compiled in the background
     (KHR_parallel_shader_compile, via compileAsync) along with one of every enemy, then one hidden frame is drawn so
     the shadow and post-processing shaders are ready too. */
  async warm() {
    const r = G.renderer;
    if (!this.zoo) {
      this.zoo = new THREE.Group(); this.zoo.position.y = -500;
      for (const b of ['buildSnip', 'buildSpitter', 'buildBulwark', 'buildShearer', 'buildPylon']) this.zoo.add(G.models[b]().root);
    }
    this.warming = true;
    G.scene.add(this.zoo); lightPool.update(0);
    // Shaders differ depending on whether they draw to the screen or into the post-processing buffer (colour space,
    // tone mapping), so compile against the buffer the scene really renders into.
    r.setRenderTarget(this.composer ? this.composer.renderTarget1 : null);
    let p; try { p = r.compileAsync(G.scene, G.camera); } catch (e) { p = null; }
    r.setRenderTarget(null);
    try { if (p) await p; } catch (e) {}
    G.scene.remove(this.zoo);
    lightPool.update(0);
    try { if (this.composer) this.composer.render(); else r.render(G.scene, G.camera); } catch (e) {}
    this.warming = false;
  },
  // dynamic resolution: render fewer pixels for a while rather than drop frames
  setRes(s) {
    this.resScale = s; const pr = this.pr = this.basePr * s, w = window.innerWidth, h = window.innerHeight;
    G.renderer.setPixelRatio(pr); G.renderer.setSize(w, h, false);
    if (this.composer) { this.composer.setPixelRatio(pr); this.composer.setSize(w, h); }
    this.syncSize();
  },
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    G.camera.aspect = w / h; G.camera.updateProjectionMatrix();
    G.renderer.setSize(w, h, false); if (this.composer) this.composer.setSize(w, h);
    this.syncSize();
  },
  // Watch the frame time. Clearly under 60 fps for a few seconds: shave resolution (down to 60%). Comfortably at
  // 60 again for a while: give it back. Only when even 60% isn't enough does the quality preset step down.
  // Every change reallocates the render buffers (itself a small hitch), so it reacts to trends, never to one bad frame,
  // and not at all in the first seconds after a load, when frames are slow for reasons that pass.
  pace(raw, st) {
    if (st !== 'play' && st !== 'cine') { this.resT = 0; this.slowFor = 0; this.downT = 0; this.settle = 3; return; }
    if (this.settle > 0) { this.settle -= raw; this.ftAvg = 1 / 60; return; }
    if (raw > 0.1) return;                                   // a one-off spike is not a trend
    this.ftAvg += (raw - this.ftAvg) * 0.05;
    this.ftBest = Math.min(this.ftBest + (this.ftAvg - this.ftBest) * 0.0005, this.ftAvg);
    const target = U.clamp(this.ftBest, 1 / 60, 1 / 50);   // aim for 60 fps (or a 50 Hz screen's own rate) — not 144
    if ((this.resT += raw) < 1.5) return; this.resT = 0;
    if (this.ftAvg > target * 1.2) {
      this.upT = 0;
      if ((this.downT = (this.downT || 0) + 1.5) < 3) return;   // slow for two checks in a row
      this.downT = 0;
      if (this.resScale > 0.61) this.setRes(Math.max(0.6, this.resScale - 0.15));
      else if (st === 'play' && this.ftAvg > 1 / 34 && (this.slowFor += 3) > 6) {
        this.slowFor = 0; const q = G.save.data.settings.quality;
        if (q !== 'low') { G.save.data.settings.quality = q === 'high' ? 'medium' : 'low'; this.applyQuality(); G.ui.syncSettings(); G.ui.prompt('Graphics lowered to keep things smooth. You can change this in <b>Settings</b>.', 6); }
      }
    } else if (this.ftAvg < target * 1.08 && this.resScale < 1) { this.slowFor = 0; this.downT = 0; if ((this.upT += 1.5) >= 9) { this.upT = 0; this.setRes(Math.min(1, this.resScale + 0.1)); } }
    else { this.upT = 0; this.slowFor = 0; this.downT = 0; }
  },

  /* ---- frame ---- */
  frame(now) {
    requestAnimationFrame(t => this.frame(t));
    const T = G.time; const raw = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000 || 0.016)); this.last = now;
    T.raw = raw; T.now += raw;
    if (T.freeze > 0) T.freeze -= raw;
    let scale = 1; if (T.slowT > 0) { T.slowT -= raw; scale = T.slowScale; }
    const dt = T.freeze > 0 ? 0 : raw * scale; T.dt = dt;
    G.input.update(raw);
    const st = G.state;
    if (st === 'play') {
      if (G.input.pressed('pause')) this.pause();
      else {
        G.game.update(dt, raw);
        if (G.state === 'play') { this.updateRun(dt, raw); W.update(dt, T.now); this.updateCamera(dt, raw); G.ui.updateHud(raw); }
      }
    } else if (st === 'cine' || st === 'title' || st === 'upgrade' || st === 'win' || st === 'fade') {
      G.kade.updateCine(raw); G.wren.updateCine(raw); if (G.vale.model.root.visible) G.vale.updateCine(raw);
      G.fuse.update(raw, true); G.bobbin.update(raw, true);
      if (st === 'cine') G.cine.update(dt, raw);
      else if (st === 'title') this.updateTitle(raw);
      W.update(raw, T.now);
      if (st !== 'cine' && st !== 'fade') G.ui.updateMenu();
    } else if (st === 'pause' || st === 'over') G.ui.updateMenu();
    this.fill.position.copy(G.focus); this.fill.position.y += 2.6; this.fill.intensity = 9;
    fx.update(dt, raw, G.camera); G.game.updateThread(raw); G.audio.update(); G.story.updateBarks(raw);
    lightPool.update(raw);
    if (!this.warming) { if (this.composer) this.composer.render(); else G.renderer.render(G.scene, G.camera); }
    this.pace(raw, G.state);
    G.input.endFrame();
  },

  /* ---- camera: third person, orbiting, with a spring arm ---- */
  updateCamera(dt, raw) {
    const c = G.cam, h = G.active, inp = G.input, g = G.game, cam = G.camera;
    c.yaw -= inp.lookDX; c.pitch = U.clamp(c.pitch + inp.lookDY, -0.3, 1.2);
    const looking = Math.abs(inp.lookDX) + Math.abs(inp.lookDY) > 0.0005; this.lookIdle = looking ? 0 : this.lookIdle + raw;
    if (g.lock && g.lock.alive) { const want = Math.atan2(h.pos.x - g.lock.pos.x, h.pos.z - g.lock.pos.z); c.yaw = U.angDamp(c.yaw, want, 4, raw); c.pitch = U.damp(c.pitch, 0.3, 2, raw); }
    else if (!inp.locked && !inp.usingPad && this.lookIdle > 1.2 && h.wish > 0.3 && h.state === 'idle') { const want = h.yaw + Math.PI; c.yaw = U.angDamp(c.yaw, want, 0.9, raw); }   // no mouse-look available: drift behind the player
    _a.set(h.pos.x, h.pos.y * 0.6 + h.H * 0.8, h.pos.z);
    if (g.ult) { _a.lerp(_b.set(G.partner.pos.x, 1.4, G.partner.pos.z), 0.5); }
    this.focusPos.lerp(_a, 1 - Math.exp(-14 * raw)); if (this.focusPos.distanceTo(_a) > 6) this.focusPos.copy(_a);
    const wantD = g.ult ? 9.5 : (g.inCombat ? 6.4 : 5.6); c.dist = U.damp(c.dist, wantD, 4, raw);
    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    let px = this.focusPos.x + Math.sin(c.yaw) * cp * c.dist + Math.cos(c.yaw) * 0.55, py = this.focusPos.y + sp * c.dist + 0.25, pz = this.focusPos.z + Math.cos(c.yaw) * cp * c.dist - Math.sin(c.yaw) * 0.55;
    // stay inside the walls
    const b = W.level.bounds;
    if (!b.circle) {
      const m = W.level.id === 2 ? 0.5 : (W.level.id === 1 ? 0.35 : -0.9);     // the street has awnings: keep the camera out from under them
      const cx = U.clamp(px, b.x0 + m, b.x1 - m), cz = U.clamp(pz, b.z0 + 0.6, b.z1 + (W.level.id === 2 ? -0.6 : 2.5));
      px = cx; pz = cz; if (W.level.id === 2) py = Math.min(py, 8.6);
    }
    py = Math.max(0.35, py);
    // spring arm: never leave a stall, a loom or a transformer between the camera and the hero
    {
      const cs = W.level.colliders, fx0 = this.focusPos.x, fy0 = this.focusPos.y, fz0 = this.focusPos.z; let want = 1;
      for (let s = 2; s <= 8 && want === 1; s++) {
        const k = s / 8, sx = fx0 + (px - fx0) * k, sy = fy0 + (py - fy0) * k, sz = fz0 + (pz - fz0) * k;
        if (sy > 2.3) break;
        for (let i = 0; i < cs.length; i++) {
          const c = cs[i];
          if (c.r !== undefined ? Math.hypot(sx - c.cx, sz - c.cz) < c.r + 0.25 : (sx > c.x0 - 0.25 && sx < c.x1 + 0.25 && sz > c.z0 - 0.25 && sz < c.z1 + 0.25)) { want = Math.max(0.25, (s - 1) / 8); break; }
        }
      }
      this.armK = this.armK === undefined ? 1 : (want < this.armK ? U.damp(this.armK, want, 18, raw) : U.damp(this.armK, want, 3.5, raw));
      const k = this.armK; px = fx0 + (px - fx0) * k; py = fy0 + (py - fy0) * k; pz = fz0 + (pz - fz0) * k; py = Math.max(0.35, py);
    }
    cam.position.set(px, py, pz).add(fx.shakeOff);
    cam.lookAt(this.focusPos.x, this.focusPos.y + 0.2, this.focusPos.z);
    cam.rotateZ(fx.shakeRot);
    const wantFov = h.state === 'dodge' ? 63 : (g.ult ? 50 : 58);
    cam.fov = U.damp(cam.fov, wantFov, 6, raw); cam.updateProjectionMatrix();
    G.focus.copy(this.focusPos);
  },
  updateTitle(raw) {
    this.titleT += raw; const t = this.titleT, cam = G.camera;
    cam.position.set(-2.6 + Math.sin(t * 0.12) * 0.5, 1.55 + Math.sin(t * 0.2) * 0.06, 2.6 + Math.cos(t * 0.1) * 0.4);
    cam.lookAt(2.2, 1.25, -8); cam.fov = 44; cam.updateProjectionMatrix();
    G.focus.set(1.5, 1, -3); G.story.threadGlow = 0.15 + Math.sin(t * 1.5) * 0.12;
  },

  /* ---- chapter flow ---- */
  newGame() { G.save.reset(); this.startChapter(1); },
  resetStage(n) {
    const L = W.level;
    Object.assign(G.story, { thread: true, threadCut: false, knot: n >= 4, sync: n >= 2, fuse: true, bobbin: n >= 2, threadGlow: 0 });
    G.kade.model.setDark(false); G.wren.model.setDark(false); G.kade.model.parts.yarn.visible = true; G.vale.model.root.visible = false;
    for (const h of [G.kade, G.wren]) { h.fullReset(); h.cine.pose = 'idle'; h.cine.look = null; h.cine.walk = null; }
    G.kade.place(L.spawn.kade.x, L.spawn.kade.z, L.spawn.yaw); G.wren.place(L.spawn.wren.x, L.spawn.wren.z, L.spawn.yaw);
    G.game.setActive(G.kade); G.fuse.reset(); G.bobbin.reset(); G.fuse.model.root.visible = true;
    G.cam.yaw = L.spawn.yaw + Math.PI; G.cam.pitch = 0.26; this.focusPos.set(G.kade.pos.x, 1.5, G.kade.pos.z);
  },
  async startChapter(n) {
    if (this.busy) return; this.busy = true;
    G.audio.init(); G.state = 'fade'; G.input.releaseLock();
    await G.ui.fade(true, 0.5);
    G.ui.show(null); G.ui.showHud(false); G.ui.prompt(''); G.ui.objective('');
    G.game.clear(); G.boss = null; G.game.sync = 0;
    W.build(n);
    this.run = { chapter: n, enc: 0, fight: null, wave: 0, queue: [], spawnT: 0, gap: 0, checkpoint: 0, done: false, endT: 0, tut: {}, exitShown: false };
    this.resetStage(n);
    await this.warm();   // the screen is black here anyway
    const open = G.scenes['ch' + n + '_open'];
    if (open) { const p = G.cine.play(open); G.ui.fade(false, 0.9); await p; await G.ui.fade(true, 0.35); }
    // hand over to the player
    const st = Object.assign({}, G.story); this.resetStage(n); Object.assign(G.story, { sync: st.sync, bobbin: st.bobbin, knot: st.knot });
    if (W.level.boss) G.spawnBoss();
    this.beginPlay(n);
    await G.ui.fade(false, 0.5);
    this.busy = false;
  },
  beginPlay(n) {
    const ch = G.CFG.chapters[n - 1], ui = G.ui;
    G.state = 'play'; G.input.clear(); ui.showHud(true); ui.cache = {}; ui.lastHero = null;
    ui.banner('Chapter ' + n, ch.name + ' — ' + ch.place, '', 3.2);
    G.audio.setMusic(W.level.boss ? 'boss' : 'calm');
    G.input.requestLock();
    if (n === 1) { ui.objective('Follow the street toward the tower'); ui.prompt('Move with <b>' + ui.key('move') + '</b>, look with the <b>mouse</b>. <b>' + ui.key('jump') + '</b> jumps, <b>' + ui.key('dodge') + '</b> dodges. Click the game if the mouse isn\'t captured.', 10); }
    else if (n === 2) { ui.objective('Clear the mill'); ui.prompt('<b>SYNC</b> fills as the two of you fight, fastest with tag combos. When it\'s full, press <b>' + ui.key('ult') + '</b> for <b>Red Thread</b>.', 10); }
    else if (n === 3) { ui.objective('Reach the foot of the tower'); ui.prompt('Generators and puddles carry ' + N.kade + '\'s current. <b>' + ui.key('sp2') + '</b> near a generator dumps its whole charge.', 9); }
    else { ui.objective('Stop Oren Vale'); ui.prompt('His suit is insulated. Strip it with <b>' + N.wren + '</b>\'s silk — or catch his bolts with <b>' + N.kade + '</b>\'s guard (<b>' + ui.key('guard') + '</b>). When he is <b>EXPOSED</b>, hit him with lightning.', 12); }
  },

  // The fights of a level: walk into an arena, the cut-lines close, waves arrive, the lights come back on.
  updateRun(dt, raw) {
    const L = W.level, r = this.run, g = G.game, ui = G.ui;
    if (r.endT > 0) { r.endT -= raw; if (r.endT <= 0) this.playEnding(); return; }
    if (L.boss) return;
    if (!r.fight) {
      const enc = L.encounters[r.enc];
      if (enc) { if (G.active.pos.z < enc.trigger) this.startEncounter(enc); }
      else {
        if (!r.exitShown) { r.exitShown = true; W.showExit(true); ui.objective('Head for the marker'); }
        if (U.dist2(G.active.pos, L.exit) < 3) this.levelComplete();
      }
      return;
    }
    const enc = r.fight; let alive = 0; for (const e of g.enemies) if (e.alive) alive++;
    r.waveT += dt;
    if (r.queue.length) {
      r.spawnT -= dt;
      if (r.spawnT <= 0) { r.spawnT = 0.28; const type = r.queue.shift(); g.spawn(type, this.spawnSpot(enc)); }
    } else if (alive === 0) {
      r.gap -= dt;
      if (r.gap <= 0) { if (r.wave < enc.waves.length - 1) this.nextWave(); else this.endEncounter(); }
    } else if (alive <= 1 && r.wave < enc.waves.length - 1 && r.waveT > 9) this.nextWave();
  },
  spawnSpot(enc) {
    const b = W.level.bounds, p = V3();
    for (let i = 0; i < 40; i++) {
      p.set(U.rand(b.x0 + 1.5, b.x1 - 1.5), 0, U.rand(enc.arena.z0 + 2, enc.arena.z1 - 2));
      if (U.dist2(p, G.active.pos) < 6.5) continue;
      _a.copy(p); W.resolve(_a, 1); if (_a.distanceTo(p) < 0.05) return p.clone();
    }
    W.resolve(p, 1); return p.clone();
  },
  startEncounter(enc) {
    const r = this.run, ui = G.ui, n = r.chapter, p = G.partner;
    r.fight = enc; r.wave = -1; r.gap = 0; W.setGate(enc.arena); G.audio.sfx('gate'); G.audio.setMusic('combat');
    if (p.pos.z > enc.arena.z1 - 1 || p.pos.z < enc.arena.z0 + 1) { p.pos.set(G.active.pos.x + 1.6, 0, G.active.pos.z + 0.5); W.resolve(p.pos, p.radius); }
    this.nextWave();
    const t = r.tut;
    if (n === 1 && r.enc === 0) ui.prompt('<b>' + ui.key('light') + '</b> whip combo. <b>' + ui.key('heavy') + '</b> ground slam. <b>' + ui.key('dodge') + '</b> dodges straight through an attack — watch for the flash before they lunge.', 11);
    if (n === 1 && r.enc === 1) ui.prompt('Spitters lob energy bolts. As <b>' + N.kade + '</b>, hold <b>' + ui.key('guard') + '</b> to catch one and throw it back. As <b>' + N.wren + '</b>, tap <b>' + ui.key('guard') + '</b> just before a hit to parry with the tape measure.', 12);
    if (n === 1 && r.enc === 2) ui.prompt('Tag team: hook (<b>' + ui.key('sp1') + '</b>) or stitch (<b>' + ui.key('sp2') + '</b>) enemies as <b>' + N.wren + '</b>, then press <b>' + ui.key('swap') + '</b>. ' + N.kade + ' sends current down the silk: <b>Live Wire</b>.', 12);
    if (n === 3 && r.enc === 0) ui.prompt('Shearers cut out of silk in a second — but a shock stuns them for twice as long. Let <b>' + N.kade + '</b> deal with them.', 10);
  },
  nextWave() {
    const r = this.run, enc = r.fight, ui = G.ui, n = r.chapter; r.wave++; r.waveT = 0; r.gap = 1.1; r.queue = [];
    for (const [type, count] of enc.waves[r.wave]) for (let i = 0; i < count; i++) r.queue.push(type);
    r.queue.sort(() => Math.random() - 0.5);
    ui.objective('Wave ' + (r.wave + 1) + ' of ' + enc.waves.length);
    if (n === 1 && r.enc === 0 && r.wave === 1) ui.prompt('<b>' + ui.key('swap') + '</b> switches to <b>' + N.wren + '</b> at any time. Whoever is on the bench gets their breath back. Her <b>' + ui.key('sp1') + '</b> hooks an enemy and yanks it over.', 11);
    if (n === 1 && r.enc === 1 && r.wave === 1) ui.prompt(N.wren + '\'s hook drags Spitters out of the air. ' + N.kade + '\'s <b>' + ui.key('sp1') + '</b> chains lightning; <b>' + ui.key('sp2') + '</b> jump-starts the nearest street cabinet.', 11);
    if (n === 2 && r.enc === 0 && r.wave === 1) ui.prompt('Bulwarks carry insulator shields: lightning does nothing from the front. <b>' + N.wren + '</b>\'s hook (<b>' + ui.key('sp1') + '</b>) tears the shield off.', 12);
  },
  endEncounter() {
    const r = this.run, L = W.level, ui = G.ui;
    W.setGate(null); W.powerZone(r.enc, true); G.audio.sfx('powerOn'); G.audio.setMusic('calm');
    r.fight = null; r.enc++; r.checkpoint = r.enc;
    for (const h of [G.kade, G.wren]) { if (h.down) h.revive(0.5); else h.heal(h.maxHp * 0.25); }
    ui.banner('Lights on', 'checkpoint', '', 2); ui.objective(r.enc < L.encounters.length ? 'Keep moving' : 'Head for the marker');
    G.story.bark('waveClear'); G.save.store();
    if (r.chapter === 1 && r.enc === 1) ui.prompt('Every hit ' + N.kade + ' lands — or takes — charges his quartz. Above three-quarters he is <b>overcharged</b> and hits harder. ' + N.wren + '\'s <b>' + ui.key('heavy') + '</b> trips a whole row.', 11);
  },
  onKill(e) {
    const r = this.run; if (!r) return;
    if (r.fight && !r.queue.length && r.wave >= r.fight.waves.length - 1) { let alive = 0; for (const x of G.game.enemies) if (x.alive) alive++; if (alive === 0) { fx.slowmo(0.22, 0.75); fx.shake(0.3); } }
  },
  onCombo(kind) {
    const r = this.run; if (!r || r.tut[kind]) return; r.tut[kind] = true;
    if (kind === 'liveWire' && r.chapter === 1) G.ui.prompt('It works the other way too: stun enemies with ' + N.kade + '\'s lightning, then switch. ' + N.wren + ' pins every one of them: <b>Pincushion</b>.', 10);
  },

  async levelComplete() {
    if (this.busy) return; this.busy = true; const n = this.run.chapter;
    G.state = 'fade'; G.input.releaseLock();
    await G.ui.fade(true, 0.5);
    G.game.clear(); W.showExit(false); G.ui.showHud(false); G.ui.prompt('');
    const end = G.scenes['ch' + n + '_end'];
    if (end) { const p = G.cine.play(end); G.ui.fade(false, 0.9); await p; await G.ui.fade(true, 0.4); }
    G.save.data.chapter = Math.max(G.save.data.chapter, n + 1); G.save.store();
    G.state = 'upgrade'; G.audio.setMusic('story'); G.ui.fade(false, 0.4);
    await G.ui.openUpgrades(['', 'A bench, a vice, and a drawer of fuses. Spend scrap: it is all permanent.', "Wren's bench. Everything on it is sharp.", 'A tool locker at the foot of the tower. Last stop.'][n]);
    this.busy = false;
    this.startChapter(n + 1);
  },
  bossDefeated() { const r = this.run; if (r.done) return; r.done = true; r.endT = 1.7; G.ui.prompt(''); },
  async playEnding() {
    if (this.busy) return; this.busy = true;
    G.state = 'fade'; G.input.releaseLock();
    await G.ui.fade(true, 0.9);
    G.game.clear(); G.boss = null; G.ui.showHud(false);
    for (const h of [G.kade, G.wren]) h.fullReset();
    const p = G.cine.play(G.scenes.ending); G.ui.fade(false, 1.2); await p; await G.ui.fade(true, 1.2);
    G.save.data.done = true; G.save.data.chapter = 4; G.save.store();
    const s = G.game.stats, m = Math.floor(s.time / 60), sec = Math.floor(s.time % 60);
    document.getElementById('win-stats').innerHTML = 'Drones put down: <b>' + s.kills + '</b><br>Tag combos landed: <b>' + s.liveWires + '</b><br>Red Threads: <b>' + s.ults + '</b><br>Times one of them had to hold the thread alone: <b>' + s.downs + '</b><br>Time in the fight: <b>' + m + 'm ' + (sec < 10 ? '0' : '') + sec + 's</b>';
    G.state = 'win'; G.ui.show('scr-win'); G.audio.setMusic('win'); G.ui.fade(false, 1.5);
    this.busy = false;
  },

  gameOver() {
    if (G.state !== 'play') return;
    G.state = 'over'; G.input.releaseLock(); G.audio.setMusic('sad'); G.ui.prompt('');
    document.getElementById('over-line').textContent = U.pick(["Anyone can cut a thread. It's strong because somebody ties it again.", 'Both of them are down. But a knot can be retied.', 'Right over left, left over right. Try again.']);
    setTimeout(() => { if (G.state === 'over') G.ui.show('scr-over'); }, 900);
  },
  retry() {
    const r = this.run, L = W.level; if (!r || !L) return;
    G.ui.show(null); G.game.clear(); G.boss = null; r.fight = null; r.queue = []; r.enc = r.checkpoint; r.done = false; r.endT = 0; W.setGate(null);
    const st = Object.assign({}, G.story); this.resetStage(r.chapter); Object.assign(G.story, { sync: st.sync, bobbin: st.bobbin, knot: st.knot }); G.game.sync = 0;
    if (r.checkpoint > 0) {
      const z = r.checkpoint < L.encounters.length ? L.encounters[r.checkpoint].trigger + 7 : L.exit.z + 7;
      G.kade.place(1.2, z, Math.PI); G.wren.place(-1.2, z + 0.5, Math.PI); W.resolve(G.kade.pos, 0.5); W.resolve(G.wren.pos, 0.5); G.fuse.reset(); G.bobbin.reset(); this.focusPos.set(G.kade.pos.x, 1.5, G.kade.pos.z);
    }
    if (L.boss) G.spawnBoss();
    G.state = 'play'; G.input.clear(); G.ui.showHud(true); G.ui.cache = {}; G.ui.lastHero = null; G.audio.setMusic(L.boss ? 'boss' : 'calm'); G.input.requestLock();
    G.ui.objective(L.boss ? 'Stop Oren Vale' : 'Keep moving'); G.ui.banner('Tied again', 'from the last checkpoint', '', 2);
  },
  pause() { if (G.state !== 'play') return; G.state = 'pause'; G.input.releaseLock(); G.ui.show('scr-pause'); G.audio.sfx('ui'); },
  resume() { if (G.state !== 'pause') return; G.ui.show(null); G.state = 'play'; G.input.clear(); G.input.requestLock(); },

  async toTitle(first) {
    if (this.busy) return; this.busy = true;
    if (!first) { G.state = 'fade'; G.input.releaseLock(); await G.ui.fade(true, 0.4); G.ui.show(null); }   // on first boot the loading screen stays up until the warm-up is done
    G.ui.showHud(false); G.ui.prompt(''); G.game.clear(); G.boss = null;
    W.build(1); this.run = null;
    for (let i = 0; i < 3; i++) { W.powerZone(i, true); W.level.zones[i].pow = 0.98; }
    this.resetStage(1); G.story.bobbin = true;
    G.kade.place(2.7, -2.6, -0.9); G.wren.place(1.3, -3.4, -0.5); G.kade.cine.look = 'wren'; G.wren.cine.pose = 'crossed'; G.wren.model.setExpression('smirk'); G.kade.model.setExpression('soft');
    G.fuse.cineAt(2.0, -1.9, -1.2); G.bobbin.cineAt(0.8, -3.3, 1.9, -0.5); G.kade.model.setCharge(0.4);
    G.state = 'title'; this.updateTitle(0);
    await this.warm();
    G.ui.refreshTitle(); G.ui.show('scr-title'); G.audio.setMusic('menu');
    G.ui.fade(false, 0.9);
    this.busy = false;
  }
};
})();
