/* world.js — the four places the story happens, built from code: textures, props, lights, collision. */
(function () {
'use strict';
const G = window.G, U = G.U, C = G.CFG.col, M = G.models;
const W = G.world = { level: null, arena: null };

/* ---------------------------------------------------------------- textures */
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  return t;
}
function speckle(g, w, h, n, cols, size) { for (let i = 0; i < n; i++) { g.fillStyle = cols[(Math.random() * cols.length) | 0]; const s = (size || 2) * (0.5 + Math.random()); g.fillRect(Math.random() * w, Math.random() * h, s, s); } }
const TEX = {};
function tex(name) {
  if (TEX[name]) return TEX[name];
  let t;
  switch (name) {
    case 'asphalt': t = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#22262a'; g.fillRect(0, 0, w, h); speckle(g, w, h, 5000, ['#2c3136', '#1a1d20', '#30363b', '#15181a'], 2); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; for (let i = 0; i < 6; i++) { g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += U.rand(-30, 30); y += U.rand(-30, 30); g.lineTo(x, y); } g.stroke(); } }); break;
    case 'cobble': t = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#1b1c1d'; g.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = 48 + Math.random() * 26; g.fillStyle = 'rgb(' + (v + 6) + ',' + (v + 3) + ',' + v + ')'; const ox = (y % 2) * 16; g.beginPath(); g.roundRect(x * 32 + ox + 2, y * 32 + 2, 28, 28, 6); g.fill(); } speckle(g, w, h, 1500, ['rgba(0,0,0,.25)', 'rgba(255,255,255,.05)'], 2); }); break;
    case 'brick': t = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#2b2622'; g.fillRect(0, 0, w, h); for (let y = 0; y < 16; y++) for (let x = 0; x < 5; x++) { const r = 92 + Math.random() * 34, k = 0.55 + Math.random() * 0.12; g.fillStyle = 'rgb(' + r + ',' + (r * k) + ',' + (r * k * 0.78) + ')'; g.fillRect(x * 64 - (y % 2) * 32 + 2, y * 16 + 2, 60, 12); } speckle(g, w, h, 1200, ['rgba(0,0,0,.2)', 'rgba(255,255,255,.04)'], 2); }); break;
    case 'wood': t = canvasTex(256, 256, (g, w, h) => { for (let x = 0; x < 8; x++) { const v = 78 + Math.random() * 26; g.fillStyle = 'rgb(' + v + ',' + (v * 0.72) + ',' + (v * 0.5) + ')'; g.fillRect(x * 32, 0, 32, h); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x * 32, 0, 1.5, h); for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(0,0,0,' + (Math.random() * 0.12) + ')'; g.fillRect(x * 32 + Math.random() * 30, Math.random() * h, 1, 20 + Math.random() * 70); } } }); break;
    case 'concrete': t = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#5c5d5b'; g.fillRect(0, 0, w, h); speckle(g, w, h, 4000, ['#666765', '#525351', '#6d6e6b', '#484947'], 2); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); }); break;
    case 'gravel': t = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#34352f'; g.fillRect(0, 0, w, h); speckle(g, w, h, 7000, ['#4a4b44', '#2a2b26', '#55564e', '#1f201c', '#3f4039'], 3); }); break;
    case 'grate': t = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#23272b'; g.fillRect(0, 0, w, h); g.fillStyle = '#0c0e10'; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) g.fillRect(x * 16 + 3, y * 16 + 3, 10, 10); g.strokeStyle = '#3a4046'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); }); break;
    case 'metal': t = canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#3d4348'; g.fillRect(0, 0, w, h); speckle(g, w, h, 900, ['#454b51', '#363b40'], 2); g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2); g.fillStyle = '#555c62'; for (const p of [[8, 8], [120, 8], [8, 120], [120, 120]]) { g.beginPath(); g.arc(p[0], p[1], 3, 0, 7); g.fill(); } }); break;
    case 'facade': case 'facadeLit': {
      // one canvas for the wall, one for which windows are lit — same layout, so they line up
      const rnd = U.rng(7);
      const lay = []; for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) lay.push({ x: 22 + x * 80, y: 26 + y * 124, lit: rnd() < 0.55, warm: rnd() });
      TEX.facade = canvasTex(256, 512, (g, w, h) => { g.drawImage(tex('brick').image, 0, 0, w, h / 2); g.drawImage(tex('brick').image, 0, h / 2, w, h / 2); g.fillStyle = 'rgba(20,18,16,.35)'; g.fillRect(0, 0, w, h); for (const o of lay) { g.fillStyle = '#3b3530'; g.fillRect(o.x - 5, o.y - 5, 62, 86); g.fillStyle = '#0b0e12'; g.fillRect(o.x, o.y, 52, 76); g.fillStyle = '#3b3530'; g.fillRect(o.x + 24, o.y, 4, 76); g.fillRect(o.x, o.y + 34, 52, 4); g.fillStyle = '#4a433c'; g.fillRect(o.x - 8, o.y + 80, 68, 6); } });
      TEX.facadeLit = canvasTex(256, 512, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); for (const o of lay) if (o.lit) { g.fillStyle = o.warm > 0.3 ? '#ffb964' : '#ffe2b0'; g.fillRect(o.x, o.y, 52, 76); g.fillStyle = '#000'; g.fillRect(o.x + 24, o.y, 4, 76); g.fillRect(o.x, o.y + 34, 52, 4); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(o.x, o.y + 40, 52, 36); } });
      return TEX[name];
    }
    case 'city': case 'cityLit': {
      const rnd = U.rng(11); const lay = [];
      for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) lay.push({ x: x * 16 + 3, y: y * 16 + 4, lit: rnd() < 0.5, warm: rnd() });
      TEX.city = canvasTex(128, 256, (g, w, h) => { g.fillStyle = '#15181c'; g.fillRect(0, 0, w, h); for (const o of lay) { g.fillStyle = '#080a0c'; g.fillRect(o.x, o.y, 10, 8); } });
      TEX.cityLit = canvasTex(128, 256, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); for (const o of lay) if (o.lit) { g.fillStyle = o.warm > 0.35 ? '#ffb45a' : '#cfe4ff'; g.fillRect(o.x, o.y, 10, 8); } });
      return TEX[name];
    }
    case 'fence': t = canvasTex(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(150,158,165,.9)'; g.lineWidth = 2; g.beginPath(); for (let i = -64; i < 128; i += 16) { g.moveTo(i, 0); g.lineTo(i + 64, 64); g.moveTo(i + 64, 0); g.lineTo(i, 64); } g.stroke(); }); break;
    case 'warp': t = canvasTex(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 16; i++) g.fillRect(i * 4, 0, 1.4, h); }); break;
    case 'cutline': t = canvasTex(256, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(255,190,90,.16)'; for (let i = 0; i < 32; i++) g.fillRect(i * 8, 0, 2, h); g.fillStyle = '#ffd08a'; for (let i = 0; i < 8; i++) g.fillRect(i * 32 + 4, 60, 20, 5); g.fillRect(0, 0, w, 2); g.fillRect(0, h - 2, w, 2); }); break;
    case 'beam': t = canvasTex(8, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }); break;
    case 'canvas': t = canvasTex(64, 64, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < 4; i++) g.fillRect(i * 16, 0, 8, h); speckle(g, w, h, 300, ['rgba(0,0,0,.06)'], 2); }); break;
  }
  TEX[name] = t; return t;
}
function tiled(name, rx, ry) { const t = tex(name).clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return t; }

/* ---------------------------------------------------------------- helpers */
const mat = M.mat;
function builder(L) {
  const g = L.group;
  const b = {
    box(w, h, d, m, x, y, z, collide) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); if (collide) L.colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 }); return o; },
    cyl(r0, r1, h, m, x, y, z, collide, segs) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, segs || 14), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); if (collide) L.colliders.push({ cx: x, cz: z, r: Math.max(r0, r1) }); return o; },
    ball(r, m, x, y, z) { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; },
    plane(w, h, m, x, y, z, rx, ry) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); o.position.set(x, y, z); o.rotation.set(rx || 0, ry || 0, 0); g.add(o); return o; },
    ground(w, d, m, x, z, y) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); o.rotation.x = -Math.PI / 2; o.position.set(x, y || 0, z); o.receiveShadow = true; g.add(o); return o; },
    puddle(x, z, r, color) {
      const m = new THREE.MeshStandardMaterial({ color: color || 0x0a0e12, roughness: 0.04, metalness: 0.85, transparent: true, opacity: 0.82, emissive: C.blue, emissiveIntensity: 0 });
      const o = new THREE.Mesh(new THREE.CircleGeometry(r, 28), m); o.rotation.x = -Math.PI / 2; o.position.set(x, 0.025, z); o.scale.set(1, U.rand(0.7, 1), 1); o.rotation.z = Math.random() * 3; g.add(o);
      L.puddles.push({ x, z, r: r * 0.9, mat: m, hot: 0 });
    },
    // something Kade can jump-start: it answers with a stunning pulse
    node(x, z, mesh, glowMat) { const n = { pos: new THREE.Vector3(x, 1.2, z), radius: 6.5, cool: 0, mat: glowMat, mesh, hot: 0 }; L.nodes.push(n); return n; }
  };
  return b;
}

// The sky shader and the reflection setup below are made once and reused by every level: rebuilding them per level
// meant recompiling their shaders each time, a visible hitch on every chapter start.
let SKY_MAT = null, ENV = null;
function makeSky(L, top, horizon, ground) {
  const m = SKY_MAT || (SKY_MAT = new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, ground: { value: new THREE.Color() }, flash: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 horizon; uniform vec3 ground; uniform float flash; varying vec3 vP;\nvoid main(){ float h = normalize(vP).y; vec3 c = mix(horizon, top, smoothstep(0.0, 0.55, h)); c = mix(ground, c, smoothstep(-0.12, 0.02, h)); c += flash * vec3(0.5,0.6,0.8) * smoothstep(-0.1,0.6,h); gl_FragColor = vec4(c,1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    side: THREE.BackSide, depthWrite: false, fog: false
  }));
  m.uniforms.top.value.set(top); m.uniforms.horizon.value.set(horizon); m.uniforms.ground.value.set(ground); m.uniforms.flash.value = 0;
  const s = new THREE.Mesh(new THREE.SphereGeometry(480, 24, 14), m); s.renderOrder = -10; L.group.add(s); L.sky = s; L.skyMat = m;
  return m;
}
function makeEnv(L, top, horizon, warm) {
  // a tiny scene just for reflections
  if (!ENV) {
    const sc = new THREE.Scene();
    const sm = new THREE.Mesh(new THREE.SphereGeometry(50, 16, 10), new THREE.ShaderMaterial({ uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() } }, vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: 'uniform vec3 top; uniform vec3 horizon; varying vec3 vP; void main(){ float h=normalize(vP).y; gl_FragColor=vec4(mix(horizon*0.5, top, smoothstep(-0.2,0.7,h)),1.0); }', side: THREE.BackSide }));
    sc.add(sm);
    const panelM = new THREE.MeshBasicMaterial(), panelG = new THREE.BoxGeometry(6, 3, 0.2);
    for (let i = 0; i < 5; i++) { const p = new THREE.Mesh(panelG, panelM); const a = i * 1.3; p.position.set(Math.sin(a) * 30, 6 + i * 3, Math.cos(a) * 30); p.lookAt(0, 0, 0); sc.add(p); }
    ENV = { sc, sm, panelM, pm: new THREE.PMREMGenerator(G.renderer) };
  }
  ENV.sm.material.uniforms.top.value.set(top); ENV.sm.material.uniforms.horizon.value.set(horizon); ENV.panelM.color.set(warm).multiplyScalar(3);
  const rt = ENV.pm.fromScene(ENV.sc, 0.035);
  L.envRT = rt; return rt.texture;
}
function makeRain(L, count, area, height) {
  const pos = new Float32Array(count * 6), sp = new Float32Array(count);
  for (let i = 0; i < count; i++) { const x = U.rand(-area, area), y = U.rand(0, height), z = U.rand(-area, area); pos.set([x, y, z, x + 0.03, y - 0.55, z], i * 6); sp[i] = U.rand(22, 30); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.LineBasicMaterial({ color: 0x9fb2c6, transparent: true, opacity: 0.28, depthWrite: false });
  const o = new THREE.LineSegments(geo, m); o.frustumCulled = false; L.group.add(o);
  L.rain = { update(dt) { for (let i = 0; i < count; i++) { const j = i * 6; let y = pos[j + 1] - sp[i] * dt; if (y < 0) y += height; pos[j + 1] = y; pos[j + 4] = y - 0.55; } geo.attributes.position.needsUpdate = true; o.position.set(G.camera.position.x, 0, G.camera.position.z); } };
}
// The Null Coil, seen from far away. It is the goal from the first minute.
function makeDistantCoil(L, x, z, s) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
  const dark = new THREE.MeshBasicMaterial({ color: 0x0c1117, fog: false });
  const hill = new THREE.Mesh(new THREE.ConeGeometry(120, 40, 12), dark); hill.position.y = 10; g.add(hill);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 7, 90, 8), dark); tower.position.y = 70; g.add(tower);
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.9, 1.3), fog: false });
  const rings = [];
  for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(9 - i * 1.5, 0.5, 6, 24), glow); r.rotation.x = Math.PI / 2; r.position.y = 92 + i * 10; g.add(r); rings.push(r); }
  const beamM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.15, 0.8), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.2, 400, 8, 1, true), beamM); beam.position.y = 315; g.add(beam);
  L.group.add(g); L.coil = { g, rings, beamM, glow };
}
function makeGates(L, width, x) {
  L.gates = [];
  for (let i = 0; i < 2; i++) {
    const t = tiled('cutline', width / 6, 1);
    const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(width, 4.5), m); o.position.set(x || 0, 2.25, 0); o.visible = false; L.group.add(o);
    L.gates.push({ mesh: o, mat: m, tex: t, on: false });
  }
}
function makeExit(L) {
  const g = new THREE.Group(); g.visible = false;
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.7, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.3, 0.4), transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.3, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.2, 2.6), transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })); ring2.rotation.x = -Math.PI / 2; ring2.position.y = 0.06; g.add(ring2);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 7, 20, 1, true), new THREE.MeshBasicMaterial({ map: tex('beam'), color: 0xffd0c8, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.y = 3.5; g.add(beam);
  L.group.add(g); L.exitMarker = g; L.exitRings = [ring, ring2];
}
function lights(L, o) {
  const hemi = new THREE.HemisphereLight(o.skyCol, o.groundCol, o.hemi); L.group.add(hemi); L.hemi = hemi;
  const sun = new THREE.DirectionalLight(o.sunCol, o.sun); sun.position.set(o.dir[0], o.dir[1], o.dir[2]);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -24; sc.right = 24; sc.top = 24; sc.bottom = -24; sc.near = 1; sc.far = 90; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  L.group.add(sun); L.group.add(sun.target); L.sun = sun; L.sunDir = new THREE.Vector3(o.dir[0], o.dir[1], o.dir[2]); L.sunBase = o.sun;
}

/* ------------------------------------------------------------------ levels */
function newLevel(id) {
  return { id, group: new THREE.Group(), colliders: [], nodes: [], puddles: [], encounters: [], zones: [], props: {}, t: 0, bounds: null, updaters: [], storm: 0, stormT: U.rand(4, 9) };
}
// a zone = a stretch of the level whose lights come on once it's been cleared
function zone(L) { const z = { mats: [], lights: [], pow: 0, target: 0, lightMax: 0 }; L.zones.push(z); return z; }
function zoneOf(L, z) { let best = 0; for (let i = 0; i < L.encounters.length; i++) if (z < L.encounters[i].arena.z1 + 5) best = i; return Math.min(best, L.zones.length - 1); }

/* ---- Chapter 1: Lantern Street ---- */
function buildStreet() {
  const L = newLevel(1), b = builder(L), rnd = U.rng(42);
  L.bounds = { x0: -7, x1: 7, z0: -122, z1: 11 };
  L.spawn = { kade: { x: 1.2, z: 4 }, wren: { x: -1.2, z: 4.6 }, yaw: Math.PI };
  L.exit = { x: 0, z: -118 };
  L.encounters = [
    { trigger: -14, arena: { z0: -38, z1: -9 }, entry: { x: 0, z: -11 }, waves: [[['snip', 3]], [['snip', 4]]] },
    { trigger: -50, arena: { z0: -76, z1: -45 }, entry: { x: 0, z: -47 }, waves: [[['snip', 3], ['spitter', 2]], [['snip', 4], ['spitter', 2]]] },
    { trigger: -88, arena: { z0: -114, z1: -83 }, entry: { x: 0, z: -85 }, waves: [[['snip', 4], ['spitter', 2]], [['snip', 5], ['spitter', 3]]] }
  ];
  L.fog = [0x0a1016, 0.02];
  makeSky(L, 0x070b12, 0x18222e, 0x05070a);
  lights(L, { skyCol: 0x3c4c66, groundCol: 0x1c1712, hemi: 1.15, sunCol: 0x9db4dc, sun: 1.5, dir: [14, 26, 10] });
  L.envColors = [0x0c1420, 0x1a2430, 0xffb060];
  for (let i = 0; i < 3; i++) zone(L);

  // street and kerbs
  b.ground(14, 140, mat(0xffffff, { map: tiled('cobble', 5, 50), roughness: 0.42, metalness: 0.1 }), 0, -56);
  for (const s of [1, -1]) b.box(1.6, 0.1, 140, mat(0x595a58, { map: tiled('concrete', 1, 60), roughness: 0.6 }), s * 7.8, 0.05, -56);
  // buildings both sides. One material per zone and tint; each building's size goes into its UVs instead of the
  // texture repeat, so the whole row can share materials and fold into a few draw calls.
  const facadeMats = {};
  for (const s of [1, -1]) {
    let z = 16;
    while (z > -134) {
      const w = 8 + rnd() * 7, h = 9 + rnd() * 8, d = 9;
      const zi = zoneOf(L, z - w / 2), col = [0xb0a79c, 0x9c9790, 0xb8a894][(rnd() * 3) | 0], key = zi + ':' + col;
      let m = facadeMats[key];
      if (!m) { m = facadeMats[key] = new THREE.MeshStandardMaterial({ map: tiled('facade', 1, 1), emissiveMap: tiled('facadeLit', 1, 1), emissive: 0xffc890, emissiveIntensity: 0.02, roughness: 0.85, color: col }); L.zones[zi].mats.push({ m, max: 0.8, min: 0.02 }); }
      const fb = b.box(d, h, w - 0.2, m, s * (8.6 + d / 2), h / 2, z - w / 2);
      const uv = fb.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 6.5, uv.getY(i) * h / 11);
      // shopfront awning
      if (rnd() < 0.7) { const a = b.box(1.8, 0.08, w * 0.7, mat([0x7a3b2e, 0x51604a, 0x8a6a3a, 0x3f4d63][(rnd() * 4) | 0], { map: tex('canvas'), roughness: 0.95 }), s * 7.8, 3.1, z - w / 2); a.rotation.z = s * 0.3; }
      b.box(0.2, 2.4, 1.2, mat(0x2a2420, { roughness: 0.7 }), s * 8.52, 1.2, z - w / 2 + U.rand(-2, 2));   // door
      z -= w;
    }
  }
  // end walls
  b.box(40, 14, 1, mat(0x8a8078, { map: tiled('brick', 8, 3) }), 0, 7, 12.5);
  // lampposts (they come back on as each stretch is cleared) and the lantern strings across the street
  const iron = mat(0x1d2023, { roughness: 0.5, metalness: 0.7 });
  for (let i = 0; i < 10; i++) {
    const z = 6 - i * 13.5, s = i % 2 ? 1 : -1, zn = L.zones[zoneOf(L, z)];
    b.cyl(0.09, 0.13, 5, iron, s * 6.4, 2.5, z, true, 8);
    b.box(1.1, 0.08, 0.08, iron, s * 5.9, 4.9, z);
    if (!zn.lampM) { zn.lampM = new THREE.MeshStandardMaterial({ color: 0x2a2620, emissive: 0xffb866, emissiveIntensity: 0, roughness: 0.4 }); zn.mats.push({ m: zn.lampM, max: 3.2, min: 0 }); }
    b.box(0.34, 0.42, 0.34, zn.lampM, s * 5.4, 4.66, z).castShadow = false;
    if (i % 2 === 0 || i === 9) { const pl = new THREE.PointLight(0xffb060, 0, 24, 1.6); pl.position.set(s * 5.2, 4.4, z); L.group.add(pl); zn.lights.push(pl); zn.lightMax = 90; }
  }
  const lanternCols = [0xd94a3a, 0xe0a040, 0xd8cfb0, 0x4fa0c8], lanternMats = {}, strings = [];
  for (let i = 0; i < 16; i++) {
    const z = 2 - i * 8, zi = zoneOf(L, z), zn = L.zones[zi];
    const pts = []; for (let k = 0; k <= 10; k++) { const u = k / 10; pts.push(new THREE.Vector3(-8.4 + u * 16.8, 6.4 - Math.sin(u * Math.PI) * 1.1, z)); }
    for (let k = 0; k < 10; k++) strings.push(pts[k], pts[k + 1]);
    for (let k = 1; k < 10; k++) {
      const col = lanternCols[(i + k) % 4], key = zi + ':' + col;
      // one material per colour per zone: they all light up together anyway, and shared materials fold into one draw call
      let lm = lanternMats[key];
      if (!lm) { lm = lanternMats[key] = new THREE.MeshStandardMaterial({ color: new THREE.Color(col).multiplyScalar(0.35), emissive: col, emissiveIntensity: 0, roughness: 0.7 }); zn.mats.push({ m: lm, max: 1.9, min: 0 }); }
      const o = b.ball(0.17, lm, pts[k].x, pts[k].y - 0.2, z); o.scale.y = 1.25; o.castShadow = false;
    }
  }
  L.group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(strings), new THREE.LineBasicMaterial({ color: 0x15171a })));   // all sixteen strings, one draw
  // overhead power lines
  for (const x of [-6.9, 6.9]) { const pts = []; for (let k = 0; k <= 40; k++) pts.push(new THREE.Vector3(x, 8.2 - Math.abs(Math.sin(k * Math.PI / 4)) * 0.5, 12 - k * 3.5)); L.group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x0c0d0e }))); }
  // market stalls
  const woodM = mat(0xffffff, { map: tiled('wood', 1, 1), roughness: 0.8 });
  const stall = (x, z, col, goods) => {
    b.box(2.4, 0.9, 1.1, woodM, x, 0.45, z, true);
    for (const dx of [-1.15, 1.15]) for (const dz of [-0.5, 0.5]) b.cyl(0.04, 0.04, 2.5, woodM, x + dx, 1.25, z + dz, false, 6);
    const a = b.box(2.7, 0.06, 1.6, mat(col, { map: tex('canvas'), roughness: 0.95 }), x, 2.55, z); a.rotation.z = x < 0 ? -0.14 : 0.14;
    for (let i = 0; i < 7; i++) { const c = goods[(Math.random() * goods.length) | 0]; b.ball(0.13, mat(c, { roughness: 1 }), x - 0.95 + i * 0.32, 1.02, z + U.rand(-0.25, 0.25)); }
  };
  const yarnCols = [0xb8862f, 0x9c4a2f, 0x6f7d5a, 0x2f3f66, 0xd8cfba, 0x8f2433, 0x7a6a8a];
  stall(-5.3, 4.5, 0x7a2b2e, yarnCols);                        // Wren's stall
  L.props.stall = new THREE.Vector3(-5.3, 0, 4.5);
  stall(5.4, -20, 0x51604a, [0xc8a050, 0x8a5a30, 0xb04030]); stall(-5.4, -30, 0x8a6a3a, [0x7a8a4a, 0xc0b080]);
  stall(5.4, -58, 0x3f4d63, [0xd0c8b0, 0x9a8a70]); stall(-5.4, -66, 0x7a3b2e, [0xb86a3a, 0x8a3a2a]);
  stall(-5.4, -94, 0x51604a, [0xc8a050, 0xd8cfba]); stall(5.4, -104, 0x8a6a3a, [0x9c4a2f, 0x6f7d5a]);
  // crates and barrels
  const crate = (x, z, s) => b.box(s, s, s, woodM, x, s / 2, z, true);
  const barrel = (x, z) => b.cyl(0.42, 0.38, 1.0, mat(0x5a3f28, { roughness: 0.8 }), x, 0.5, z, true, 10);
  crate(5.8, -12.5, 1.0); crate(-5.9, -22, 0.9); barrel(-6, -40.5); barrel(5.9, -42); crate(-5.8, -52, 1.1); barrel(6, -70); crate(5.9, -80, 1); barrel(-6, -79.5); crate(-5.8, -108, 1); barrel(5.9, -92);
  // Kade's van (Gerald) and the ladder against the junction pole
  const vanM = mat(0x6d7468, { roughness: 0.5, metalness: 0.3 });
  b.box(2.1, 2.0, 4.4, vanM, 5.4, 1.25, 8.4, true); b.box(2.0, 1.2, 1.3, vanM, 5.4, 0.85, 5.6, true);
  b.box(1.8, 0.7, 0.1, mat(0x0c1014, { roughness: 0.1, metalness: 0.8 }), 5.4, 1.75, 6.2);
  for (const dz of [5.6, 9.6]) for (const dx of [-1, 1]) { const w = b.cyl(0.36, 0.36, 0.24, mat(0x0c0c0d, { roughness: 0.9 }), 5.4 + dx * 1.0, 0.36, dz, false, 12); w.rotation.z = Math.PI / 2; }
  b.box(2.12, 0.3, 4.42, mat(C.blue, { roughness: 0.5, emissive: C.blue, emissiveIntensity: 0.1 }), 5.4, 1.0, 8.4);
  const pole = new THREE.Vector3(3.4, 0, 0.5); L.props.pole = pole;
  b.cyl(0.12, 0.15, 7.5, mat(0x3a2f26, { roughness: 0.9 }), pole.x, 3.75, pole.z, true, 8);
  b.box(1.8, 0.12, 0.12, mat(0x3a2f26), pole.x, 6.9, pole.z);
  const jb = b.box(0.5, 0.7, 0.3, mat(0x4a4f4a, { roughness: 0.5, metalness: 0.5 }), pole.x, 3.6, pole.z + 0.24);
  const jbGlow = new THREE.MeshStandardMaterial({ color: 0x101010, emissive: C.blue, emissiveIntensity: 0 }); b.box(0.2, 0.1, 0.05, jbGlow, pole.x, 3.8, pole.z + 0.4); L.props.jbGlow = jbGlow;
  for (const dx of [-0.25, 0.25]) { const r = b.box(0.05, 4.2, 0.05, mat(0xb9a44a, { roughness: 0.5, metalness: 0.5 }), pole.x + dx, 2.0, pole.z + 0.95); r.rotation.x = -0.26; }
  for (let i = 0; i < 9; i++) b.box(0.5, 0.04, 0.04, mat(0xb9a44a, { roughness: 0.5, metalness: 0.5 }), pole.x, 0.35 + i * 0.42, pole.z + 1.42 - i * 0.112);
  // street cabinets: power nodes
  const nodeAt = (x, z) => {
    const gm = new THREE.MeshStandardMaterial({ color: 0x0c1014, emissive: C.blue, emissiveIntensity: 0.25 });
    const body = b.box(0.9, 1.5, 0.6, mat(0x4d5a50, { roughness: 0.55, metalness: 0.4 }), x, 0.75, z, true);
    b.box(0.5, 0.12, 0.05, gm, x, 1.2, z + (x < 0 ? 0 : 0) + 0.31); b.cyl(0.07, 0.07, 0.5, mat(0xd8d2c4, { roughness: 0.3 }), x, 1.75, z, false, 8); b.ball(0.11, gm, x, 2.05, z);
    b.node(x, z, body, gm);
  };
  nodeAt(-6.3, -17); nodeAt(6.3, -31); nodeAt(6.3, -54); nodeAt(-6.3, -68); nodeAt(-6.3, -90); nodeAt(6.3, -109);
  // puddles
  for (const p of [[-2, -20, 2.4], [3, -27, 2.0], [-1, -33, 1.7], [2, -56, 2.6], [-3, -63, 2.1], [1.5, -70, 1.8], [-2.5, -92, 2.4], [2.5, -100, 2.6], [-1, -108, 2.0], [0, 2, 1.6], [-3, -44, 1.5]]) b.puddle(p[0], p[1], p[2]);
  makeDistantCoil(L, 0, -430, 1);
  makeRain(L, 1500, 22, 16);
  makeGates(L, 14); makeExit(L);
  return L;
}

/* ---- Chapter 2: Halloran Mill ---- */
function buildMill() {
  const L = newLevel(2), b = builder(L), rnd = U.rng(77);
  L.bounds = { x0: -10, x1: 10, z0: -104, z1: 9 };
  L.spawn = { kade: { x: 1.4, z: 3 }, wren: { x: -1.2, z: 3.4 }, yaw: Math.PI };
  L.exit = { x: 0, z: -99 };
  L.encounters = [
    { trigger: -12, arena: { z0: -36, z1: -7 }, entry: { x: 0, z: -9 }, waves: [[['snip', 4]], [['bulwark', 1], ['snip', 3]]] },
    { trigger: -46, arena: { z0: -70, z1: -41 }, entry: { x: 0, z: -43 }, waves: [[['spitter', 3], ['bulwark', 1]], [['bulwark', 2], ['snip', 3]]] },
    { trigger: -79, arena: { z0: -102, z1: -75 }, entry: { x: 0, z: -77 }, waves: [[['snip', 4], ['spitter', 2], ['bulwark', 1]], [['bulwark', 2], ['spitter', 3], ['snip', 2]]] }
  ];
  L.fog = [0x0d0c0b, 0.017];
  makeSky(L, 0x06080c, 0x10141a, 0x050505);
  lights(L, { skyCol: 0x565a66, groundCol: 0x2c2218, hemi: 1.1, sunCol: 0xaebfdc, sun: 1.25, dir: [10, 28, 6] });
  L.envColors = [0x14161a, 0x221c16, 0xffa050];
  for (let i = 0; i < 3; i++) zone(L);
  const brickM = (rx, ry) => mat(0xa59a8e, { map: tiled('brick', rx, ry), roughness: 0.9 });
  const woodM = mat(0xffffff, { map: tiled('wood', 1, 1), roughness: 0.75 }), beamM = mat(0x2a211a, { roughness: 0.9 }), iron = mat(0x24282b, { roughness: 0.5, metalness: 0.7 });
  b.ground(21, 116, mat(0xd8d0c4, { map: tiled('wood', 5, 28), roughness: 0.62 }), 0, -48);
  for (const s of [1, -1]) b.box(1, 11, 116, brickM(28, 3), s * 10.5, 5.5, -48);
  b.box(22, 11, 1, brickM(6, 3), 0, 5.5, 9.5); b.box(22, 11, 1, brickM(6, 3), 0, 5.5, -104.5);
  const roof = b.ground(22, 116, mat(0x14110e, { roughness: 1, side: THREE.DoubleSide }), 0, -48, 11); roof.castShadow = false; roof.receiveShadow = false;
  for (let i = 0; i < 15; i++) { const z = 6 - i * 8; b.box(21, 0.5, 0.4, beamM, 0, 9.6, z).castShadow = false; b.box(0.3, 1.5, 0.3, beamM, 0, 10.3, z).castShadow = false; }
  for (const x of [-5, 5]) b.box(0.35, 0.35, 116, beamM, x, 9.2, -48).castShadow = false;
  // tall windows with moonlight coming through
  const glass = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.66, 0.95) }), shaftM = new THREE.MeshBasicMaterial({ color: 0x8fb0e8, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (let i = 0; i < 14; i++) for (const s of [1, -1]) {
    const z = 4 - i * 8;
    b.plane(1.9, 4.6, glass, s * 9.98, 6, z, 0, -s * Math.PI / 2);
    b.box(0.1, 4.7, 0.12, iron, s * 9.94, 6, z).castShadow = false; b.box(0.1, 0.12, 2.0, iron, s * 9.94, 6, z).castShadow = false;
    const sh = b.plane(1.9, 9, shaftM, s * 6.6, 3.2, z, 0, 0); sh.rotation.set(0, -s * Math.PI / 2, s * 0.86); sh.rotation.order = 'YXZ';
  }
  // looms down both sides
  const loom = (x, z, col) => {
    b.box(2.4, 1.0, 2.6, mat(0x3a2e24, { roughness: 0.85 }), x, 0.5, z, true);
    for (const dx of [-1.1, 1.1]) for (const dz of [-1.2, 1.2]) b.box(0.14, 2.6, 0.14, beamM, x + dx, 1.3, z + dz);
    b.box(2.4, 0.14, 0.14, beamM, x, 2.6, z - 1.2); b.box(2.4, 0.14, 0.14, beamM, x, 2.6, z + 1.2); b.box(0.14, 0.14, 2.5, beamM, x - 1.1, 2.6, z); b.box(0.14, 0.14, 2.5, beamM, x + 1.1, 2.6, z);
    const wp = b.plane(2.0, 2.7, new THREE.MeshBasicMaterial({ map: tiled('warp', 6, 1), color: col === C.red ? new THREE.Color(1.6, 0.15, 0.2) : 0xcfc6b0, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }), x, 1.75, z, -1.15, 0);
    const roll = b.cyl(0.22, 0.22, 2.0, mat(col, { roughness: 1 }), x, 1.2, z + 1.1, false, 10); roll.rotation.z = Math.PI / 2;
    b.box(2.1, 0.9, 0.06, iron, x, 2.0, z - 0.2);
  };
  const cloth = [0xb8862f, 0x9c4a2f, 0x6f7d5a, 0x2f3f66, 0xd8cfba, 0x7a6a8a];
  for (let i = 0; i < 13; i++) { const z = -8 - i * 7.2; if (Math.abs(z + 40) < 3 || Math.abs(z + 73) < 3) continue; loom(-7.9, z, cloth[i % 6]); loom(7.9, z - 3.2, cloth[(i + 3) % 6]); }
  // dyed cloth hung from the beams, swaying
  const hang = [];
  for (let i = 0; i < 20; i++) {
    const z = -4 - i * 5 + rnd() * 2, x = (rnd() - 0.5) * 12, h = 2.5 + rnd() * 2.5;
    const cm = mat(cloth[(rnd() * 6) | 0], { roughness: 1, side: THREE.DoubleSide, map: tex('canvas') });
    const geo = new THREE.PlaneGeometry(1.9, h, 1, 4); geo.translate(0, -h / 2, 0);
    const o = new THREE.Mesh(geo, cm); o.position.set(x, 9.3, z); o.rotation.y = rnd() * 0.6 - 0.3; o.castShadow = true; o.userData.keep = true; L.group.add(o); hang.push({ o, ph: rnd() * 6 });
  }
  L.updaters.push((dt, t) => { for (const h of hang) h.o.rotation.x = Math.sin(t * 0.9 + h.ph) * 0.06; });
  // work lamps (zone lights)
  for (let i = 0; i < 9; i++) {
    const z = -2 - i * 12, zn = L.zones[zoneOf(L, z)], x = i % 2 ? 3 : -3;
    b.cyl(0.015, 0.015, 3, iron, x, 8, z, false, 4).castShadow = false;
    const sh = b.cyl(0.12, 0.42, 0.3, mat(0x3a4a3f, { roughness: 0.5, metalness: 0.5, side: THREE.DoubleSide }), x, 6.45, z, false, 12); sh.castShadow = false;
    if (!zn.lampM) { zn.lampM = new THREE.MeshStandardMaterial({ color: 0x2a2620, emissive: 0xffb866, emissiveIntensity: 0 }); zn.mats.push({ m: zn.lampM, max: 6, min: 0 }); }
    b.ball(0.12, zn.lampM, x, 6.36, z).castShadow = false;
    if (i % 2 === 0) { const pl = new THREE.PointLight(0xffb060, 0, 26, 1.5); pl.position.set(x, 6.1, z); L.group.add(pl); zn.lights.push(pl); zn.lightMax = 110; }
  }
  // Wren's corner: workbench, yarn wall, the basket with the cocoon in it
  b.box(3.0, 0.9, 1.2, woodM, 7.2, 0.45, 4.4, true);
  const lampM = new THREE.MeshStandardMaterial({ color: 0x2a2620, emissive: 0xffc070, emissiveIntensity: 5 });
  b.cyl(0.03, 0.05, 0.6, iron, 8.3, 1.2, 4.6, false, 6); b.ball(0.1, lampM, 8.3, 1.56, 4.6).castShadow = false;
  const wl = new THREE.PointLight(0xffb060, 60, 16, 1.6); wl.position.set(7.6, 2.3, 4.2); L.group.add(wl);
  for (let r = 0; r < 4; r++) { b.box(0.4, 0.06, 5.4, woodM, -9.75, 1.0 + r * 0.8, 3); for (let k = 0; k < 9; k++) { const c = b.cyl(0.08, 0.16, 0.36, mat(yarnPal[(r * 3 + k) % yarnPal.length], { roughness: 1 }), -9.72, 1.22 + r * 0.8, 0.6 + k * 0.6, false, 8); } }
  const basket = b.cyl(0.36, 0.28, 0.4, mat(0x8a6a3a, { roughness: 1 }), 6.2, 1.1, 4.4, false, 12);
  const cocoon = b.ball(0.22, mat(0xefe7d6, { roughness: 1, emissive: 0xffe0c0, emissiveIntensity: 0.1 }), 6.2, 1.38, 4.4); cocoon.scale.set(0.8, 1.2, 0.8);
  L.props.cocoon = cocoon; L.props.bench = new THREE.Vector3(6.2, 1.4, 4.4);
  // mill motors: power nodes
  const motor = (x, z) => {
    const gm = new THREE.MeshStandardMaterial({ color: 0x0c1014, emissive: C.blue, emissiveIntensity: 0.25 });
    b.box(1.2, 0.4, 1.0, iron, x, 0.2, z);
    const body = b.cyl(0.5, 0.5, 1.1, mat(0x4a5548, { roughness: 0.5, metalness: 0.5 }), x, 0.9, z, true, 14); body.rotation.z = Math.PI / 2;
    const wh = b.cyl(0.62, 0.62, 0.12, iron, x + 0.7, 0.9, z, false, 16); wh.rotation.z = Math.PI / 2;
    b.box(0.3, 0.16, 0.3, gm, x, 1.5, z);
    b.node(x, z, body, gm);
  };
  motor(-4.6, -16); motor(4.6, -29); motor(4.6, -50); motor(-4.6, -62); motor(-4.6, -84); motor(4.6, -93);
  // dye room at the far end: vats, and spilled dye that conducts
  const vat = (x, z, col) => { b.cyl(1.25, 1.1, 0.95, mat(0x5a4a3a, { roughness: 0.8 }), x, 0.48, z, true, 16); const s = b.cyl(1.12, 1.12, 0.04, mat(col, { roughness: 0.1, metalness: 0.4 }), x, 0.94, z, false, 16); s.castShadow = false; };
  vat(-7.6, -80, 0x24356a); vat(7.6, -86, 0x7a1c2a); vat(-7.6, -94, 0x9a7420);
  b.puddle(-3.5, -82, 2.3, 0x101a3c); b.puddle(3.5, -89, 2.5, 0x3a0c14); b.puddle(-2, -95, 2.0, 0x3a2c0a); b.puddle(2, -22, 1.8, 0x101a3c); b.puddle(-2.5, -56, 2.2, 0x3a0c14);
  // Ilse's loom, still strung with red warp, and the wall of photographs
  loom(0, -102.2, C.red); L.props.ilse = new THREE.Vector3(0, 0, -102.2);
  for (let i = 0; i < 7; i++) { b.box(0.05, 0.5, 0.4, mat(0x3a2e24), -9.95, 1.6 + (i % 2) * 0.7, -92 - i * 0.6); b.box(0.02, 0.38, 0.28, mat(0xb8b0a0, { roughness: 0.6 }), -9.92, 1.6 + (i % 2) * 0.7, -92 - i * 0.6); }
  // crates
  for (const p of [[9, -4], [-9, -39.5], [9, -41], [8.8, -73], [-8.8, -72]]) b.box(1.1, 1.1, 1.1, woodM, p[0], 0.55, p[1], true);
  makeGates(L, 20); makeExit(L);
  return L;
}
const yarnPal = [0xb8862f, 0x9c4a2f, 0x6f7d5a, 0x2f3f66, 0xd8cfba, 0x8f2433, 0x7a6a8a, 0x4a6a6a, 0xc8a070];

/* ---- Chapter 3: Substation Nine ---- */
function buildSubstation() {
  const L = newLevel(3), b = builder(L), rnd = U.rng(303);
  L.bounds = { x0: -13, x1: 13, z0: -118, z1: 11 };
  L.spawn = { kade: { x: 1.4, z: 4 }, wren: { x: -1.2, z: 4.4 }, yaw: Math.PI };
  L.exit = { x: 0, z: -114 };
  L.encounters = [
    { trigger: -12, arena: { z0: -40, z1: -7 }, entry: { x: 0, z: -9 }, waves: [[['shearer', 2], ['snip', 3]], [['shearer', 3], ['spitter', 2]]] },
    { trigger: -50, arena: { z0: -78, z1: -45 }, entry: { x: 0, z: -47 }, waves: [[['bulwark', 1], ['shearer', 2], ['spitter', 2]], [['snip', 5], ['shearer', 2]]] },
    { trigger: -87, arena: { z0: -116, z1: -83 }, entry: { x: 0, z: -85 }, waves: [[['bulwark', 2], ['spitter', 3]], [['shearer', 3], ['bulwark', 1], ['snip', 3], ['spitter', 2]]] }
  ];
  L.fog = [0x0a0e13, 0.016];
  makeSky(L, 0x05070b, 0x1a2029, 0x040506);
  lights(L, { skyCol: 0x44506a, groundCol: 0x1a1a16, hemi: 1.1, sunCol: 0xa8bce0, sun: 1.5, dir: [-12, 28, 12] });
  L.envColors = [0x0a1018, 0x1c2430, 0xffd090];
  L.stormy = true;
  for (let i = 0; i < 3; i++) zone(L);
  const steel = mat(0x4a5157, { roughness: 0.5, metalness: 0.75 }), ceramic = mat(0xd8d2c4, { roughness: 0.3 }), dark = mat(0x22262a, { roughness: 0.6, metalness: 0.6 });
  b.ground(60, 150, mat(0xffffff, { map: tiled('gravel', 16, 40), roughness: 0.85 }), 0, -54);
  b.ground(8, 130, mat(0x8a8b88, { map: tiled('concrete', 2, 32), roughness: 0.55 }), 0, -54, 0.01);
  // fences
  const fenceM = new THREE.MeshBasicMaterial({ map: tiled('fence', 70, 2), transparent: true, side: THREE.DoubleSide, alphaTest: 0.3, color: 0x7d858c });
  for (const s of [1, -1]) { b.plane(140, 3.4, fenceM, s * 13.6, 1.7, -54, 0, Math.PI / 2); for (let i = 0; i < 24; i++) b.cyl(0.05, 0.05, 3.6, steel, s * 13.6, 1.8, 12 - i * 6, false, 6); }
  b.plane(28, 3.4, fenceM, 0, 1.7, 11.6, 0, 0);
  // gantries with insulator strings and conductors
  for (let i = 0; i < 5; i++) {
    const z = 0 - i * 29;
    for (const s of [1, -1]) { b.box(0.5, 10, 0.5, steel, s * 12.4, 5, z, true); const br = b.box(0.2, 4, 0.2, steel, s * 11.2, 8.3, z); br.rotation.z = s * 0.7; }
    b.box(25.4, 0.5, 0.5, steel, 0, 10, z).castShadow = false;
    for (const x of [-7, 0, 7]) { for (let k = 0; k < 5; k++) b.cyl(0.16, 0.12, 0.14, ceramic, x, 9.5 - k * 0.2, z, false, 10).castShadow = false; }
  }
  for (const x of [-7, 0, 7]) { const pts = []; for (let k = 0; k <= 40; k++) { const z = 0 - k * 2.9; pts.push(new THREE.Vector3(x, 8.5 - Math.sin(((z % 29) / 29) * Math.PI) * -0.9 - 0.9, z)); } L.group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x0b0c0d }))); }
  // transformers
  const transformer = (x, z) => {
    b.box(3.0, 0.3, 2.6, mat(0x8a8b88, { map: tex('concrete') }), x, 0.15, z);
    b.box(2.4, 2.6, 1.9, mat(0x566058, { roughness: 0.55, metalness: 0.4, map: tex('metal') }), x, 1.6, z, true);
    for (let i = 0; i < 7; i++) for (const s of [1, -1]) b.box(0.06, 1.9, 0.5, dark, x - 0.9 + i * 0.3, 1.5, z + s * 1.2).castShadow = false;
    for (const dx of [-0.7, 0, 0.7]) { for (let k = 0; k < 5; k++) b.cyl(0.17 - k * 0.012, 0.13 - k * 0.012, 0.16, ceramic, x + dx, 3.0 + k * 0.2, z, false, 10); }
    const t = b.cyl(0.35, 0.35, 1.8, dark, x, 3.3, z - 0.7, false, 12); t.rotation.z = Math.PI / 2;
  };
  for (const p of [[-9.6, -4], [9.6, -22], [-9.6, -34], [9.6, -52], [-9.6, -64], [9.6, -74], [-9.6, -92], [9.6, -104]]) transformer(p[0], p[1]);
  // breakers
  const breaker = (x, z) => { b.cyl(0.4, 0.5, 0.5, dark, x, 0.25, z, true, 10); for (let k = 0; k < 7; k++) b.cyl(0.2, 0.15, 0.18, ceramic, x, 0.65 + k * 0.24, z, false, 10); b.ball(0.14, steel, x, 2.4, z); };
  for (const p of [[9.5, -10], [-9.5, -18], [9.6, -38], [-9.4, -48], [9.4, -62], [-9.5, -78], [9.5, -90], [-9.5, -106]]) breaker(p[0], p[1]);
  // generators: power nodes
  const genset = (x, z) => {
    const gm = new THREE.MeshStandardMaterial({ color: 0x0c1014, emissive: C.blue, emissiveIntensity: 0.25 });
    const body = b.box(1.9, 1.3, 1.1, mat(0x8a7a3a, { roughness: 0.55, metalness: 0.3, map: tex('metal') }), x, 0.75, z, true);
    b.box(2.0, 0.12, 1.2, dark, x, 0.06, z); b.cyl(0.06, 0.06, 0.8, dark, x + 0.7, 1.8, z, false, 6); b.box(0.6, 0.3, 0.06, gm, x - 0.4, 1.0, z + 0.57); b.box(0.6, 0.3, 0.06, gm, x - 0.4, 1.0, z - 0.57);
    b.node(x, z, body, gm);
  };
  genset(-5.5, -15); genset(5.5, -30); genset(5.5, -54); genset(-5.5, -68); genset(-5.5, -92); genset(5.5, -106);
  // flood lamps (zone lights)
  for (let i = 0; i < 8; i++) {
    const z = -6 - i * 14.5, s = i % 2 ? 1 : -1, zn = L.zones[zoneOf(L, z)];
    b.cyl(0.08, 0.11, 7, steel, s * 12.8, 3.5, z, false, 8);
    if (!zn.lampM) { zn.lampM = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, emissive: 0xdfeaff, emissiveIntensity: 0 }); zn.mats.push({ m: zn.lampM, max: 7, min: 0 }); }
    const h = b.box(0.5, 0.36, 0.2, zn.lampM, s * 12.5, 7, z); h.rotation.y = s * 0.5; h.castShadow = false;
    const pl = new THREE.PointLight(0xcfe0ff, 0, 30, 1.5); pl.position.set(s * 11, 6.6, z); L.group.add(pl); zn.lights.push(pl); zn.lightMax = 130;
  }
  // puddles — it has been raining for hours
  for (const p of [[-3, -14, 2.8], [3, -22, 3.0], [-1, -31, 2.4], [4, -36, 1.8], [2, -52, 3.0], [-4, -60, 2.6], [0, -69, 2.4], [-3, -90, 3.0], [3.5, -97, 2.8], [0, -106, 3.2], [-5, -110, 2.0], [0, 0, 2.0]]) b.puddle(p[0], p[1], p[2]);
  // far pylons
  const farM = new THREE.MeshBasicMaterial({ color: 0x0b0f14, fog: false });
  for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, x = s * (26 + rnd() * 20), z = -10 - i * 16; const p = new THREE.Mesh(new THREE.ConeGeometry(2.4, 26, 4), farM); p.position.set(x, 13, z); L.group.add(p); const a = new THREE.Mesh(new THREE.BoxGeometry(12, 0.4, 0.4), farM); a.position.set(x, 21, z); L.group.add(a); }
  makeDistantCoil(L, 0, -172, 0.62);
  makeRain(L, 2200, 24, 18);
  makeGates(L, 26); makeExit(L);
  return L;
}

/* ---- Chapter 4: top of the Null Coil ---- */
function buildCoil() {
  const L = newLevel(4), b = builder(L), rnd = U.rng(909);
  L.bounds = { circle: 19 };
  L.spawn = { kade: { x: 1.4, z: 14 }, wren: { x: -1.3, z: 14.4 }, yaw: Math.PI };
  L.encounters = []; L.boss = true;
  L.fog = [0x0b1017, 0.0045];
  makeSky(L, 0x05070c, 0x1b2330, 0x06080b);
  lights(L, { skyCol: 0x50607c, groundCol: 0x20201c, hemi: 1.25, sunCol: 0xb0c4e8, sun: 1.7, dir: [10, 30, 14] });
  L.envColors = [0x0a1018, 0x202a38, 0xffd090];
  L.stormy = true;
  const steel = mat(0x444b52, { roughness: 0.45, metalness: 0.8 }), dark = mat(0x1c1f23, { roughness: 0.55, metalness: 0.7 }), ceramic = mat(0xd8d2c4, { roughness: 0.3 });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(20.6, 64), mat(0xffffff, { map: tiled('grate', 26, 26), roughness: 0.5, metalness: 0.6 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; L.group.add(floor);
  const under = new THREE.Mesh(new THREE.CylinderGeometry(20.6, 16, 6, 48), dark); under.position.y = -3.01; L.group.add(under);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(9, 14, 90, 16), dark); stem.position.y = -51; L.group.add(stem);
  for (const y of [0.55, 1.1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(19.8, 0.05, 6, 80), steel); r.rotation.x = Math.PI / 2; r.position.y = y; L.group.add(r); }
  for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; b.cyl(0.05, 0.05, 1.1, steel, Math.sin(a) * 19.8, 0.55, Math.cos(a) * 19.8, false, 5).castShadow = false; }
  // inlaid rings on the deck: give the eye something to judge distance by
  for (const r of [6, 12, 18]) { const o = new THREE.Mesh(new THREE.RingGeometry(r - 0.08, r + 0.08, 64), new THREE.MeshBasicMaterial({ color: 0x5a4a30, side: THREE.DoubleSide })); o.rotation.x = -Math.PI / 2; o.position.y = 0.012; L.group.add(o); }
  // the Coil itself, looming over the north edge
  const cg = new THREE.Group(); cg.position.set(0, 0, -29); L.group.add(cg);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 5, 44, 12), dark); col.position.y = 12; cg.add(col);
  const glowM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.0, 1.3) });
  const rings = [];
  for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(8.5 - Math.abs(i - 1.5) * 1.6, 0.42, 8, 40), glowM); r.rotation.x = Math.PI / 2; r.position.y = 8 + i * 6; cg.add(r); rings.push(r); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; const st = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 5, 5), dark); st.position.set(Math.sin(a) * 4.5, 8 + i * 6, Math.cos(a) * 4.5); st.rotation.z = Math.PI / 2; st.rotation.y = a + Math.PI / 2; cg.add(st); } }
  for (let k = 0; k < 8; k++) { for (let j = 0; j < 6; j++) { const a = k / 8 * Math.PI * 2; const d = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.4, 0.3, 10), ceramic); d.position.set(Math.sin(a) * 4.2, 1 + j * 0.5, Math.cos(a) * 4.2); cg.add(d); } }
  const beamM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.3, 0.9), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.6, 400, 10, 1, true), beamM); beam.position.y = 234; cg.add(beam);
  const coilLight = new THREE.PointLight(0xffd9a0, 500, 70, 1.6); coilLight.position.set(0, 12, -22); L.group.add(coilLight);
  L.coil = { g: cg, rings, beamM, glow: glowM, light: coilLight };
  L.pylonSpots = [0, 1, 2].map(i => { const a = Math.PI / 3 + i * Math.PI * 2 / 3; return { x: Math.sin(a) * 13.5, z: Math.cos(a) * 13.5 }; });
  for (const p of L.pylonSpots) { const len = Math.hypot(p.x, p.z + 29); const c = b.box(0.3, 0.12, len, dark, p.x / 2, 0.06, (p.z - 29) / 2); c.rotation.y = Math.atan2(p.x, p.z + 29); c.castShadow = false; }
  for (const p of [[-5, 4, 2.4], [6, -3, 2.8], [-8, -8, 2.2], [3, 9, 2.0], [10, 6, 2.2], [-11, 3, 2.0]]) b.puddle(p[0], p[1], p[2]);
  // the city, far below, dark until the end
  const cityM = new THREE.MeshStandardMaterial({ map: tex('city'), emissiveMap: tex('cityLit'), emissive: 0xffd9a8, emissiveIntensity: 0.0, roughness: 0.9, color: 0x8a8f96, fog: false });
  const N = 420, inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), cityM, N), d = new THREE.Object3D();
  for (let i = 0; i < N; i++) { const a = rnd() * Math.PI * 2, r = 45 + Math.pow(rnd(), 0.7) * 300, h = 14 + rnd() * 46 * (1 - r / 420), w = 10 + rnd() * 12; d.position.set(Math.sin(a) * r, -92 + h / 2, Math.cos(a) * r); d.scale.set(w, h, 10 + rnd() * 12); d.rotation.y = rnd() * 0.5; d.updateMatrix(); inst.setMatrixAt(i, d.matrix); }
  inst.frustumCulled = false; L.group.add(inst);
  const cityGround = new THREE.Mesh(new THREE.CircleGeometry(460, 32), new THREE.MeshBasicMaterial({ color: 0x06080a, fog: false })); cityGround.rotation.x = -Math.PI / 2; cityGround.position.y = -92; L.group.add(cityGround);
  L.cityMat = cityM; L.cityPow = 0; L.cityTarget = 0; L.dawn = 0; L.dawnTarget = 0;
  L.skyFrom = { top: new THREE.Color(0x05070c), horizon: new THREE.Color(0x1b2330) }; L.skyTo = { top: new THREE.Color(0x35507c), horizon: new THREE.Color(0xf2a468) };
  L.updaters.push((dt) => {
    L.cityPow = U.damp(L.cityPow, L.cityTarget, 0.9, dt); cityM.emissiveIntensity = L.cityPow * 2.2;
    L.dawn = U.damp(L.dawn, L.dawnTarget, 0.5, dt);
    if (L.dawn > 0.001) {
      L.skyMat.uniforms.top.value.lerpColors(L.skyFrom.top, L.skyTo.top, L.dawn); L.skyMat.uniforms.horizon.value.lerpColors(L.skyFrom.horizon, L.skyTo.horizon, L.dawn);
      L.hemi.intensity = 1.25 + L.dawn * 0.9; L.sun.color.setRGB(U.lerp(0.69, 1, L.dawn), U.lerp(0.77, 0.74, L.dawn), U.lerp(0.91, 0.52, L.dawn)); L.sunBase = 1.7 + L.dawn * 1.2;
      if (G.scene.fog) G.scene.fog.color.setRGB(U.lerp(0.043, 0.5, L.dawn), U.lerp(0.063, 0.36, L.dawn), U.lerp(0.09, 0.3, L.dawn));
    }
  });
  makeRain(L, 1800, 24, 18);
  makeGates(L, 2); makeExit(L);
  return L;
}

/* ------------------------------------------------------------------- API */
W.build = function (id) {
  W.dispose();
  const L = [null, buildStreet, buildMill, buildSubstation, buildCoil][id]();
  W.level = L; W.arena = null;
  // hundreds of boxes and cylinders → a few dozen meshes. Anything the level keeps a handle on (lamps, nodes, puddles, gates) stays separate.
  const refs = M.collectRefs(L); M.dedupeMaterials(L.group, refs); M.bake(L.group, refs, { chunk: 40 });
  G.scene.add(L.group);
  G.scene.fog = new THREE.FogExp2(L.fog[0], L.fog[1]);
  G.scene.background = new THREE.Color(L.fog[0]);
  G.scene.environment = makeEnv(L, L.envColors[0], L.envColors[1], L.envColors[2]);
  G.scene.environmentIntensity = 0.55;
  W.applyQuality();
  return L;
};
W.applyQuality = function () {
  const L = W.level; if (!L) return;
  const q = G.save.data.settings.quality;
  L.sun.castShadow = q !== 'low';
  // integrated GPUs keep a 1024 shadow map on High as well: 2048 costs them about 2.7 ms a frame
  const size = q === 'high' && !(G.main && G.main.integrated) ? 2048 : 1024;
  if (L.sun.shadow.mapSize.x !== size) { L.sun.shadow.mapSize.set(size, size); if (L.sun.shadow.map) { L.sun.shadow.map.dispose(); L.sun.shadow.map = null; } }
};
W.dispose = function () {
  const L = W.level; if (!L) return;
  G.scene.remove(L.group);
  // Geometry and textures are freed; materials are deliberately not disposed. Disposing them would also throw away
  // their compiled shader programs, and the next level (often the very same street) would compile them all again.
  const keepTex = new Set(Object.values(TEX));
  L.group.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) for (const k of ['map', 'emissiveMap']) if (m[k] && !keepTex.has(m[k])) m[k].dispose(); }
  });
  if (L.envRT) L.envRT.dispose();
  W.level = null; W.arena = null;
};

// Lights in a zone come on (Kade has fixed that stretch of the street).
W.powerZone = function (i, on) { const z = W.level && W.level.zones[i]; if (z) z.target = on ? 1 : 0; };
W.setGate = function (arena) {
  const L = W.level; W.arena = arena;
  const xMid = L.bounds.circle ? 0 : (L.bounds.x0 + L.bounds.x1) / 2;
  L.gates[0].on = L.gates[1].on = !!arena;
  if (arena) { L.gates[0].mesh.position.set(xMid, 2.25, arena.z0); L.gates[1].mesh.position.set(xMid, 2.25, arena.z1); L.gates[0].mesh.visible = L.gates[1].mesh.visible = true; }
};
W.showExit = function (on) { const L = W.level; if (L.exit) { L.exitMarker.visible = on; L.exitMarker.position.set(L.exit.x, 0, L.exit.z); } };

/* Keep a circle (a character) inside the level and out of the furniture. */
W.resolve = function (p, r, free) {
  const L = W.level; if (!L) return;
  const b = L.bounds;
  if (b.circle) { const d = Math.hypot(p.x, p.z), m = b.circle - r; if (d > m) { p.x *= m / d; p.z *= m / d; } }
  else { p.x = U.clamp(p.x, b.x0 + r, b.x1 - r); p.z = U.clamp(p.z, b.z0 + r, b.z1 - r); }
  if (W.arena && !free) p.z = U.clamp(p.z, W.arena.z0 + r, W.arena.z1 - r);
  const cs = L.colliders;
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i];
    if (c.r !== undefined) {
      const dx = p.x - c.cx, dz = p.z - c.cz, d = Math.hypot(dx, dz), m = c.r + r;
      if (d < m) { if (d < 1e-4) { p.x += m; } else { p.x = c.cx + dx / d * m; p.z = c.cz + dz / d * m; } }
    } else if (p.x > c.x0 - r && p.x < c.x1 + r && p.z > c.z0 - r && p.z < c.z1 + r) {
      const a = p.x - (c.x0 - r), bb = (c.x1 + r) - p.x, cc = p.z - (c.z0 - r), dd = (c.z1 + r) - p.z, mn = Math.min(a, bb, cc, dd);
      if (mn === a) p.x = c.x0 - r; else if (mn === bb) p.x = c.x1 + r; else if (mn === cc) p.z = c.z0 - r; else p.z = c.z1 + r;
    }
  }
};
// A free spot for spawning, inside the current arena.
W.spawnPoint = function (near, minD, maxD) {
  const L = W.level, p = new THREE.Vector3();
  for (let i = 0; i < 30; i++) {
    const a = Math.random() * Math.PI * 2, d = U.rand(minD, maxD);
    p.set(near.x + Math.sin(a) * d, 0, near.z + Math.cos(a) * d);
    const q = p.clone(); W.resolve(q, 0.8);
    if (q.distanceTo(p) < 0.05) return p;
  }
  W.resolve(p, 0.8); return p;
};
W.puddleAt = function (p) { const L = W.level; for (const pd of L.puddles) if (Math.hypot(p.x - pd.x, p.z - pd.z) < pd.r) return pd; return null; };

W.update = function (dt, t) {
  const L = W.level; if (!L) return;
  L.t += dt;
  for (const z of L.zones) {
    if (Math.abs(z.pow - z.target) > 0.002) {
      z.pow = U.damp(z.pow, z.target, 2.2, dt);
      const fl = z.pow < 0.9 && z.target > 0 ? (Math.random() < 0.15 ? 0.3 : 1) : 1;     // a little flicker as the lamps catch
      for (const o of z.mats) o.m.emissiveIntensity = U.lerp(o.min, o.max, z.pow * fl);
      for (const l of z.lights) l.intensity = z.lightMax * z.pow * fl;
    }
  }
  for (const g of L.gates) {
    // a gate the camera is close to, or looking through, thins out so it never blocks the view
    let target = g.on ? 0.85 : 0;
    if (g.on && G.camera) { const gz = g.mesh.position.z, cz = G.camera.position.z, hz = G.active ? G.active.pos.z : cz; target *= U.clamp((Math.abs(cz - gz) - 1) / 5, 0.06, 1); if ((cz - gz) * (hz - gz) < 0) target = Math.min(target, 0.1); } g.mat.opacity = U.damp(g.mat.opacity, target, 6, dt); g.mat.opacity = Math.min(g.mat.opacity, Math.max(target, g.mat.opacity - dt * 4));
    g.tex.offset.x += dt * 0.12; if (!g.on && g.mat.opacity < 0.02) g.mesh.visible = false;
  }
  for (const n of L.nodes) { n.cool = Math.max(0, n.cool - dt); n.hot = Math.max(0, n.hot - dt * 1.5); n.mat.emissiveIntensity = n.cool > 0 ? 0.05 + n.hot * 6 : 0.9 + Math.sin(t * 4 + n.pos.x) * 0.35 + n.hot * 6; }
  for (const p of L.puddles) { if (p.hot > 0) { p.hot = Math.max(0, p.hot - dt * 2); p.mat.emissiveIntensity = p.hot * 1.6; } }
  if (L.exitMarker.visible) { L.exitRings[0].rotation.z += dt * 0.8; L.exitRings[1].rotation.z -= dt * 1.1; const s = 1 + Math.sin(t * 3) * 0.05; L.exitMarker.scale.set(s, 1, s); }
  if (L.rain) L.rain.update(dt);
  if (L.coil) { for (let i = 0; i < L.coil.rings.length; i++) L.coil.rings[i].rotation.z += dt * (i % 2 ? 0.4 : -0.3); L.coil.beamM.opacity = (L.coilOff ? 0 : 0.38 + Math.sin(t * 7) * 0.08); }
  // sheet lightning
  if (L.stormy) {
    L.stormT -= dt;
    if (L.stormT <= 0) { L.stormT = U.rand(6, 15); L.storm = 1; if (G.state === 'play') G.audio.sfx('thunder', 0.25); }
  }
  if (L.storm > 0) { L.storm = Math.max(0, L.storm - dt * 2.4); const f = L.storm * L.storm * (Math.random() < 0.3 ? 0.4 : 1); L.skyMat.uniforms.flash.value = f; L.sun.intensity = L.sunBase + f * 5; } else { L.sun.intensity = L.sunBase; }
  for (const u of L.updaters) u(dt, t);
  // the shadow camera follows the action
  const f = G.focus;
  if (f) { L.sun.target.position.set(f.x, 0, f.z); L.sun.position.set(f.x + L.sunDir.x, L.sunDir.y, f.z + L.sunDir.z); }
};
W.tex = tex;
})();
