/* models.js — every character is built here from simple shapes and animated by posing joints. No model files. */
(function () {
'use strict';
const G = window.G, U = G.U, C = G.CFG.col;
const M = G.models = {};

function mat(color, o) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.82, metalness: 0 }, o || {})); }
function grp(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); if (parent) parent.add(g); return g; }
function mesh(geo, material, parent, x, y, z) { const m = new THREE.Mesh(geo, material); m.position.set(x || 0, y || 0, z || 0); m.castShadow = true; if (parent) parent.add(m); return m; }
function box(w, h, d, material, parent, x, y, z) { return mesh(new THREE.BoxGeometry(w, h, d), material, parent, x, y, z); }
function ball(r, material, parent, x, y, z, sx, sy, sz) { const m = mesh(new THREE.SphereGeometry(r, 14, 10), material, parent, x, y, z); if (sx !== undefined) m.scale.set(sx, sy, sz); return m; }
function cyl(r0, r1, h, material, parent, x, y, z, segs) { return mesh(new THREE.CylinderGeometry(r0, r1, h, segs || 12), material, parent, x, y, z); }
// A limb hanging down from the joint it is parented to.
function limb(parent, len, r0, r1, material, segs) {
  const g = new THREE.CylinderGeometry(r0, r1, len, segs || 10, 1); g.translate(0, -len / 2, 0);
  const m = new THREE.Mesh(g, material); m.castShadow = true; parent.add(m);
  const j = new THREE.Mesh(new THREE.SphereGeometry(r0 * 1.03, segs || 10, 8), material); j.castShadow = true; parent.add(j);
  return m;
}
function lathe(parent, pts, zScale, material) {
  const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), 18);
  const m = new THREE.Mesh(g, material); m.scale.z = zScale; m.castShadow = true; parent.add(m); return m;
}
M.mat = mat; M.grp = grp; M.mesh = mesh; M.box = box; M.ball = ball; M.cyl = cyl;

/* ---- draw-call diet ----
   Everything here is built from dozens of little primitives, and every one of them costs a draw call (two, with shadows).
   bake() folds the meshes that never move relative to their parent into one mesh per material. Joints, groups and
   anything the game holds a reference to (found by walking `refs`) are left alone, as is any mesh flagged userData.keep. */
const _bv = new THREE.Vector3(), _bn = new THREE.Matrix3();
M.collectRefs = function (obj) {
  const out = new Set(), seen = new Set();
  (function walk(o, depth) {
    if (!o || typeof o !== 'object' || depth > 5 || seen.has(o)) return; seen.add(o);
    if (o.isObject3D || o.isMaterial) { out.add(o); return; }
    if (o.isBufferGeometry || o.isTexture || o.isColor || o.isVector3 || o.isVector2 || o.isMatrix4 || o.isEuler || ArrayBuffer.isView(o)) return;
    for (const v of (Array.isArray(o) ? o : Object.values(o))) walk(v, depth + 1);
  })(obj, 0);
  return out;
};
function mergeGeos(list) {
  let nv = 0, ni = 0;
  for (const it of list) { const g = it.c.geometry, n = g.attributes.position.count; nv += n; ni += g.index ? g.index.count : n; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let vo = 0, io = 0;
  for (const it of list) {
    const c = it.c, g = c.geometry, P = g.attributes.position, Nm = g.attributes.normal, T = g.attributes.uv, n = P.count, mx = it.m;
    _bn.getNormalMatrix(mx);
    for (let i = 0; i < n; i++) {
      _bv.fromBufferAttribute(P, i).applyMatrix4(mx); pos[(vo + i) * 3] = _bv.x; pos[(vo + i) * 3 + 1] = _bv.y; pos[(vo + i) * 3 + 2] = _bv.z;
      _bv.fromBufferAttribute(Nm, i).applyMatrix3(_bn).normalize(); nor[(vo + i) * 3] = _bv.x; nor[(vo + i) * 3 + 1] = _bv.y; nor[(vo + i) * 3 + 2] = _bv.z;
      uv[(vo + i) * 2] = T.getX(i); uv[(vo + i) * 2 + 1] = T.getY(i);
    }
    const flip = mx.determinant() < 0, I = g.index, cnt = I ? I.count : n;   // a mirrored part must keep facing outward
    for (let i = 0; i < cnt; i += 3) {
      const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, d = I ? I.getX(i + 2) : i + 2;
      idx[io++] = vo + a; idx[io++] = vo + (flip ? d : b); idx[io++] = vo + (flip ? b : d);
    }
    vo += n;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeBoundingSphere(); geo.computeBoundingBox();
  return geo;
}
// opts.chunk: also split by a world-space grid, so a long level still frustum-culls in pieces.
// A group flagged userData.static (never moved after it's built) is folded through, into its parent.
M.bake = function (root, refs, opts) {
  opts = opts || {}; refs = refs || new Set();
  root.updateMatrixWorld(true);
  const isStatic = o => o.isGroup && o.userData.static && o.visible && !refs.has(o) && !o.userData.keep;
  const parents = []; root.traverse(o => { if (o.children.length && !(isStatic(o) && o.parent && o !== root)) parents.push(o); });
  let folded = 0;
  for (const P of parents) {
    const groups = new Map();
    (function collect(node, mx) {
      for (const c of node.children) {
        const m = mx ? new THREE.Matrix4().multiplyMatrices(mx, c.matrix) : c.matrix;
        if (isStatic(c)) { collect(c, m); continue; }
        if (!c.isMesh || c.isInstancedMesh || c.isSkinnedMesh || c.children.length || !c.visible || refs.has(c) || c.userData.keep) continue;
        const mt = c.material, g = c.geometry, a = g.attributes;
        if (Array.isArray(mt) || mt.isShaderMaterial || !a.position || !a.normal || !a.uv || Object.keys(a).length !== 3 || Object.keys(g.morphAttributes).length) continue;
        let key = mt.uuid + '|' + c.castShadow + '|' + c.receiveShadow + '|' + c.renderOrder + '|' + c.frustumCulled;
        if (opts.chunk) { _bv.setFromMatrixPosition(c.matrixWorld); key += '|' + Math.floor(_bv.x / opts.chunk) + ',' + Math.floor(_bv.z / opts.chunk); }
        let arr = groups.get(key); if (!arr) groups.set(key, arr = []); arr.push({ c, m });
      }
    })(P, null);
    for (const arr of groups.values()) {
      if (arr.length < 2) continue;
      const f = arr[0].c, m = new THREE.Mesh(mergeGeos(arr), f.material);
      m.castShadow = f.castShadow; m.receiveShadow = f.receiveShadow; m.renderOrder = f.renderOrder; m.frustumCulled = f.frustumCulled; m.name = 'baked';
      P.add(m);
      for (const it of arr) { it.c.parent.remove(it.c); it.c.geometry.dispose(); }
      folded += arr.length - 1;
    }
  }
  return folded;
};
/* Identical-looking materials (two doors, eight barrels...) become one, so their meshes can be folded together.
   Only materials nobody holds on to: a lamp the game dims keeps its own. */
M.dedupeMaterials = function (root, refs) {
  const keep = new Set(), canon = new Map();
  for (const r of refs) if (r.isMaterial) keep.add(r);
  root.traverse(o => { if (o.isMesh && (refs.has(o) || o.userData.keep)) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => keep.add(m)); });
  const texKey = t => t ? t.source.uuid + ':' + t.repeat.x.toFixed(3) + ',' + t.repeat.y.toFixed(3) + ':' + t.offset.x.toFixed(3) + ',' + t.offset.y.toFixed(3) : '-';
  let n = 0;
  root.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    const m = o.material; if (keep.has(m) || !m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) return;
    const k = [m.color.getHex(), m.emissive.getHex(), m.emissiveIntensity, m.roughness, m.metalness, m.opacity, m.transparent, m.side, m.flatShading, m.alphaTest, m.depthWrite, m.blending, m.fog, m.vertexColors, texKey(m.map), texKey(m.emissiveMap)].join('|');
    const c = canon.get(k);
    if (!c) canon.set(k, m); else if (c !== m) { o.material = c; n++; }
  });
  return n;
};

const JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'elL', 'shR', 'elR', 'hipL', 'knL', 'hipR', 'knR', 'footL', 'footR'];
const EXPR = {
  //            brow tilt, brow raise (L,R), mouth curve, mouth open, mouth skew
  neutral:    { tilt: 0,     up: [0, 0],       curve: 0.15,  open: 0,    skew: 0 },
  smile:      { tilt: -0.08, up: [0.3, 0.3],   curve: 1.0,   open: 0.15, skew: 0 },
  grin:       { tilt: -0.1,  up: [0.5, 0.5],   curve: 1.2,   open: 0.5,  skew: 0 },
  smirk:      { tilt: 0,     up: [0.9, -0.1],  curve: 0.7,   open: 0,    skew: 0.22 },
  grumpy:     { tilt: 0.42,  up: [-0.5, -0.5], curve: -0.8,  open: 0,    skew: 0 },
  surprised:  { tilt: -0.12, up: [1.1, 1.1],   curve: 0.1,   open: 1.0,  skew: 0 },
  sad:        { tilt: -0.34, up: [0.2, 0.2],   curve: -0.55, open: 0,    skew: 0 },
  determined: { tilt: 0.26,  up: [-0.3, -0.3], curve: -0.1,  open: 0,    skew: 0 },
  soft:       { tilt: -0.12, up: [0.2, 0.2],   curve: 0.6,   open: 0,    skew: 0 },
  hurt:       { tilt: 0.3,   up: [-0.2, 0.4],  curve: -0.9,  open: 0.6,  skew: 0.1 }
};

/* ------------------------------------------------------------- humanoid */
function buildHumanoid(o) {
  const H = o.H, f = !!o.female;
  const skinM = mat(o.skin, { roughness: 0.6 });
  const topM = o.topM || mat(o.top, { roughness: 0.92 }), legM = mat(o.legs, { roughness: 0.88 }), bootM = mat(o.boots, { roughness: 0.6 });
  const sleeveM = o.sleeves === 'skin' ? skinM : (o.sleeveM || topM), foreM = o.fore === 'skin' ? skinM : (o.foreM || sleeveM), handM = o.handM || skinM;
  const root = new THREE.Group(), J = {};
  const shW = H * (f ? 0.096 : 0.118), hipW = H * (f ? 0.05 : 0.049);
  const armR = H * (f ? 0.0205 : 0.027), legR = H * (f ? 0.044 : 0.047);
  const hipY = H * 0.52;
  J.hips = grp(root, 0, hipY, 0);
  ball(1, legM, J.hips, 0, -H * 0.008, 0, H * (f ? 0.1 : 0.092), H * 0.062, H * 0.066);
  J.spine = grp(J.hips, 0, H * 0.04, 0);
  const wR = H * (f ? 0.066 : 0.083), cR = H * (f ? 0.088 : 0.11);
  lathe(J.spine, [[H * (f ? 0.096 : 0.088), -H * 0.05], [wR * 1.06, -H * 0.005], [wR, H * 0.05], [wR * 1.07, H * 0.125]], 0.68, topM);
  J.chest = grp(J.spine, 0, H * 0.11, 0);
  lathe(J.chest, [[wR * 1.06, -H * 0.02], [cR * 0.97, H * 0.04], [cR, H * 0.095], [cR * 0.9, H * 0.135], [H * 0.046, H * 0.16], [H * 0.03, H * 0.176]], f ? 0.66 : 0.63, topM);
  J.neck = grp(J.chest, 0, H * 0.165, 0);
  cyl(H * 0.026, H * 0.031, H * 0.055, skinM, J.neck, 0, H * 0.016, 0);
  J.head = grp(J.neck, 0, H * 0.04, 0);

  /* head and face */
  const R = H * 0.0625, face = {};
  ball(R, skinM, J.head, 0, H * 0.062, 0, 0.93, 1.1, 1.0);
  ball(R * 0.8, skinM, J.head, 0, H * 0.028, R * 0.16, 0.9, 0.82, 0.92);                       // jaw
  ball(R * 0.13, skinM, J.head, 0, H * 0.05, R * 0.97, 0.8, 1.45, 0.9);                          // nose bridge
  ball(R * 0.12, skinM, J.head, 0, H * 0.043, R * 1.02, 1.05, 0.8, 0.9);                         // nose tip
  for (const s of [1, -1]) ball(R * 0.2, skinM, J.head, s * R * 0.93, H * 0.057, -R * 0.05, 0.4, 1, 0.7);     // ears
  const whiteM = mat(0xf2efe8, { roughness: 0.3 }), irisM = mat(o.eyes || 0x3a2a1c, { roughness: 0.2 });
  const browM = mat(o.hair, { roughness: 0.9 }), lipM = mat(o.lips || 0x7a3f3a, { roughness: 0.5 });
  face.eyes = [];
  for (const s of [1, -1]) {
    const e = grp(J.head, s * R * 0.36, H * 0.067, R * 0.84);
    ball(R * 0.135, whiteM, e, 0, 0, 0, 1.25, 0.8, 0.5);
    ball(R * 0.085, irisM, e, 0, 0, R * 0.05, 1, 1, 0.5);
    face.eyes.push(e);
    const b = grp(J.head, s * R * 0.37, H * 0.067 + R * 0.26, R * 0.9);
    box(R * 0.42, R * (f ? 0.05 : 0.075), R * 0.09, browM, b, 0, 0, 0);
    b.userData.y0 = b.position.y;
    face[s === 1 ? 'browL' : 'browR'] = b;
  }
  const mg = grp(J.head, 0, H * 0.029, R * 0.86);
  const mr = R * 0.36, mGeo = new THREE.TorusGeometry(mr, R * 0.045, 6, 12, Math.PI * 0.62);
  mGeo.rotateZ(-Math.PI / 2 - Math.PI * 0.31); mGeo.translate(0, mr * 0.8, 0);
  const mouth = mesh(mGeo, lipM, mg, 0, 0, 0); mouth.castShadow = false;
  const mOpen = ball(R * 0.14, mat(0x1c0f0f, { roughness: 0.9 }), mg, 0, -R * 0.07, -R * 0.03, 1.3, 1, 0.4); mOpen.castShadow = false;
  face.mouthG = mg; face.mouth = mouth; face.mouthOpen = mOpen;

  /* limbs */
  for (const s of [1, -1]) {
    const n = s === 1 ? 'L' : 'R';
    const sh = J['sh' + n] = grp(J.chest, s * shW, H * 0.143, 0);
    limb(sh, H * 0.165, armR * 1.17, armR * 0.96, sleeveM);
    const el = J['el' + n] = grp(sh, 0, -H * 0.165, 0);
    limb(el, H * 0.14, armR * 0.96, armR * 0.72, foreM);
    const hand = J['hand' + n] = grp(el, 0, -H * 0.14, 0);
    ball(1, handM, hand, 0, -H * 0.026, 0, armR * 0.82, H * 0.032, armR * 0.62);
    const hip = J['hip' + n] = grp(J.hips, s * hipW, -H * 0.02, 0);
    limb(hip, H * 0.24, legR, legR * 0.74, legM);
    const kn = J['kn' + n] = grp(hip, 0, -H * 0.24, 0);
    limb(kn, H * 0.225, legR * 0.74, legR * 0.54, legM);
    const ft = J['foot' + n] = grp(kn, 0, -H * 0.225, 0);
    box(H * 0.05, H * 0.036, H * 0.13, bootM, ft, 0, -H * 0.016, H * 0.028);
    cyl(legR * 0.6, legR * 0.62, H * 0.085, bootM, ft, 0, H * 0.03, 0, 10);      // boot shaft
  }

  const model = {
    root, J, H, R, hipY, face, mats: { skin: skinM, top: topM, legs: legM, boots: bootM }, parts: {},
    expr: 'neutral', _f: { tilt: 0, upL: 0, upR: 0, curve: 0.15, open: 0, skew: 0 }, blinkT: U.rand(1, 4), talk: 0, _talkT: 0,
    setExpression(n) { this.expr = EXPR[n] ? n : 'neutral'; },
    // p: { jointName: [x,y,z], y: hip height offset }. Joints ease toward the pose at `rate`.
    applyPose(p, rate, dt) {
      const k = 1 - Math.exp(-rate * dt);
      for (let i = 0; i < JOINTS.length; i++) {
        const j = J[JOINTS[i]], t = p[JOINTS[i]], r = j.rotation;
        r.x += ((t ? t[0] : 0) - r.x) * k; r.y += ((t ? (t[1] || 0) : 0) - r.y) * k; r.z += ((t ? (t[2] || 0) : 0) - r.z) * k;
      }
      J.hips.position.y += (hipY + (p.y || 0) - J.hips.position.y) * k;
    },
    update(dt) {
      const e = EXPR[this.expr], fc = this._f, k = 1 - Math.exp(-10 * dt);
      fc.tilt += (e.tilt - fc.tilt) * k; fc.upL += (e.up[0] - fc.upL) * k; fc.upR += (e.up[1] - fc.upR) * k;
      fc.curve += (e.curve - fc.curve) * k; fc.skew += (e.skew - fc.skew) * k;
      let open = e.open;
      if (this.talk > 0) { this._talkT += dt * 15; open = Math.max(open, 0.25 + 0.5 * Math.abs(Math.sin(this._talkT) * Math.sin(this._talkT * 0.37 + 1))); }
      fc.open += (open - fc.open) * (1 - Math.exp(-22 * dt));
      face.browL.rotation.z = fc.tilt; face.browR.rotation.z = -fc.tilt;
      face.browL.position.y = face.browL.userData.y0 + fc.upL * R * 0.13; face.browR.position.y = face.browR.userData.y0 + fc.upR * R * 0.13;
      const cv = Math.abs(fc.curve) < 0.12 ? 0.12 * (fc.curve < 0 ? -1 : 1) : fc.curve;
      face.mouth.scale.y = cv; face.mouthG.rotation.z = fc.skew;
      face.mouthOpen.scale.set(1.3 * (0.6 + fc.open * 0.5), Math.max(0.01, fc.open), 0.4); face.mouthOpen.visible = fc.open > 0.06;
      this.blinkT -= dt;
      const bl = this.blinkT < 0.1 ? 0.12 : 1; if (this.blinkT < 0) this.blinkT = U.rand(2, 5.5);
      const wide = this.expr === 'surprised' ? 1.25 : (this.expr === 'grumpy' || this.expr === 'determined' ? 0.8 : 1);
      face.eyes[0].scale.y = face.eyes[1].scale.y = bl * wide;
    }
  };
  return model;
}

/* crystal helpers for the quartz rig */
function prism(parent, r, len, material, x, y, z, rx, rz) {
  const g = grp(parent, x, y, z); g.rotation.set(rx || 0, 0, rz || 0); g.userData.static = true;
  const a = mesh(new THREE.CylinderGeometry(r * 0.72, r, len, 6, 1), material, g, 0, len / 2, 0);
  const b = mesh(new THREE.ConeGeometry(r * 0.72, len * 0.4, 6, 1), material, g, 0, len * 1.2, 0);
  a.castShadow = b.castShadow = false;
  return g;
}
function shard(parent, sx, sy, sz, material, x, y, z, ry) {
  const m = mesh(new THREE.OctahedronGeometry(1, 0), material, parent, x, y, z); m.scale.set(sx, sy, sz); m.rotation.y = ry || 0; m.castShadow = false; return m;
}

/* ------------------------------------------------------------------ Kade */
M.buildKade = function () {
  const L = G.CFG.look.kade, H = L.height;
  const gloveM = mat(0x17191c, { roughness: 0.55 });
  const m = buildHumanoid({ H, skin: L.skin, hair: L.hair, eyes: L.eyes, top: 0x55584c, legs: 0x2a2e33, boots: 0x2b2019, fore: 'skin', handM: gloveM, lips: 0x8a5a4e });
  const J = m.J, R = m.R;
  const hairM = mat(L.hair, { roughness: 0.95 });
  // short hair: a cap over the top and back of the skull
  const cap = mesh(new THREE.SphereGeometry(R * 1.04, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), hairM, J.head, 0, H * 0.066, -R * 0.04); cap.scale.set(0.97, 1.1, 1.04); cap.rotation.x = -0.36;
  M.ball(R * 0.9, hairM, J.head, 0, H * 0.057, -R * 0.27, 0.97, 1.0, 0.9);   // back of the head
  M.ball(R * 0.5, hairM, J.head, 0, H * 0.114, R * 0.36, 1.5, 0.5, 0.9);   // a bit of fringe pushed up
  if (L.stubble) {
    const sc = new THREE.Color(L.skin).lerp(new THREE.Color(L.hair), 0.34);
    const st = mesh(new THREE.SphereGeometry(R * 0.815, 16, 8, 0, Math.PI * 2, Math.PI * 0.53, Math.PI * 0.47), mat(sc.getHex(), { roughness: 1 }), J.head, 0, H * 0.028, R * 0.16);
    st.scale.set(0.9, 0.82, 0.92); st.castShadow = false;
  }
  // rolled sleeves, rubber cuffs in his blue
  const cuffM = mat(C.blue, { roughness: 0.5, emissive: C.blue, emissiveIntensity: 0.25 });
  for (const n of ['L', 'R']) {
    M.cyl(H * 0.03, H * 0.03, H * 0.03, m.mats.top, J['el' + n], 0, H * 0.01, 0, 10);
    M.cyl(H * 0.023, H * 0.022, H * 0.018, cuffM, J['el' + n], 0, -H * 0.118, 0, 10);
  }
  // tool belt
  const leather = mat(0x5a3a22, { roughness: 0.7 }), steel = mat(0x8a8f94, { roughness: 0.35, metalness: 0.9 });
  const belt = mesh(new THREE.TorusGeometry(H * 0.09, H * 0.014, 6, 20), leather, J.hips, 0, H * 0.032, 0); belt.rotation.x = Math.PI / 2; belt.scale.set(1, 0.72, 1.8);
  M.box(H * 0.05, H * 0.07, H * 0.03, leather, J.hips, -H * 0.092, -H * 0.012, H * 0.01);
  M.box(H * 0.04, H * 0.055, H * 0.028, leather, J.hips, H * 0.094, -H * 0.006, -H * 0.01);
  M.box(H * 0.035, H * 0.025, H * 0.012, steel, J.hips, 0, H * 0.032, H * 0.064);
  for (let i = 0; i < 3; i++) { M.cyl(H * 0.007, H * 0.007, H * 0.05, i === 1 ? cuffM : mat(0xb8862a, { roughness: 0.5 }), J.hips, -H * 0.1 + i * H * 0.012, H * 0.04, H * 0.012, 6); }
  // tool bag on his back hip — Fuse rides in it
  m.parts.bag = M.box(H * 0.1, H * 0.085, H * 0.06, mat(0x6b5a3c, { roughness: 0.95 }), J.hips, H * 0.03, -H * 0.005, -H * 0.085);
  // the red yarn she tied round his wrist
  const yarn = mesh(new THREE.TorusGeometry(H * 0.021, H * 0.0045, 6, 14), mat(C.red, { roughness: 0.9, emissive: C.red, emissiveIntensity: 0.5 }), J.elL, 0, -H * 0.125, 0); yarn.rotation.x = Math.PI / 2;
  m.parts.yarn = yarn;
  /* quartz rig: piezoelectric plates that glow as they charge */
  const qM = m.mats.quartz = new THREE.MeshStandardMaterial({ color: 0xd3eaff, roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.72, emissive: C.blue, emissiveIntensity: 0.3, flatShading: true });
  const strap = mat(0x22252a, { roughness: 0.6 });
  // harness
  for (const s of [1, -1]) { const st = M.box(H * 0.022, H * 0.19, H * 0.008, strap, J.chest, s * H * 0.05, H * 0.07, H * 0.062); st.rotation.z = s * 0.16; st.rotation.x = 0.1; const sb = M.box(H * 0.022, H * 0.19, H * 0.008, strap, J.chest, s * H * 0.05, H * 0.07, -H * 0.066); sb.rotation.z = s * 0.16; }
  // chest plates and core
  shard(J.chest, H * 0.052, H * 0.062, H * 0.016, qM, H * 0.05, H * 0.09, H * 0.066, -0.3);
  shard(J.chest, H * 0.052, H * 0.062, H * 0.016, qM, -H * 0.05, H * 0.09, H * 0.066, 0.3);
  m.parts.core = shard(J.chest, H * 0.026, H * 0.04, H * 0.02, qM, 0, H * 0.066, H * 0.074, 0);
  shard(J.chest, H * 0.04, H * 0.045, H * 0.012, qM, H * 0.04, H * 0.02, H * 0.066, -0.2);
  shard(J.chest, H * 0.04, H * 0.045, H * 0.012, qM, -H * 0.04, H * 0.02, H * 0.066, 0.2);
  shard(J.chest, H * 0.07, H * 0.085, H * 0.014, qM, 0, H * 0.075, -H * 0.072, 0);
  // pauldrons: clusters of prisms
  for (const s of [1, -1]) {
    const sh = J[s === 1 ? 'shL' : 'shR'];
    prism(sh, H * 0.017, H * 0.05, qM, s * H * 0.012, H * 0.012, 0, 0, -s * 0.75);
    prism(sh, H * 0.013, H * 0.04, qM, s * H * 0.006, H * 0.016, H * 0.02, 0.5, -s * 0.5);
    prism(sh, H * 0.013, H * 0.036, qM, s * H * 0.006, H * 0.016, -H * 0.02, -0.5, -s * 0.5);
    shard(sh, H * 0.026, H * 0.036, H * 0.012, qM, s * H * 0.022, -H * 0.05, 0, Math.PI / 2);
    // bracers
    const el = J[s === 1 ? 'elL' : 'elR'];
    for (let i = 0; i < 3; i++) { const p = prism(el, H * 0.009, H * 0.048, qM, s * H * 0.02, -H * 0.1 + i * 0.004, (i - 1) * H * 0.014, 0, s * 0.12); p.scale.y = 1 - i * 0.08; }
    const kn = J[s === 1 ? 'knL' : 'knR'];
    shard(kn, H * 0.024, H * 0.07, H * 0.012, qM, 0, -H * 0.1, H * 0.034, 0);
  }
  m.charge = 0;
  // 0..1 — how bright the rig burns
  m.setCharge = function (c, pulse) { this.charge = c; qM.emissiveIntensity = 0.05 + c * 0.8 + (pulse || 0) * 0.5; cuffM.emissiveIntensity = 0.12 + c * 0.5; qM.opacity = 0.7 + c * 0.2; };
  m.setDark = function (d) { qM.emissiveIntensity = d ? 0.0 : 0.2; cuffM.emissiveIntensity = d ? 0 : 0.15; };
  m.root.traverse(o => { if (o.isMesh) o.receiveShadow = false; });
  return m;
};

/* ------------------------------------------------------------------ Wren */
M.buildWren = function () {
  const L = G.CFG.look.wren, H = L.height;
  const wrapM = mat(C.red, { roughness: 0.75, emissive: C.red, emissiveIntensity: 0.1 });
  const m = buildHumanoid({ H, female: true, skin: L.skin, hair: L.hair, eyes: L.eyes, top: 0x5c6650, legs: 0x2f2a27, boots: 0x3a2a1e, fore: 'skin', lips: 0x9a4a4a });
  const J = m.J, R = m.R;
  const hairM = mat(L.hair, { roughness: 0.9 });
  // hair: cap, side locks, and a bun pinned with two knitting needles
  const cap = mesh(new THREE.SphereGeometry(R * 1.06, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.46), hairM, J.head, 0, H * 0.066, -R * 0.06); cap.scale.set(0.98, 1.1, 1.06); cap.rotation.x = -0.42;
  M.ball(R * 0.92, hairM, J.head, 0, H * 0.056, -R * 0.26, 0.98, 1.02, 0.92);   // back of the head
  for (const s of [1, -1]) M.ball(R * 0.34, hairM, J.head, s * R * 0.8, H * 0.04, R * 0.2, 0.5, 1.7, 0.8);
  M.ball(R * 0.48, hairM, J.head, 0, H * 0.066 + R * 0.86, -R * 0.62, 1, 0.95, 1);
  const needleM = mat(0xb9bec4, { roughness: 0.25, metalness: 0.9 });
  for (const s of [1, -1]) {
    const nd = M.cyl(R * 0.03, R * 0.03, R * 2.1, needleM, J.head, 0, H * 0.066 + R * 0.86, -R * 0.62, 6); nd.rotation.z = s * 0.9; nd.rotation.x = 0.25;
    const tip = M.ball(R * 0.07, wrapM, nd, 0, R * 1.05, 0);
  }
  // red neckerchief
  const scarf = mesh(new THREE.TorusGeometry(H * 0.036, H * 0.013, 6, 14), wrapM, J.neck, 0, H * 0.004, H * 0.004); scarf.rotation.x = Math.PI / 2 - 0.25;
  const tail = M.box(H * 0.035, H * 0.07, H * 0.008, wrapM, J.chest, H * 0.02, H * 0.12, H * 0.062); tail.rotation.z = -0.25;
  m.parts.scarfTail = tail;
  // rolled sleeves, red silk wraps on both forearms
  for (const n of ['L', 'R']) {
    M.cyl(H * 0.025, H * 0.025, H * 0.028, m.mats.top, J['el' + n], 0, H * 0.012, 0, 10);
    for (let i = 0; i < 4; i++) { const w = mesh(new THREE.TorusGeometry(H * 0.0175 - i * 0.0006, H * 0.005, 5, 12), wrapM, J['el' + n], 0, -H * 0.085 - i * H * 0.012, 0); w.rotation.x = Math.PI / 2 + (i % 2 ? 0.2 : -0.2); }
  }
  // leather half-apron with pockets, and the tool pouch on her hip
  const leather = mat(0x6a4526, { roughness: 0.72 }), canvas = mat(0x8a7a5c, { roughness: 0.95 });
  const belt = mesh(new THREE.TorusGeometry(H * 0.086, H * 0.012, 6, 20), leather, J.hips, 0, H * 0.04, 0); belt.rotation.x = Math.PI / 2; belt.scale.set(1, 0.74, 1.6);
  const apron = M.box(H * 0.15, H * 0.16, H * 0.008, leather, J.hips, 0, -H * 0.045, H * 0.066); apron.rotation.x = -0.1;
  M.box(H * 0.05, H * 0.05, H * 0.012, mat(0x573820, { roughness: 0.7 }), J.hips, -H * 0.04, -H * 0.03, H * 0.074);
  M.box(H * 0.05, H * 0.05, H * 0.012, mat(0x573820, { roughness: 0.7 }), J.hips, H * 0.04, -H * 0.03, H * 0.074);
  const pouch = grp(J.hips, -H * 0.105, -H * 0.01, 0.0); pouch.userData.static = true;
  M.cyl(H * 0.036, H * 0.03, H * 0.085, canvas, pouch, 0, 0, 0, 10);
  M.ball(H * 0.024, mat(C.red, { roughness: 1 }), pouch, 0.004, H * 0.045, 0.004);                 // ball of red yarn
  for (const s of [1, -1]) { const nd = M.cyl(H * 0.003, H * 0.003, H * 0.11, needleM, pouch, s * H * 0.012, H * 0.065, -H * 0.012, 5); nd.rotation.z = s * 0.14; M.ball(H * 0.006, wrapM, nd, 0, H * 0.055, 0); }
  const hk = M.cyl(H * 0.0035, H * 0.0035, H * 0.09, mat(0xc8a24a, { roughness: 0.3, metalness: 0.8 }), pouch, H * 0.02, H * 0.05, H * 0.012, 5); hk.rotation.z = -0.2;   // crochet hook
  const tape = M.cyl(H * 0.016, H * 0.016, H * 0.01, mat(0xd8b23a, { roughness: 0.5 }), pouch, 0, -H * 0.005, H * 0.036, 12); tape.rotation.x = Math.PI / 2;   // tape measure
  const sc = M.box(H * 0.008, H * 0.05, H * 0.004, needleM, pouch, -H * 0.018, H * 0.04, H * 0.02); sc.rotation.z = 0.2;                                    // scissors
  // knee pads
  for (const n of ['L', 'R']) M.ball(H * 0.028, leather, J['kn' + n], 0, -H * 0.005, H * 0.02, 1, 1.2, 0.6);
  // tape-measure blade used for the parry (hidden until she parries)
  const tapeBlade = M.box(H * 0.012, H * 0.5, H * 0.002, mat(0xe6c648, { roughness: 0.35, metalness: 0.4, emissive: 0xe6c648, emissiveIntensity: 0.5 }), J.handL, 0, -H * 0.28, 0);
  tapeBlade.visible = false; m.parts.tape = tapeBlade;
  m.setCharge = function (c) { wrapM.emissiveIntensity = 0.08 + c * 0.35; };
  m.setDark = function (d) { wrapM.emissiveIntensity = d ? 0 : 0.1; };
  m.root.traverse(o => { if (o.isMesh) o.receiveShadow = false; });
  return m;
};

/* Her hook: a steel crochet hook ground to a point, on a line of silk. Lives in the scene, not on her hand. */
M.buildHook = function () {
  const g = new THREE.Group();
  const steel = mat(0xd9dde2, { roughness: 0.18, metalness: 1.0 });
  const shaft = M.cyl(0.014, 0.018, 0.34, steel, g, 0, 0, 0.05, 8); shaft.rotation.x = Math.PI / 2;
  const tip = mesh(new THREE.ConeGeometry(0.02, 0.16, 8), steel, g, 0, 0, 0.3); tip.rotation.x = Math.PI / 2;
  const barb = mesh(new THREE.TorusGeometry(0.035, 0.009, 6, 10, Math.PI * 1.1), steel, g, 0, 0.03, 0.17); barb.rotation.y = Math.PI / 2;
  M.ball(0.022, mat(C.red, { roughness: 0.8, emissive: C.red, emissiveIntensity: 0.6 }), g, 0, 0, -0.13);
  g.traverse(o => { if (o.isMesh) o.castShadow = false; });
  return g;
};

/* ------------------------------------------------------------------ Vale */
M.buildVale = function () {
  const H = 2.08;
  const coatM = mat(0x2a2b2e, { roughness: 0.85 });
  const m = buildHumanoid({ H, skin: 0xb7a595, hair: 0x8a8a88, eyes: 0x555a60, top: 0x2a2b2e, topM: coatM, legs: 0x1c1d20, boots: 0x141415, handM: mat(0x18181a, { roughness: 0.5 }), lips: 0x6a544e });
  const J = m.J, R = m.R;
  const ceramic = m.mats.ceramic = mat(0xe9e4d8, { roughness: 0.28, metalness: 0.05, emissive: 0xffffff, emissiveIntensity: 0 });
  const dark = mat(0x18191b, { roughness: 0.5, metalness: 0.6 });
  const amber = m.mats.amber = mat(0x201408, { emissive: C.amber, emissiveIntensity: 2.2, roughness: 0.4 });
  // close-cropped grey hair and a half-mask with a slit
  const cap = mesh(new THREE.SphereGeometry(R * 1.03, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), mat(0x8c8c8a, { roughness: 0.95 }), J.head, 0, H * 0.066, -R * 0.08); cap.scale.set(0.95, 1.08, 1.02); cap.rotation.x = -0.42;
  const mask = mesh(new THREE.SphereGeometry(R * 1.02, 14, 8, -Math.PI * 0.42 + Math.PI / 2 - Math.PI / 2, Math.PI * 0.84, Math.PI * 0.36, Math.PI * 0.2), ceramic, J.head, 0, H * 0.062, 0.004); mask.scale.set(0.95, 1.1, 1.02); mask.rotation.y = -Math.PI / 2 + Math.PI * 0.08;
  m.parts.mask = mask;
  M.box(R * 1.1, R * 0.07, R * 0.05, amber, J.head, 0, H * 0.068, R * 0.97);
  // long coat skirt
  const skirt = lathe(J.hips, [[H * 0.1, H * 0.03], [H * 0.115, -H * 0.1], [H * 0.14, -H * 0.3], [H * 0.15, -H * 0.36]], 0.8, coatM); skirt.material.side = THREE.DoubleSide;
  // insulator stacks: shoulders, forearms, spine
  const disc = (parent, r, y, x, z) => { const d = M.cyl(r, r * 0.8, r * 0.35, ceramic, parent, x || 0, y, z || 0, 14); return d; };
  m.parts.plates = [];
  for (const s of [1, -1]) {
    const sh = J[s === 1 ? 'shL' : 'shR'], el = J[s === 1 ? 'elL' : 'elR'];
    const pg = grp(sh, s * H * 0.012, H * 0.02, 0); pg.rotation.z = -s * 0.5;
    for (let i = 0; i < 4; i++) disc(pg, H * (0.05 - i * 0.007), i * H * 0.02);
    M.cyl(H * 0.008, H * 0.008, H * 0.09, dark, pg, 0, H * 0.04, 0, 6);
    m.parts.plates.push(pg);
    const fg = grp(el, 0, 0, 0);
    for (let i = 0; i < 4; i++) disc(fg, H * 0.03, -H * 0.03 - i * H * 0.026);
    m.parts.plates.push(fg);
  }
  const cg = grp(J.chest, 0, 0, 0);
  for (let i = 0; i < 3; i++) { const p = M.box(H * 0.15 - i * 0.02, H * 0.035, H * 0.02, ceramic, cg, 0, H * 0.11 - i * H * 0.045, H * 0.07); p.rotation.x = -0.12; }
  m.parts.plates.push(cg);
  const bg = grp(J.chest, 0, 0, 0);
  for (let i = 0; i < 5; i++) disc(bg, H * 0.03, H * 0.12 - i * H * 0.03, 0, -H * 0.075);
  m.parts.plates.push(bg);
  /* the shears — a weaver's fabric shears, scaled up into a weapon */
  const sg = m.parts.shears = grp(J.handR, 0, -H * 0.03, 0); sg.rotation.x = Math.PI / 2;
  const bladeM = m.mats.blade = mat(0xcfd5da, { roughness: 0.16, metalness: 1, emissive: C.amber, emissiveIntensity: 0 });
  m.parts.blades = [];
  for (const s of [1, -1]) {
    const b = grp(sg, 0, 0.25, 0);
    const shp = new THREE.Shape(); shp.moveTo(-0.02, 0); shp.lineTo(0.09, 0.05); shp.lineTo(0.05, 1.0); shp.lineTo(0.0, 1.55); shp.lineTo(-0.02, 1.0); shp.lineTo(-0.02, 0);
    const bm = mesh(new THREE.ExtrudeGeometry(shp, { depth: 0.018, bevelEnabled: false }), bladeM, b, 0, 0, s * 0.012 - 0.009); if (s < 0) bm.scale.x = -1;
    const hd = mesh(new THREE.TorusGeometry(0.075, 0.02, 6, 14), dark, b, s * 0.06, -0.3, 0);
    M.box(0.03, 0.26, 0.022, dark, b, s * 0.02, -0.12, 0);
    m.parts.blades.push(b);
  }
  M.cyl(0.035, 0.035, 0.06, dark, sg, 0, 0.25, 0, 10).rotation.x = Math.PI / 2;
  m.setShears = function (open) { this.parts.blades[0].rotation.z = open; this.parts.blades[1].rotation.z = -open; };
  m.setShears(0.08);
  m.setExpression('determined');
  m.root.traverse(o => { if (o.isMesh) o.receiveShadow = false; });
  return m;
};

/* ------------------------------------------------------------------ pets */
/* Fuse: a ferret. Linemen really do send ferrets down conduit with a pull-string. */
M.buildFuse = function () {
  const root = new THREE.Group(), body = grp(root, 0, 0.13, 0);
  const fur = mat(0xcbb089, { roughness: 1 }), dark = mat(0x3a2c22, { roughness: 1 }), cream = mat(0xe8dcc4, { roughness: 1 });
  const segs = [];
  for (let i = 0; i < 5; i++) { const s = M.ball(0.075 - Math.abs(i - 2) * 0.006, i === 0 ? cream : fur, body, 0, 0, 0.2 - i * 0.095, 1, 0.95, 1.25); s.userData.keep = true; segs.push(s); }
  const head = grp(body, 0, 0.03, 0.27);
  M.ball(0.062, cream, head, 0, 0, 0, 1, 0.9, 1.1);
  const snout = mesh(new THREE.ConeGeometry(0.036, 0.08, 8), cream, head, 0, -0.012, 0.07); snout.rotation.x = Math.PI / 2;
  M.ball(0.012, dark, head, 0, -0.01, 0.108);
  M.ball(0.058, dark, head, 0, 0.012, 0.022, 1.02, 0.42, 0.7);                 // bandit mask
  for (const s of [1, -1]) { M.ball(0.011, mat(0x0a0a0a, { roughness: 0.1 }), head, s * 0.028, 0.014, 0.05); M.ball(0.02, dark, head, s * 0.04, 0.048, -0.01, 1, 1, 0.5); }
  const legs = [];
  for (const z of [0.16, -0.14]) for (const s of [1, -1]) { const l = grp(body, s * 0.05, -0.03, z); M.cyl(0.018, 0.014, 0.1, dark, l, 0, -0.05, 0, 6); legs.push(l); }
  const tail = grp(body, 0, 0.01, -0.22);
  const t1 = M.cyl(0.03, 0.018, 0.26, dark, tail, 0, 0, -0.12, 8); t1.rotation.x = Math.PI / 2;
  // collar with a little glass fuse on it
  const col = mesh(new THREE.TorusGeometry(0.056, 0.01, 6, 12), mat(C.blue, { emissive: C.blue, emissiveIntensity: 1.2 }), body, 0, 0.01, 0.2); col.rotation.x = 0.2;
  const light = new THREE.PointLight(C.blue, 0, 4, 2); light.position.set(0, 0.2, 0); root.add(light);
  root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  let ph = 0;
  return {
    root, body, head, tail, light, name: 'fuse',
    // speed: metres/second along the ground, t: seconds alive
    update(dt, speed, t) {
      ph += dt * (4 + speed * 2.6);
      const run = Math.min(1, speed / 3);
      for (let i = 0; i < segs.length; i++) segs[i].position.y = Math.sin(ph - i * 0.9) * 0.035 * run;
      body.position.y = 0.13 + Math.abs(Math.sin(ph)) * 0.05 * run;
      for (let i = 0; i < 4; i++) legs[i].rotation.x = Math.sin(ph + (i < 2 ? 0 : Math.PI)) * 0.9 * run;
      tail.rotation.y = Math.sin(t * 3 + ph * 0.3) * 0.5; tail.rotation.x = -0.3 + Math.sin(ph) * 0.2 * run;
      head.rotation.y = run < 0.2 ? Math.sin(t * 1.3) * 0.7 : 0; head.rotation.x = run < 0.2 ? Math.sin(t * 2.1) * 0.2 - 0.2 : -0.1;
    }
  };
};

/* Bobbin: a silk moth the size of a cat. Fluffy, dignified, cannot resist a light. */
M.buildBobbin = function () {
  const root = new THREE.Group(), body = grp(root, 0, 0, 0);
  const fluff = mat(0xefe7d6, { roughness: 1 }), wingM = mat(0xe9dfc8, { roughness: 0.9, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
  const spot = mat(C.red, { roughness: 0.8, emissive: C.red, emissiveIntensity: 0.5, side: THREE.DoubleSide });
  M.ball(0.085, fluff, body, 0, 0, 0.05, 1, 1, 1.1);
  M.ball(0.075, fluff, body, 0, -0.01, -0.07, 0.95, 0.95, 1.3);
  M.ball(0.055, fluff, body, 0, -0.02, -0.18, 0.9, 0.9, 1.3);
  const head = M.ball(0.05, mat(0xd8cdb6, { roughness: 1 }), body, 0, 0.01, 0.15);
  for (const s of [1, -1]) {
    M.ball(0.02, mat(0x0c0c0c, { roughness: 0.1 }), body, s * 0.032, 0.022, 0.18);
    // feathery antennae
    const an = grp(body, s * 0.02, 0.05, 0.17); an.rotation.set(-0.5, 0, -s * 0.5);
    const a = mesh(new THREE.ConeGeometry(0.03, 0.16, 4), mat(0xc9b78f, { roughness: 1 }), an, 0, 0.08, 0); a.scale.z = 0.25;
  }
  const wings = [];
  for (const s of [1, -1]) {
    const w = grp(body, s * 0.04, 0.03, 0.02);
    const shp = new THREE.Shape(); shp.moveTo(0, 0); shp.bezierCurveTo(0.12, 0.2, 0.36, 0.24, 0.4, 0.1); shp.bezierCurveTo(0.42, -0.02, 0.3, -0.08, 0.2, -0.08); shp.bezierCurveTo(0.26, -0.2, 0.16, -0.3, 0.06, -0.24); shp.lineTo(0, 0);
    const wm = mesh(new THREE.ShapeGeometry(shp, 8), wingM, w, 0, 0, 0); wm.rotation.x = -Math.PI / 2; wm.scale.x = s;
    const sp = mesh(new THREE.CircleGeometry(0.035, 12), spot, w, s * 0.26, 0.002, -0.1); sp.rotation.x = -Math.PI / 2;
    const sp2 = mesh(new THREE.CircleGeometry(0.022, 12), spot, w, s * 0.13, 0.002, 0.17); sp2.rotation.x = -Math.PI / 2;
    wings.push(w);
  }
  const light = new THREE.PointLight(0xffe8d0, 0.6, 3, 2); root.add(light);
  root.traverse(o => { if (o.isMesh) o.castShadow = false; });
  return {
    root, body, wings, light, name: 'bobbin',
    update(dt, speed, t) {
      const flap = Math.sin(t * (22 + speed * 3)) * 0.75 + 0.25;
      wings[0].rotation.z = flap; wings[1].rotation.z = -flap;
      body.position.y = Math.sin(t * 2.4) * 0.07; body.rotation.x = -0.25 - Math.min(0.4, speed * 0.05);
      body.rotation.z = Math.sin(t * 1.7) * 0.1;
    }
  };
};

/* --------------------------------------------------------------- enemies */
function enemyMats() {
  return {
    ceramic: mat(0xddd7c9, { roughness: 0.32, metalness: 0.05, emissive: 0xffffff, emissiveIntensity: 0 }),
    steel: mat(0x33383d, { roughness: 0.42, metalness: 0.85, emissive: 0xffffff, emissiveIntensity: 0 }),
    blade: mat(0xc6ccd2, { roughness: 0.18, metalness: 1, emissive: 0xffffff, emissiveIntensity: 0 }),
    eye: mat(0x1a1006, { emissive: C.amber, emissiveIntensity: 2.0, roughness: 0.4 })
  };
}
function finishEnemy(o) {
  o.flashMats = [o.mats.ceramic, o.mats.steel, o.mats.blade];
  o.root.traverse(m => { if (m.isMesh) { m.castShadow = true; } });
  return o;
}

/* Snip: a maintenance drone with shears for arms. The rank and file. */
M.buildSnip = function () {
  const mats = enemyMats(), root = new THREE.Group(), body = grp(root, 0, 0.78, 0);
  const torso = M.ball(0.26, mats.ceramic, body, 0, 0, 0, 0.95, 1.15, 0.85);
  M.box(0.3, 0.1, 0.3, mats.steel, body, 0, -0.26, 0);
  const head = grp(body, 0, 0.32, 0.03);
  M.ball(0.15, mats.steel, head, 0, 0, 0, 1, 0.8, 1);
  M.box(0.2, 0.04, 0.03, mats.eye, head, 0, 0.0, 0.135);
  const legs = [], arms = [];
  for (const s of [1, -1]) {
    const l = grp(body, s * 0.13, -0.28, 0);
    const th = M.cyl(0.04, 0.03, 0.3, mats.steel, l, 0, -0.13, 0.05, 6); th.rotation.x = -0.5;
    const sh = M.cyl(0.03, 0.022, 0.32, mats.steel, l, 0, -0.36, 0.03, 6); sh.rotation.x = 0.55;
    M.box(0.09, 0.03, 0.16, mats.steel, l, 0, -0.49, 0.0);
    legs.push(l);
    const a = grp(body, s * 0.27, 0.12, 0);
    M.ball(0.07, mats.steel, a, 0, 0, 0);
    M.cyl(0.03, 0.03, 0.26, mats.steel, a, 0, -0.14, 0, 6);
    const bl = grp(a, 0, -0.28, 0);
    for (const k of [1, -1]) { const b = M.box(0.016, 0.07, 0.56, mats.blade, bl, k * 0.012, 0, 0.26); b.rotation.x = k * 0.07; }
    arms.push(a);
  }
  let ph = Math.random() * 6;
  return finishEnemy({
    root, body, mats, height: 1.3,
    anim(e, dt) {
      ph += dt * (2 + e.speedNow * 2.2);
      const run = Math.min(1, e.speedNow / 3);
      legs[0].rotation.x = Math.sin(ph) * 0.7 * run; legs[1].rotation.x = -Math.sin(ph) * 0.7 * run;
      body.position.y = 0.78 + Math.abs(Math.sin(ph)) * 0.05 * run + Math.sin(e.t * 2) * 0.01;
      let ax = -0.5 + Math.sin(ph) * 0.2 * run, lean = 0.1 * run, spread = 0.25;
      if (e.state === 'windup') { const k = e.stateT / e.stateDur; ax = 0.9 * k + 0.2; lean = -0.25 * k; spread = 0.5; }
      else if (e.state === 'attack') { ax = -1.5; lean = 0.5; spread = -0.15; }
      else if (e.stunned > 0) { ax = 0.3 + Math.sin(e.t * 40) * 0.15; lean = 0.25; body.position.x = Math.sin(e.t * 55) * 0.02; }
      else body.position.x = 0;
      const k = 1 - Math.exp(-18 * dt);
      for (let i = 0; i < 2; i++) { arms[i].rotation.x += (ax - arms[i].rotation.x) * k; arms[i].rotation.z += ((i === 0 ? 1 : -1) * spread - arms[i].rotation.z) * k; }
      body.rotation.x += (lean - body.rotation.x) * k;
    }
  });
};

/* Spitter: a hovering drone that lobs energy bolts. Keeps its distance. */
M.buildSpitter = function () {
  const mats = enemyMats(), root = new THREE.Group(), body = grp(root, 0, 2.2, 0);
  M.ball(0.3, mats.ceramic, body, 0, 0, 0, 1, 0.8, 1);
  const lens = M.ball(0.14, mats.eye, body, 0, -0.02, 0.23, 1, 1, 0.6);
  const ring = mesh(new THREE.TorusGeometry(0.42, 0.035, 6, 20), mats.steel, body, 0, 0, 0); ring.rotation.x = Math.PI / 2;
  lens.userData.keep = ring.userData.keep = true;   // animated from inside anim()
  for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; const f = M.box(0.04, 0.2, 0.16, mats.steel, body, Math.sin(a) * 0.42, -0.1, Math.cos(a) * 0.42); f.rotation.y = a; }
  M.cyl(0.07, 0.03, 0.18, mats.steel, body, 0, -0.3, 0, 8);
  const glow = new THREE.PointLight(C.amber, 2, 5, 2); body.add(glow);
  return finishEnemy({
    root, body, mats, height: 2.5, hover: true,
    anim(e, dt) {
      const targetY = e.grounded ? 0.5 : 2.2;
      body.position.y = U.damp(body.position.y, targetY + Math.sin(e.t * 2.3 + e.seed) * 0.12, 8, dt);
      ring.rotation.z += dt * (e.grounded ? 0.3 : 3);
      let s = 1, glowI = 2;
      if (e.state === 'windup') { const k = e.stateT / e.stateDur; s = 1 + k * 0.9; glowI = 2 + k * 14; }
      lens.scale.set(s, s, 0.6 * s); mats.eye.emissiveIntensity = e.stunned > 0 ? 0.3 + Math.random() : glowI;
      glow.intensity = e.stunned > 0 ? 0.3 : glowI;
      body.rotation.z = e.grounded ? 0.5 : Math.sin(e.t * 1.3 + e.seed) * 0.08;
      body.rotation.x = e.stunned > 0 ? Math.sin(e.t * 50) * 0.05 : 0;
    }
  });
};

/* Bulwark: slow, huge, carries a ceramic insulator shield that shrugs off lightning. */
M.buildBulwark = function () {
  const mats = enemyMats(), root = new THREE.Group(), body = grp(root, 0, 1.15, 0);
  M.ball(0.62, mats.steel, body, 0, 0.25, 0, 1.05, 1.0, 0.85);
  M.box(0.7, 0.4, 0.5, mats.steel, body, 0, -0.25, 0);
  M.box(1.0, 0.3, 0.6, mats.ceramic, body, 0, 0.68, 0);
  const head = grp(body, 0, 0.84, 0.16);
  M.ball(0.2, mats.steel, head, 0, 0, 0, 1.1, 0.75, 1);
  M.box(0.3, 0.05, 0.04, mats.eye, head, 0, 0.0, 0.18);
  const legs = [];
  for (const s of [1, -1]) {
    const l = grp(body, s * 0.3, -0.4, 0);
    M.cyl(0.17, 0.14, 0.45, mats.steel, l, 0, -0.2, 0, 8); M.box(0.32, 0.26, 0.44, mats.ceramic, l, 0, -0.6, 0.04);
    legs.push(l);
  }
  const armR = grp(body, -0.72, 0.5, 0), armL = grp(body, 0.72, 0.5, 0);
  for (const a of [armR, armL]) { M.ball(0.22, mats.ceramic, a, 0, 0, 0); M.cyl(0.14, 0.16, 0.6, mats.steel, a, 0, -0.34, 0, 8); }
  M.box(0.42, 0.42, 0.42, mats.steel, armR, 0, -0.82, 0);                    // hammer fist
  const shield = grp(armL, -0.42, -0.42, 0.62);
  M.box(1.25, 1.95, 0.08, mats.steel, shield, 0, 0, 0);
  for (let i = 0; i < 6; i++) { const r = M.cyl(0.11, 0.11, 1.2, mats.ceramic, shield, 0, -0.78 + i * 0.31, 0.09, 10); r.rotation.z = Math.PI / 2; r.scale.z = 0.6; }
  let ph = 0;
  return finishEnemy({
    root, body, mats, height: 2.4, shield,
    anim(e, dt) {
      ph += dt * (1 + e.speedNow * 2.4);
      const run = Math.min(1, e.speedNow / 1.6);
      legs[0].rotation.x = Math.sin(ph) * 0.45 * run; legs[1].rotation.x = -Math.sin(ph) * 0.45 * run;
      body.position.y = 1.15 + Math.abs(Math.sin(ph)) * 0.05 * run; body.rotation.z = Math.sin(ph) * 0.05 * run;
      let ax = 0, lean = 0, sx = 0;
      if (e.state === 'windup') { const k = e.stateT / e.stateDur; if (e.atkKind === 'bash') { sx = 0.5 * k; lean = -0.15 * k; } else { ax = -2.9 * U.easeOut(k); lean = -0.2 * k; } }
      else if (e.state === 'attack') { if (e.atkKind === 'bash') { sx = -0.9; lean = 0.35; } else { ax = -0.3; lean = 0.55; } }
      else if (e.stunned > 0) { lean = 0.3; body.position.x = Math.sin(e.t * 50) * 0.02; }
      else body.position.x = 0;
      const k = 1 - Math.exp(-14 * dt);
      armR.rotation.x += (ax - armR.rotation.x) * k; armL.rotation.x += (sx - armL.rotation.x) * k; body.rotation.x += (lean - body.rotation.x) * k;
    }
  });
};

/* Shearer: lean and fast, two long blades. Cuts itself out of silk — but hates being shocked. */
M.buildShearer = function () {
  const mats = enemyMats(), root = new THREE.Group(), body = grp(root, 0, 1.0, 0);
  body.rotation.x = 0.35;
  M.ball(0.2, mats.steel, body, 0, 0.1, 0, 0.9, 1.5, 0.8);
  M.box(0.26, 0.12, 0.2, mats.ceramic, body, 0, 0.34, 0.02);
  const head = grp(body, 0, 0.5, 0.1);
  const hm = mesh(new THREE.ConeGeometry(0.12, 0.36, 5), mats.ceramic, head, 0, 0, 0.08); hm.rotation.x = Math.PI / 2;
  M.box(0.05, 0.05, 0.03, mats.eye, head, 0.05, 0.03, 0.12); M.box(0.05, 0.05, 0.03, mats.eye, head, -0.05, 0.03, 0.12);
  const legs = [], arms = [];
  for (const s of [1, -1]) {
    const l = grp(body, s * 0.12, -0.18, -0.02); l.rotation.x = -0.35;
    const a1 = M.cyl(0.035, 0.028, 0.46, mats.steel, l, 0, -0.2, 0.1, 6); a1.rotation.x = -0.5;
    const a2 = M.cyl(0.028, 0.02, 0.5, mats.steel, l, 0, -0.6, 0.06, 6); a2.rotation.x = 0.6;
    legs.push(l);
    const a = grp(body, s * 0.24, 0.3, 0);
    M.ball(0.06, mats.steel, a, 0, 0, 0);
    const bl = M.box(0.02, 0.09, 1.15, mats.blade, a, 0, -0.1, 0.5); bl.rotation.x = 0.25;
    arms.push(a);
  }
  let ph = Math.random() * 6;
  return finishEnemy({
    root, body, mats, height: 1.7,
    anim(e, dt) {
      ph += dt * (2 + e.speedNow * 2.0);
      const run = Math.min(1, e.speedNow / 4);
      legs[0].rotation.x = -0.35 + Math.sin(ph) * 0.8 * run; legs[1].rotation.x = -0.35 - Math.sin(ph) * 0.8 * run;
      body.position.y = 1.0 + Math.abs(Math.sin(ph)) * 0.06 * run;
      let ax = 0.3, az = 0.5, lean = 0.35;
      if (e.state === 'windup') { const k = e.stateT / e.stateDur; ax = -0.6 * k; az = 1.2 * k + 0.4; lean = 0.1; }
      else if (e.state === 'attack') { ax = -0.4; az = -0.5; lean = 0.7; }
      else if (e.stunned > 0) { lean = 0.9; ax = 0.8 + Math.sin(e.t * 45) * 0.2; }
      const k = 1 - Math.exp(-20 * dt);
      for (let i = 0; i < 2; i++) { arms[i].rotation.x += (ax - arms[i].rotation.x) * k; arms[i].rotation.y += ((i === 0 ? 1 : -1) * az - arms[i].rotation.y) * k; }
      body.rotation.x += (lean - body.rotation.x) * k;
    }
  });
};

/* Pylon: feeds the boss's shield. Ceramic cap comes off with the hook; the core underneath hates lightning. */
M.buildPylon = function () {
  const mats = enemyMats(), root = new THREE.Group(), body = grp(root, 0, 0, 0);
  M.cyl(0.7, 0.9, 0.5, mats.steel, body, 0, 0.25, 0, 10);
  M.cyl(0.25, 0.3, 2.2, mats.steel, body, 0, 1.4, 0, 8);
  const core = M.ball(0.42, mats.eye, body, 0, 2.7, 0);
  const cap = grp(body, 0, 2.7, 0);
  for (let i = 0; i < 5; i++) M.cyl(0.62 - Math.abs(i - 2) * 0.07, 0.56 - Math.abs(i - 2) * 0.07, 0.2, mats.ceramic, cap, 0, -0.5 + i * 0.25, 0, 14);
  const spike = mesh(new THREE.ConeGeometry(0.1, 0.7, 6), mats.steel, body, 0, 3.6, 0);
  const glow = new THREE.PointLight(C.amber, 6, 9, 2); glow.position.y = 2.7; body.add(glow);
  return finishEnemy({
    root, body, mats, height: 3.6, cap, core, glow,
    anim(e, dt) {
      const p = 0.75 + Math.sin(e.t * 5 + e.seed) * 0.25;
      mats.eye.emissiveIntensity = e.dead ? 0 : (e.capOff ? 4.5 : 2) * p; glow.intensity = e.dead ? 0 : (e.capOff ? 14 : 5) * p;
      core.scale.setScalar(e.capOff ? 1 + Math.sin(e.t * 12) * 0.08 : 1);
    }
  });
};

/* ------------------------------------------------------------- hero poses */
/* Each returns a pose: joint → [x,y,z] rotation. Conventions: character faces +Z, its left is +X.
   arm forward = negative x; knee bend = positive x; lean forward = positive spine x. */
const P = M.poses = {
  idle(t, ready) {
    const b = Math.sin(t * 1.7) * 0.02, r = ready ? 1 : 0;
    return { y: -0.02 * r, spine: [0.04 * r + b, 0, 0], chest: [b, 0, 0], head: [-0.02, 0, 0],
      shL: [-0.12 * r, 0, 0.12], elL: [-0.3 - 0.5 * r, 0, 0], shR: [-0.12 * r, 0, -0.12], elR: [-0.3 - 0.5 * r, 0, 0],
      hipL: [-0.08 * r, 0, 0.05], knL: [0.16 * r, 0, 0], hipR: [-0.08 * r, 0, -0.05], knR: [0.16 * r, 0, 0] };
  },
  run(ph, s) {
    const sn = Math.sin(ph), cs = Math.cos(ph);
    return { y: Math.abs(sn) * 0.05 * s - 0.03, spine: [0.16 * s, 0, 0], chest: [0.05, sn * 0.2 * s, 0], head: [-0.1 * s, -sn * 0.1, 0],
      shL: [sn * 0.8 * s, 0, 0.1], elL: [-1.1, 0, 0], shR: [-sn * 0.8 * s, 0, -0.1], elR: [-1.1, 0, 0],
      hipL: [-sn * 0.85 * s, 0, 0], knL: [0.25 + 0.95 * Math.max(0, cs) * s, 0, 0], hipR: [sn * 0.85 * s, 0, 0], knR: [0.25 + 0.95 * Math.max(0, -cs) * s, 0, 0],
      footL: [0.2 * sn * s, 0, 0], footR: [-0.2 * sn * s, 0, 0] };
  },
  air(vy) {
    const up = vy > 0 ? 1 : 0;
    return { spine: [0.1, 0, 0], shL: [-0.4 - up * 0.6, 0, 0.7], elL: [-0.5, 0, 0], shR: [-0.4 - up * 0.6, 0, -0.7], elR: [-0.5, 0, 0],
      hipL: [-0.9 * up - 0.15, 0, 0], knL: [1.3 * up + 0.2, 0, 0], hipR: [-0.3 * up + 0.2, 0, 0], knR: [0.8 * up + 0.3, 0, 0] };
  },
  dash(k) {   // Kade's dodge: low and forward
    return { y: -0.3, spine: [0.7, 0, 0], chest: [0.2, 0, 0], head: [-0.6, 0, 0], shL: [0.9, 0, 0.3], elL: [-0.4, 0, 0], shR: [0.9, 0, -0.3], elR: [-0.4, 0, 0],
      hipL: [-1.1, 0, 0], knL: [1.3, 0, 0], hipR: [0.5, 0, 0], knR: [0.6, 0, 0] };
  },
  twirl(k) {  // Wren's dodge: a pirouette
    return { y: -0.12, hips: [0, k * Math.PI * 2, 0], spine: [0.15, 0, 0], shL: [0, 0, 1.2], elL: [-0.3, 0, 0], shR: [0, 0, -1.2], elR: [-0.3, 0, 0],
      hipL: [-0.3, 0, 0.1], knL: [0.9, 0, 0], hipR: [0, 0, -0.05], knR: [0.2, 0, 0] };
  },
  hurt() { return { y: -0.08, spine: [-0.35, 0, 0.1], head: [-0.3, 0, 0], shL: [0.3, 0, 0.7], elL: [-0.8, 0, 0], shR: [0.3, 0, -0.7], elR: [-0.8, 0, 0], hipL: [-0.2, 0, 0], knL: [0.5, 0, 0], hipR: [0.2, 0, 0], knR: [0.4, 0, 0] }; },
  down(H) { return { y: -H * 0.43, hips: [-1.45, 0, 0], spine: [-0.1, 0, 0], head: [0.2, 0.5, 0], shL: [0, 0, 0.9], elL: [-0.4, 0, 0], shR: [0, 0, -0.6], elR: [-0.9, 0, 0], hipL: [0.1, 0, 0.15], knL: [0.5, 0, 0], hipR: [-0.1, 0, -0.1], knR: [0.2, 0, 0] }; },
  kneel(H) { return { y: -H * 0.25, spine: [0.3, 0, 0], head: [0.3, 0, 0], shL: [-0.2, 0, 0.15], elL: [-0.6, 0, 0], shR: [-0.2, 0, -0.15], elR: [-0.6, 0, 0], hipL: [-1.5, 0, 0], knL: [1.6, 0, 0], hipR: [0.15, 0, 0], knR: [1.9, 0, 0], footR: [0.9, 0, 0] }; },
  sit(H) { return { y: -H * 0.42, spine: [0.2, 0, 0], head: [0.1, 0, 0], shL: [-0.5, 0, 0.2], elL: [-0.9, 0, 0], shR: [-0.5, 0, -0.2], elR: [-0.9, 0, 0], hipL: [-1.9, 0, 0.12], knL: [1.5, 0, 0], hipR: [-1.9, 0, -0.12], knR: [1.5, 0, 0] }; },
  talk(t) { const g = Math.sin(t * 2.1); return { spine: [0.02, 0, 0], chest: [0, g * 0.04, 0], head: [Math.sin(t * 3.1) * 0.04, g * 0.05, 0], shL: [-0.15 + g * 0.05, 0, 0.14], elL: [-0.9 - g * 0.25, 0, 0], shR: [-0.1, 0, -0.14], elR: [-0.5 + g * 0.1, 0, 0] }; },
  crossed() { return { spine: [-0.04, 0, 0], head: [0, 0, 0.06], shL: [-0.3, -1.25, 0.12], elL: [-1.5, 0, 0], shR: [-0.22, 1.25, -0.12], elR: [-1.62, 0, 0], hipL: [0, 0, 0.08], hipR: [0, 0, -0.03] }; },
  reach() { return { spine: [0.1, 0, 0], shL: [-1.15, 0, -0.15], elL: [-0.3, 0, 0], shR: [-0.1, 0, -0.12], elR: [-0.4, 0, 0] }; },
  reachR() { return { spine: [0.1, 0, 0], shR: [-1.15, 0, 0.15], elR: [-0.3, 0, 0], shL: [-0.1, 0, 0.12], elL: [-0.4, 0, 0] }; },
  armsUp() { return { spine: [-0.1, 0, 0], head: [-0.3, 0, 0], shL: [-2.7, 0, 0.3], elL: [-0.2, 0, 0], shR: [-2.7, 0, -0.3], elR: [-0.2, 0, 0] }; },
  work() { return { spine: [0.05, 0, 0], head: [-0.35, 0, 0], shL: [-2.0, 0, 0.1], elL: [-0.9, 0, 0], shR: [-2.2, 0, -0.1], elR: [-0.7, 0, 0] }; },
  point() { return { spine: [0, 0, 0], chest: [0, 0.2, 0], shR: [-1.45, 0, 0.1], elR: [-0.05, 0, 0], shL: [-0.1, 0, 0.12], elL: [-0.4, 0, 0] }; },
  brace() { return { y: -0.15, spine: [0.3, 0, 0], shL: [-1.5, 0, -0.2], elL: [-0.2, 0, 0], shR: [-1.5, 0, 0.2], elR: [-0.2, 0, 0], hipL: [-0.7, 0, 0], knL: [0.8, 0, 0], hipR: [0.5, 0, 0], knR: [0.5, 0, 0] }; },
  guard(t) { const s = Math.sin(t * 30) * 0.015; return { y: -0.1, spine: [0.12, 0, 0], shL: [-1.25 + s, 0, -0.55], elL: [-1.7, 0, 0], shR: [-1.25 - s, 0, 0.55], elR: [-1.7, 0, 0], hipL: [-0.4, 0, 0.1], knL: [0.6, 0, 0], hipR: [0.25, 0, -0.1], knR: [0.45, 0, 0] }; },
  parry(k) { return { y: -0.06, chest: [0, -0.5, 0], spine: [0.05, 0, 0], shL: [-1.5, 0, -0.5 + k * 1.2], elL: [-0.5, 0, 0], shR: [0.3, 0, -0.4], elR: [-0.9, 0, 0], hipL: [-0.4, 0, 0], knL: [0.5, 0, 0], hipR: [0.3, 0, 0], knR: [0.3, 0, 0] }; }
};

// every model comes out of its builder already baked down to a handful of draw calls
for (const name of ['buildKade', 'buildWren', 'buildVale', 'buildFuse', 'buildBobbin', 'buildHook', 'buildSnip', 'buildSpitter', 'buildBulwark', 'buildShearer', 'buildPylon']) {
  const build = M[name];
  M[name] = function () {
    const m = build.apply(this, arguments);
    if (m.isObject3D) M.bake(m); else M.bake(m.root, M.collectRefs(m));
    return m;
  };
}
})();
