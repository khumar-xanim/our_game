/* fx.js — game feel: particles, ribbons (whips, silk, lightning), rings, telegraphs, light flashes,
   hit-stop, slow motion, screen shake, floating numbers. */
(function () {
'use strict';
const G = window.G, U = G.U;
const V = () => new THREE.Vector3();
const _a = V(), _b = V(), _c = V(), _d = V();

const fx = G.fx = {
  scene: null, trauma: 0, shakeOff: V(), shakeRot: 0,
  lightnings: [], rings: [], teles: [], flashes: [], nums: [], ribbons: [],

  init(scene) {
    this.scene = scene;
    this.initParticles();
    // pools
    for (let i = 0; i < 40; i++) this.lightnings.push(new Bolt());
    const ringGeo = new THREE.RingGeometry(0.86, 1, 48); ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.visible = false; m.renderOrder = 5; scene.add(m);
      this.rings.push({ mesh: m, t: 0, life: 0, r0: 0, r1: 1 });
    }
    const discGeo = new THREE.CircleGeometry(1, 40); discGeo.rotateX(-Math.PI / 2);
    const edgeGeo = new THREE.RingGeometry(0.95, 1, 48); edgeGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group();
      const fill = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: 0.25, depthWrite: false }));
      const edge = new THREE.Mesh(edgeGeo, new THREE.MeshBasicMaterial({ color: 0xffc060, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
      g.add(fill, edge); g.visible = false; scene.add(g);
      this.teles.push({ g, fill, edge, t: 0, life: 0, r: 1 });
    }
    for (let i = 0; i < 5; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 16, 2); l.visible = false; l.userData.instant = true; scene.add(l);   // a flash gets a real light at once (see lightPool)
      this.flashes.push({ light: l, t: 0, life: 0, power: 0 });
    }
    const layer = document.getElementById('dmg-layer');
    for (let i = 0; i < 36; i++) { const el = document.createElement('div'); el.className = 'dmg'; el.style.opacity = 0; layer.appendChild(el); this.nums.push({ el, t: 0, life: 0, pos: V(), vy: 0, ox: 0 }); }
  },

  /* ------------------------------------------------------------ particles */
  initParticles() {
    const N = this.N = 3200;
    const geo = new THREE.BufferGeometry();
    this.pPos = new Float32Array(N * 3); this.pCol = new Float32Array(N * 4); this.pSize = new Float32Array(N);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 4));
    geo.setAttribute('size', new THREE.BufferAttribute(this.pSize, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.pVel = new Float32Array(N * 3); this.pLife = new Float32Array(N); this.pMax = new Float32Array(N);
    this.pGrav = new Float32Array(N); this.pDrag = new Float32Array(N); this.pS0 = new Float32Array(N); this.pA0 = new Float32Array(N);
    this.pNext = 0;
    const mat = this.pMat = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 400 } },
      vertexShader: 'attribute float size; attribute vec4 color; varying vec4 vC; uniform float scale;\nvoid main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * scale / max(0.1,-mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec4 vC;\nvoid main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.05, d); gl_FragColor = vec4(vC.rgb * a * vC.a, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true
    });
    const pts = this.points = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 10;
    this.scene.add(pts);
  },
  // one particle
  spark(x, y, z, vx, vy, vz, r, g, b, size, life, grav, drag) {
    const i = this.pNext; this.pNext = (i + 1) % this.N;
    const p = this.pPos, v = this.pVel, c = this.pCol;
    p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
    v[i * 3] = vx; v[i * 3 + 1] = vy; v[i * 3 + 2] = vz;
    c[i * 4] = r; c[i * 4 + 1] = g; c[i * 4 + 2] = b; c[i * 4 + 3] = 1;
    this.pS0[i] = size; this.pSize[i] = size; this.pLife[i] = life; this.pMax[i] = life; this.pGrav[i] = grav; this.pDrag[i] = drag; this.pA0[i] = 1;
  },
  /* A burst. kind: 'elec' | 'silk' | 'dust' | 'metal' | 'amber' | 'heal' | 'white' — or pass o.rgb. */
  burst(pos, kind, o) {
    o = o || {};
    const n = o.count || 12, sp = o.speed || 5, life = o.life || 0.45, size = o.size || 0.16;
    let R = 1, Gc = 1, B = 1, grav = o.gravity === undefined ? 9 : o.gravity, drag = o.drag === undefined ? 2 : o.drag;
    switch (kind) {
      case 'elec': R = 0.25; Gc = 0.9; B = 2.4; grav = o.gravity === undefined ? 4 : grav; break;
      case 'silk': R = 2.0; Gc = 0.14; B = 0.22; grav = o.gravity === undefined ? 1.5 : grav; drag = 3.5; break;
      case 'dust': R = 0.34; Gc = 0.31; B = 0.27; grav = o.gravity === undefined ? -0.6 : grav; drag = 3; break;
      case 'metal': R = 2.0; Gc = 1.3; B = 0.5; break;
      case 'amber': R = 2.2; Gc = 1.1; B = 0.25; grav = o.gravity === undefined ? 3 : grav; break;
      case 'heal': R = 0.6; Gc = 1.6; B = 0.5; grav = -2; break;
      case 'white': R = 1.6; Gc = 1.6; B = 1.6; break;
    }
    if (o.rgb) { R = o.rgb[0]; Gc = o.rgb[1]; B = o.rgb[2]; }
    const dir = o.dir, spread = o.spread === undefined ? 1 : o.spread;
    for (let i = 0; i < n; i++) {
      let vx = Math.random() * 2 - 1, vy = Math.random() * 2 - 1, vz = Math.random() * 2 - 1;
      const l = Math.hypot(vx, vy, vz) || 1; vx /= l; vy /= l; vz /= l;
      if (dir) { vx = dir.x + vx * spread; vy = dir.y + vy * spread; vz = dir.z + vz * spread; }
      if (o.up) vy = Math.abs(vy) * o.up;
      const s = sp * (0.35 + Math.random() * 0.65), k = 0.7 + Math.random() * 0.6;
      const rr = o.radius || 0;
      this.spark(pos.x + (Math.random() - .5) * rr, pos.y + (Math.random() - .5) * rr, pos.z + (Math.random() - .5) * rr,
        vx * s, vy * s, vz * s, R * k, Gc * k, B * k, size * (0.6 + Math.random() * 0.8), life * (0.5 + Math.random() * 0.7), grav, drag);
    }
  },
  updateParticles(dt) {
    const N = this.N, p = this.pPos, v = this.pVel, c = this.pCol, L = this.pLife;
    for (let i = 0; i < N; i++) {
      if (L[i] <= 0) continue;
      L[i] -= dt;
      if (L[i] <= 0) { this.pSize[i] = 0; c[i * 4 + 3] = 0; continue; }
      const j = i * 3, dr = Math.max(0, 1 - this.pDrag[i] * dt);
      v[j] *= dr; v[j + 1] = v[j + 1] * dr - this.pGrav[i] * dt; v[j + 2] *= dr;
      p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt;
      if (p[j + 1] < 0.03 && this.pGrav[i] > 0) { p[j + 1] = 0.03; v[j + 1] *= -0.35; }
      const k = L[i] / this.pMax[i];
      c[i * 4 + 3] = k < 0.5 ? k * 2 : 1;
      this.pSize[i] = this.pS0[i] * (0.4 + 0.6 * k);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.attributes.size.needsUpdate = true;
  },

  /* -------------------------------------------------------------- feedback */
  hitstop(sec) { if (sec > G.time.freeze) G.time.freeze = sec; },
  slowmo(scale, dur) { G.time.slowScale = scale; G.time.slowT = dur; },
  shake(amount) { if (G.save.data.settings.shake === 'off') return; this.trauma = Math.min(1, this.trauma + amount); },
  screenFlash(color, alpha, dur) {
    const el = this._flashEl || (this._flashEl = document.getElementById('flash'));
    el.style.transition = 'none'; el.style.background = color; el.style.opacity = alpha;
    void el.offsetWidth;
    el.style.transition = 'opacity ' + (dur || 0.4) + 's ease-out'; el.style.opacity = 0;
  },
  flash(pos, color, power, life) {
    let f = this.flashes[0];
    for (const c of this.flashes) { if (c.t >= c.life) { f = c; break; } if (c.life - c.t < f.life - f.t) f = c; }
    f.light.color.set(color); f.light.position.copy(pos); f.light.position.y += 0.6;
    f.power = power; f.t = 0; f.life = life || 0.18; f.light.intensity = power; f.light.visible = true;
  },
  ring(pos, o) {
    o = o || {};
    let r = null; for (const c of this.rings) if (c.t >= c.life) { r = c; break; }
    if (!r) return;
    r.t = 0; r.life = o.life || 0.4; r.r0 = o.r0 || 0.3; r.r1 = o.r1 || 4;
    r.mesh.material.color.set(o.color || 0xffffff); r.op = o.opacity || 1.4;
    r.mesh.position.set(pos.x, (o.y === undefined ? 0.06 : o.y), pos.z); r.mesh.visible = true;
    if (o.vertical) r.mesh.rotation.set(Math.PI / 2, 0, 0); else r.mesh.rotation.set(0, 0, 0);
  },
  // ground warning disc that fills up over `dur` — the read on every heavy enemy attack
  telegraph(pos, radius, dur, follow) {
    let t = null; for (const c of this.teles) if (c.t >= c.life) { t = c; break; }
    if (!t) return null;
    t.t = 0; t.life = dur; t.r = radius; t.follow = follow || null;
    t.g.position.set(pos.x, 0.05, pos.z); t.g.visible = true; t.edge.scale.setScalar(radius); t.fill.scale.setScalar(0.01);
    return t;
  },
  cancelTelegraph(t) { if (t) { t.t = t.life; t.g.visible = false; } },

  num(pos, text, cls) {
    if (G.save.data.settings.numbers === 'off' && cls !== 'note') return;
    let n = null; for (const c of this.nums) if (c.t >= c.life) { n = c; break; }
    if (!n) return;
    n.t = 0; n.life = cls === 'note' ? 1.1 : 0.8; n.pos.copy(pos); n.pos.y += 0.3; n.vy = 1.6; n.ox = U.rand(-22, 22);
    n.el.textContent = text; n.el.className = 'dmg ' + (cls || '');
  },

  /* A lightning bolt from a to b (Vector3s, or functions returning one so it can track moving things). */
  lightning(a, b, o) {
    o = o || {};
    let L = null; for (const c of this.lightnings) if (c.t >= c.life) { L = c; break; }
    if (!L) L = this.lightnings[0];
    L.start(a, b, o);
    return L;
  },

  update(dt, rawDt, camera) {
    this.updateParticles(dt);
    // shake: trauma squared, so small hits barely move the camera and big ones kick
    this.trauma = Math.max(0, this.trauma - rawDt * 1.9);
    const s = this.trauma * this.trauma, tt = performance.now() * 0.001;
    this.shakeOff.set(Math.sin(tt * 61.3) * Math.cos(tt * 17.1), Math.sin(tt * 53.7 + 2) * Math.cos(tt * 23.3), 0).multiplyScalar(s * 0.34);
    this.shakeRot = Math.sin(tt * 47.9 + 1) * s * 0.022;

    for (const L of this.lightnings) if (L.t < L.life) L.update(rawDt, camera);
    for (const r of this.rings) {
      if (r.t >= r.life) continue;
      r.t += dt; const k = Math.min(1, r.t / r.life), e = U.easeOut(k);
      r.mesh.scale.setScalar(U.lerp(r.r0, r.r1, e)); r.mesh.material.opacity = r.op * (1 - k);
      if (k >= 1) r.mesh.visible = false;
    }
    for (const t of this.teles) {
      if (t.t >= t.life) continue;
      t.t += dt; const k = Math.min(1, t.t / t.life);
      if (t.follow) t.g.position.set(t.follow.x, 0.05, t.follow.z);
      t.fill.scale.setScalar(Math.max(0.01, t.r * k)); t.fill.material.opacity = 0.18 + 0.3 * k;
      t.edge.material.opacity = 0.6 + 0.4 * Math.sin(k * 30);
      if (k >= 1) t.g.visible = false;
    }
    for (const f of this.flashes) {
      if (f.t >= f.life) continue;
      f.t += rawDt; const k = Math.min(1, f.t / f.life);
      f.light.intensity = f.power * (1 - k) * (1 - k);
      if (k >= 1) f.light.visible = false;
    }
    // floating numbers
    const w = window.innerWidth, h = window.innerHeight;
    for (const n of this.nums) {
      if (n.t >= n.life) continue;
      n.t += rawDt; const k = Math.min(1, n.t / n.life);
      n.pos.y += n.vy * rawDt; n.vy *= (1 - 2.5 * rawDt);
      _a.copy(n.pos).project(camera);
      if (_a.z > 1 || k >= 1) { n.el.style.opacity = 0; if (k >= 1) n.t = n.life; continue; }
      const sc = k < 0.12 ? 1 + (1 - k / 0.12) * 0.6 : 1;
      n.el.style.transform = 'translate(' + ((_a.x * .5 + .5) * w + n.ox).toFixed(1) + 'px,' + ((-_a.y * .5 + .5) * h).toFixed(1) + 'px) translate(-50%,-50%) scale(' + sc.toFixed(2) + ')';
      n.el.style.opacity = k > 0.6 ? (1 - (k - 0.6) / 0.4).toFixed(2) : 1;
    }
  },

  // Clear everything transient (used between levels and on retry).
  reset() {
    for (const L of this.lightnings) L.kill();
    for (const r of this.rings) { r.t = r.life; r.mesh.visible = false; }
    for (const t of this.teles) { t.t = t.life; t.g.visible = false; }
    for (const n of this.nums) { n.t = n.life; n.el.style.opacity = 0; }
    this.pLife.fill(0); this.pSize.fill(0);
    this.trauma = 0; G.time.freeze = 0; G.time.slowT = 0;
  }
};

/* ---------------------------------------------------------------- ribbons */
/* A camera-facing strip through a list of points. Whips, silk lines, lightning and the red thread are all ribbons. */
class Ribbon {
  constructor(maxPts, color, o) {
    o = o || {};
    this.max = maxPts;
    const geo = this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(maxPts * 2 * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const idx = [];
    for (let i = 0; i < maxPts - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: o.opacity === undefined ? 1 : o.opacity, depthWrite: false, side: THREE.DoubleSide, blending: o.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending });
    if (Array.isArray(color)) this.mat.color.setRGB(color[0], color[1], color[2]); else this.mat.color.set(color);
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = o.order || 8; this.mesh.visible = false;
    (o.parent || fx.scene).add(this.mesh);
  }
  // pts: array of Vector3 (first n used). width at the root, taper = fraction of width left at the tip.
  set(pts, n, width, taper, camPos) {
    n = Math.min(n, this.max);
    if (n < 2) { this.mesh.visible = false; return; }
    const P = this.pos;
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      _a.subVectors(b, a); _b.subVectors(camPos, p); _c.crossVectors(_a, _b);
      const l = _c.length(); if (l > 1e-6) _c.multiplyScalar(1 / l); else _c.set(0, 1, 0);
      const w = width * 0.5 * U.lerp(1, taper === undefined ? 1 : taper, i / (n - 1));
      const j = i * 6;
      P[j] = p.x + _c.x * w; P[j + 1] = p.y + _c.y * w; P[j + 2] = p.z + _c.z * w;
      P[j + 3] = p.x - _c.x * w; P[j + 4] = p.y - _c.y * w; P[j + 5] = p.z - _c.z * w;
    }
    this.geo.setDrawRange(0, (n - 1) * 6);
    this.geo.attributes.position.needsUpdate = true;
    this.mesh.visible = true;
  }
  hide() { this.mesh.visible = false; }
  dispose() { if (this.mesh.parent) this.mesh.parent.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); }
}
fx.Ribbon = Ribbon;

const COLS = {
  blue: [[0.25, 1.0, 3.2], [1.6, 2.2, 3.0]],
  red: [[2.6, 0.12, 0.22], [3.0, 1.2, 1.3]],
  amber: [[2.6, 1.3, 0.2], [3, 2.4, 1.4]],
  white: [[1.8, 1.9, 2.2], [3, 3, 3]],
  mix: [[1.6, 0.4, 1.6], [3, 2.2, 3]]
};
fx.COLS = COLS;

class Bolt {
  constructor() {
    this.N = 14; this.pts = []; for (let i = 0; i < this.N; i++) this.pts.push(V());
    this.glow = new Ribbon(this.N, COLS.blue[0]); this.core = new Ribbon(this.N, COLS.blue[1], { order: 9 });
    this.t = 1; this.life = 0; this.regen = 0; this.a = V(); this.b = V();
  }
  start(a, b, o) {
    this.srcA = a; this.srcB = b;
    this.t = 0; this.life = o.life || 0.2; this.width = o.width || 0.22; this.jag = o.jag === undefined ? 0.45 : o.jag; this.regen = 0;
    const c = COLS[o.color || 'blue'];
    this.glow.mat.color.setRGB(c[0][0], c[0][1], c[0][2]); this.core.mat.color.setRGB(c[1][0], c[1][1], c[1][2]);
    this.build();
  }
  build() {
    const a = typeof this.srcA === 'function' ? this.srcA(this.a) : this.srcA, b = typeof this.srcB === 'function' ? this.srcB(this.b) : this.srcB;
    const len = a.distanceTo(b), j = Math.min(this.jag, len * 0.16 + 0.05);
    for (let i = 0; i < this.N; i++) {
      const k = i / (this.N - 1), e = Math.sin(k * Math.PI);
      this.pts[i].lerpVectors(a, b, k);
      this.pts[i].x += (Math.random() - .5) * 2 * j * e; this.pts[i].y += (Math.random() - .5) * 2 * j * e; this.pts[i].z += (Math.random() - .5) * 2 * j * e;
    }
  }
  update(dt, camera) {
    this.t += dt;
    if (this.t >= this.life) { this.kill(); return; }
    this.regen -= dt; if (this.regen <= 0) { this.build(); this.regen = 0.035; }
    const k = 1 - this.t / this.life, w = this.width * (0.5 + 0.5 * k);
    this.glow.set(this.pts, this.N, w * 2.4, 1, camera.position); this.glow.mat.opacity = 0.55 * k + 0.1;
    this.core.set(this.pts, this.N, w * 0.6, 1, camera.position); this.core.mat.opacity = Math.min(1, k * 1.6);
  }
  kill() { this.t = this.life = 1; this.glow.hide(); this.core.hide(); }
}

/* A rope with a little lag in it: the tip is driven, the rest trails. Used for both whips and the silk line. */
class Tether {
  constructor(o) {
    this.N = o.points || 14; this.pts = []; for (let i = 0; i < this.N; i++) this.pts.push(V());
    this.ideal = V(); this.jitter = o.jitter || 0; this.width = o.width || 0.08; this.sag = o.sag || 0;
    const c = COLS[o.color];
    this.glow = new Ribbon(this.N, c[0], { opacity: o.glowOpacity === undefined ? 0.55 : o.glowOpacity });
    this.core = new Ribbon(this.N, c[1], { order: 9 });
    this.active = false; this.len = 0;
  }
  // hand and tip are world Vector3s. stiffness: how quickly the rope catches up (higher = straighter).
  update(hand, tip, dt, camPos, stiffness) {
    if (!tip) { this.active = false; this.glow.hide(); this.core.hide(); return; }
    const N = this.N; stiffness = stiffness || 26;
    if (!this.active) { for (let i = 0; i < N; i++) this.pts[i].copy(hand); this.active = true; }
    const len = hand.distanceTo(tip);
    for (let i = 0; i < N; i++) {
      const k = i / (N - 1);
      this.ideal.lerpVectors(hand, tip, k);
      this.ideal.y -= Math.sin(k * Math.PI) * this.sag * Math.min(1, len * 0.2);
      if (i === 0 || i === N - 1) { this.pts[i].copy(this.ideal); continue; }
      const rate = stiffness * (1.25 - 0.75 * Math.sin(k * Math.PI));
      const f = 1 - Math.exp(-rate * dt);
      this.pts[i].lerp(this.ideal, f);
      if (this.jitter) { const j = this.jitter * Math.sin(k * Math.PI); this.pts[i].x += (Math.random() - .5) * j; this.pts[i].y += (Math.random() - .5) * j; this.pts[i].z += (Math.random() - .5) * j; }
    }
    this.len = len;
    if (len < 0.25) { this.glow.hide(); this.core.hide(); return; }
    this.glow.set(this.pts, N, this.width * 3, 0.5, camPos);
    this.core.set(this.pts, N, this.width, 0.6, camPos);
  }
  hide() { this.active = false; this.glow.hide(); this.core.hide(); }
}
fx.Tether = Tether;
})();
