/* combat.js — the two heroes, their pets, the enemies, and the rules that tie silk and current together. */
(function () {
'use strict';
const G = window.G, U = G.U, M = G.models, P = M.poses, fx = G.fx, W = G.world;
const V3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
const _a = V3(), _b = V3(), _c = V3(), _d = V3();
const TAU = Math.PI * 2;

/* ---------------------------------------------------------------- upgrades */
G.UPGRADES = [
  { id: 'gauge',     who: 'kade', name: 'Heavy Gauge',    desc: 'Thicker conductors. Whips, slams and lightning hit 15% harder per level.' },
  { id: 'capacitor', who: 'kade', name: 'Capacitor Bank', desc: '+25 maximum charge per level, and the quartz charges 20% faster.' },
  { id: 'arc',       who: 'kade', name: 'Arc Reach',      desc: 'Chain Lightning jumps to one more enemy per level.' },
  { id: 'point',     who: 'wren', name: 'Sharper Point',  desc: 'A finer grind on the hook. All silk and hook damage +15% per level.' },
  { id: 'skein',     who: 'wren', name: 'Long Skein',     desc: 'Thread comes back faster, and bindings hold one second longer per level.' },
  { id: 'stitch',    who: 'wren', name: 'Double Stitch',  desc: 'Stitch sews one more enemy into the group per level.' },
  { id: 'fabric',    who: 'both', name: 'Tough Fabric',   desc: '+20 maximum health for both of them per level.' },
  { id: 'pets',      who: 'both', name: 'Good Pets',      desc: 'Treats. Fuse and Bobbin use their tricks 18% more often per level.' },
  { id: 'knot',      who: 'both', name: 'Square Knot',    desc: 'Sync fills 25% faster per level. More Red Threads.' }
];
G.UPG_COST = [60, 110, 180];
const lvl = id => (G.save.data.upgrades[id] || 0);

function kf(u) {   // keyframes: kf(u, t0,v0, t1,v1, ...)
  const a = arguments;
  if (u <= a[1]) return a[2];
  for (let i = 3; i < a.length; i += 2) if (u <= a[i]) { const k = (u - a[i - 2]) / (a[i] - a[i - 2]); return a[i - 1] + (a[i + 1] - a[i - 1]) * U.smooth(k); }
  return a[a.length - 1];
}
function mirror(p) {
  const o = { y: p.y };
  for (const k in p) {
    if (k === 'y') continue;
    const v = p[k], n = k.endsWith('L') ? k.slice(0, -1) + 'R' : (k.endsWith('R') ? k.slice(0, -1) + 'L' : k);
    o[n] = [v[0], -(v[1] || 0), -(v[2] || 0)];
  }
  return o;
}
const STANCE = { hipL: [-0.55, 0, 0.08], knL: [0.65, 0, 0], hipR: [0.4, 0, -0.08], knR: [0.35, 0, 0] };

/* ----------------------------------------------------------- attack anims */
const ANIM = {
  lashR(u) { return Object.assign({ y: -0.08, chest: [0, kf(u, 0, 0, .22, -.7, .5, .8, 1, 0), 0], spine: [kf(u, 0, 0, .5, .25, 1, 0), 0, 0],
    shR: [kf(u, 0, -.2, .22, .5, .5, -1.5, 1, -.3), 0, kf(u, 0, -.2, .22, -1.3, .5, .5, 1, -.1)], elR: [kf(u, 0, -.6, .22, -1.2, .45, -.1, 1, -.5), 0, 0], shL: [0.3, 0, 0.4], elL: [-1.0, 0, 0] }, STANCE); },
  lashL(u) { return mirror(ANIM.lashR(u)); },
  crack(u) { const sx = kf(u, 0, -.3, .3, -3.0, .5, -.9, 1, -.3), ex = kf(u, 0, -.4, .3, -.9, .5, -.1, 1, -.4);
    return Object.assign({ y: kf(u, 0, 0, .3, .05, .5, -.2, 1, 0), spine: [kf(u, 0, 0, .3, -.3, .5, .5, 1, 0), 0, 0], shR: [sx, 0, -.15], elR: [ex, 0, 0], shL: [sx, 0, .15], elL: [ex, 0, 0] }, STANCE); },
  slam(u) { return { y: kf(u, 0, 0, .3, .1, .5, -.5, .8, -.45, 1, 0), spine: [kf(u, 0, 0, .3, -.3, .5, .9, .8, .8, 1, 0), 0, 0], head: [-0.4, 0, 0],
    shR: [kf(u, 0, 0, .3, -2.9, .5, -.7, .8, -.7, 1, 0), 0, -.1], elR: [-.3, 0, 0], shL: [.6, 0, .5], elL: [-.6, 0, 0],
    hipL: [kf(u, 0, 0, .5, -1.3, .8, -1.3, 1, 0), 0, 0], knL: [kf(u, 0, 0, .5, 1.5, .8, 1.5, 1, 0), 0, 0], hipR: [kf(u, 0, 0, .5, .3, 1, 0), 0, 0], knR: [kf(u, 0, 0, .5, 1.2, .8, 1.2, 1, 0), 0, 0] }; },
  plunge() { return { spine: [0.4, 0, 0], shR: [-2.6, 0, -.2], elR: [-.4, 0, 0], shL: [.5, 0, .6], elL: [-.5, 0, 0], hipL: [-1.0, 0, 0], knL: [1.5, 0, 0], hipR: [.2, 0, 0], knR: [.9, 0, 0] }; },
  castR(u) { return Object.assign({ y: -0.06, chest: [0, kf(u, 0, 0, .15, -.4, .32, .5, 1, 0), 0], shR: [kf(u, 0, 0, .15, .4, .32, -1.55, .8, -1.5, 1, 0), 0, 0], elR: [kf(u, 0, -.5, .15, -1.6, .32, -.05, .8, -.1, 1, -.5), 0, 0], shL: [.5, 0, .3], elL: [-.9, 0, 0] }, STANCE); },
  pulse(u) { const z = kf(u, 0, .1, .4, 1.5, .7, 1.3, 1, .1), x = kf(u, 0, 0, .25, -1.0, .4, .1, 1, 0);
    return { y: kf(u, 0, 0, .25, .08, .4, -.18, 1, 0), head: [-0.4, 0, 0], spine: [kf(u, 0, 0, .25, -.2, .4, .2, 1, 0), 0, 0], shL: [x, 0, z], elL: [-.2, 0, 0], shR: [x, 0, -z], elR: [-.2, 0, 0], hipL: [-.3, 0, .2], knL: [.5, 0, 0], hipR: [-.3, 0, -.2], knR: [.5, 0, 0] }; },
  jab(u) { return Object.assign({ y: -0.06, chest: [0, kf(u, 0, 0, .18, -.5, .38, .5, 1, 0), 0], spine: [kf(u, 0, 0, .38, .2, 1, 0), 0, 0], shR: [kf(u, 0, -.2, .18, .7, .38, -1.55, .7, -1.4, 1, -.2), 0, 0], elR: [kf(u, 0, -.6, .18, -1.8, .38, -.05, .7, -.2, 1, -.6), 0, 0], shL: [.4, 0, .3], elL: [-1, 0, 0] }, STANCE); },
  sweep(u) { return Object.assign({ y: -0.1, chest: [0, kf(u, 0, 0, .2, -.9, .5, 1.0, 1, 0), 0], shR: [kf(u, 0, -.2, .2, .2, .5, -1.2, 1, -.3), 0, kf(u, 0, -.2, .2, -1.5, .5, .6, 1, -.1)], elR: [-.25, 0, 0], shL: [.2, 0, .7], elL: [-.8, 0, 0] }, STANCE); },
  spin(u) { return { y: -0.12, hips: [0, kf(u, 0, 0, .1, 0, .85, TAU, 1, TAU), 0], spine: [.1, 0, 0], shR: [-.2, 0, -1.45], elR: [-.1, 0, 0], shL: [-.1, 0, 1.0], elL: [-.5, 0, 0], hipL: [-.3, 0, .1], knL: [.8, 0, 0], hipR: [.1, 0, -.1], knR: [.3, 0, 0] }; },
  trip(u) { return { y: -0.42, spine: [.5, 0, 0], head: [-.4, 0, 0], chest: [0, kf(u, 0, .7, .3, .7, .55, -.8, 1, 0), 0], shR: [-.5, 0, kf(u, 0, -1.2, .3, -1.4, .55, .4, 1, -.2)], elR: [-.1, 0, 0], shL: [.3, 0, .8], elL: [-.9, 0, 0], hipL: [-1.4, 0, .2], knL: [1.9, 0, 0], hipR: [-.2, 0, -.5], knR: [.5, 0, 0] }; },
  hook(u, h) { if (h.hookPhase === 'yank') return Object.assign({ y: -0.1, spine: [-.3, 0, 0], shR: [.2, 0, -.3], elR: [-1.9, 0, 0], shL: [.1, 0, .3], elL: [-1.9, 0, 0] }, STANCE); return ANIM.jab(Math.min(0.5, u * 1.6)); },
  stitch(u) { const s = Math.sin(u * 46) * 0.5; if (u > 0.45) return Object.assign({ y: -0.05, spine: [-.15, 0, 0], shL: [-.5, 0, 1.3], elL: [-.2, 0, 0], shR: [-.5, 0, -1.3], elR: [-.2, 0, 0] }, STANCE); return Object.assign({ y: -0.05, shL: [-1.2 + s, 0, -.2], elL: [-.7, 0, 0], shR: [-1.2 - s, 0, .2], elR: [-.7, 0, 0] }, STANCE); }
};

/* A whip or silk sweep: where the tip is (in the hero's own space) at time u of the attack. */
function tipLocal(w, u, out) {
  let e, a;
  if (u < w.u0) { e = (u / w.u0) * 0.55; a = w.a0; }
  else if (u < w.u1) { const k = U.seg(u, w.u0, w.u1); e = 0.55 + 0.45 * Math.sin(k * Math.PI * 0.5); a = U.lerp(w.a0, w.a1, U.smooth(k)); }
  else { e = 1 - U.easeIn(U.seg(u, w.u1, 1)) ; a = w.a1; }
  if (e < 0.06) return null;
  const r = w.reach * e;
  if (w.kind === 'v') out.set(0, w.h + Math.sin(a) * r, Math.cos(a) * r);
  else if (w.kind === 't') out.set(0, w.h, r);
  else out.set(Math.sin(a) * r, w.h - e * 0.25, Math.cos(a) * r);
  return out;
}

/* ------------------------------------------------------------------ actors */
class Actor {
  constructor(model) {
    this.model = model; this.pos = V3(); this.vel = V3(); this.yaw = 0; this.H = model.H; this.t = Math.random() * 10; this.runPh = 0;
    this.cine = { pose: 'idle', look: null, walk: null };
    G.scene.add(model.root);
  }
  syncModel() { this.model.root.position.copy(this.pos); this.model.root.rotation.y = this.yaw; }
  handPos(side, out) { return this.model.J['hand' + side].getWorldPosition(out); }
  chest(out) { return out.set(this.pos.x, this.pos.y + this.H * 0.68, this.pos.z); }
  resetForCine() { this.cine.pose = 'idle'; this.cine.look = null; this.cine.walk = null; this.vel.set(0, 0, 0); this.pos.y = 0; this.model.root.visible = true; }
  updateCine(dt) {
    const c = this.cine, m = this.model; this.t += dt;
    let pose;
    if (c.walk) {
      const dx = c.walk.x - this.pos.x, dz = c.walk.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.15) { c.walk = null; pose = P.idle(this.t, false); }
      else { const s = Math.min(c.walk.speed, d / dt); this.pos.x += dx / d * s * dt; this.pos.z += dz / d * s * dt; this.yaw = U.angDamp(this.yaw, Math.atan2(dx, dz), 10, dt); this.runPh += dt * s * 2.1; pose = P.run(this.runPh, 0.6); }
    } else {
      switch (c.pose) {
        case 'work': pose = P.work(); pose.shR[0] += Math.sin(this.t * 7) * 0.08; break;
        case 'crossed': pose = P.crossed(); break;
        case 'reach': pose = P.reach(); break;
        case 'reachR': pose = P.reachR(); break;
        case 'point': pose = P.point(); break;
        case 'down': pose = P.down(this.H); break;
        case 'sit': pose = P.sit(this.H); break;
        case 'kneel': pose = P.kneel(this.H); break;
        case 'hurt': pose = P.hurt(); break;
        case 'brace': pose = P.brace(); break;
        case 'armsUp': pose = P.armsUp(); break;
        default: pose = m.talk > 0 ? P.talk(this.t) : P.idle(this.t, false);
      }
    }
    if (c.look && !c.walk && c.pose !== 'down') {
      const tp = typeof c.look === 'string' ? G[c.look].pos : c.look;
      const d = U.clamp(U.angDiff(this.yaw, Math.atan2(tp.x - this.pos.x, tp.z - this.pos.z)), -1.1, 1.1);
      pose.head = pose.head || [0, 0, 0]; pose.head[1] = (pose.head[1] || 0) + d * 0.6; pose.neck = [0, d * 0.3, 0];
    }
    m.applyPose(pose, 7, dt); m.update(dt); this.syncModel();
  }
}
G.Actor = Actor;

/* ------------------------------------------------------------------ heroes */
class Hero extends Actor {
  constructor(id) {
    super(id === 'kade' ? M.buildKade() : M.buildWren());
    this.id = id; this.isKade = id === 'kade'; this.radius = 0.42;
    this.speed = this.isKade ? 6.3 : 6.9;
    if (this.isKade) {
      this.tethers = { R: new fx.Tether({ color: 'blue', jitter: 0.13, width: 0.075, points: 18 }), L: new fx.Tether({ color: 'blue', jitter: 0.13, width: 0.075, points: 18 }) };
    } else {
      this.tethers = { R: new fx.Tether({ color: 'red', jitter: 0, width: 0.04, points: 18, sag: 0.3, glowOpacity: 0.3 }) };
      this.hook = M.buildHook(); G.scene.add(this.hook);
    }
    this.tip = V3(); this.light = new THREE.PointLight(this.isKade ? 0x2fb4ff : 0xff4a60, 0, 7, 2); this.light.userData.instant = true; G.scene.add(this.light);
    this.controlled = false;
    this.fullReset();
  }
  get maxHp() { return (this.isKade ? 120 : 100) + 20 * lvl('fabric'); }
  get maxEnergy() { return this.isKade ? 100 + 25 * lvl('capacitor') : 100; }
  fullReset() {
    this.hp = this.maxHp; this.energy = this.isKade ? 30 : 100; this.down = false; this.reviveT = 0;
    this.softReset();
  }
  softReset() {
    this.state = 'idle'; this.stateT = 0; this.atk = null; this.combo = 0; this.comboT = 0; this.iframes = 0; this.dodgeCool = 0; this.onGround = true; this.coyote = 0;
    this.vel.set(0, 0, 0); this.pos.y = 0; this.hookPhase = null; this.hookTarget = null; this.hookLine = null; this.aiT = 1; this.aiN = 0; this.lastHurt = 9; this.dmgScale = 1; this.quiet = false;
    this.model.J.hips.rotation.y = 0; this.model.root.visible = true; this.model.setExpression('neutral');
    for (const k in this.tethers) this.tethers[k].hide();
    if (this.model.parts.tape) this.model.parts.tape.visible = false;
  }
  place(x, z, yaw) { this.pos.set(x, 0, z); if (yaw !== undefined) this.yaw = yaw; this.vel.set(0, 0, 0); this.syncModel(); }
  resetForCine() { super.resetForCine(); this.softReset(); if (this.hp <= 0) this.hp = this.maxHp * 0.5; this.down = false; }
  updateCine(dt) {
    super.updateCine(dt);
    this.light.position.set(this.pos.x + Math.sin(this.yaw) * 0.5, this.pos.y + 0.2, this.pos.z + Math.cos(this.yaw) * 0.5); this.light.intensity = this.isKade ? 1.5 + (this.model.charge || 0) * 7 : 1.2;
    for (const k in this.tethers) this.tethers[k].hide();
    if (this.hook) { this.handPos('R', _c); this.hook.position.copy(_c); this.hook.position.y -= 0.12; this.hook.rotation.set(Math.PI / 2, this.yaw, 0, 'YXZ'); this.hook.visible = this.model.root.visible && G.story.thread && this.cine.pose !== 'down'; }
  }

  gainEnergy(n) { if (this.isKade) n *= 1 + 0.2 * lvl('capacitor'); this.energy = U.clamp(this.energy + n, 0, this.maxEnergy); }
  get overcharged() { return this.isKade && this.energy >= this.maxEnergy * 0.75; }
  dmgOut(base) { let m = this.dmgScale * (1 + 0.15 * lvl(this.isKade ? 'gauge' : 'point')); if (this.overcharged) m *= 1.25; return base * m; }
  canAct() { return !this.down && this.state !== 'hurt'; }

  /* ---- being hit ---- */
  // returns 'hit' | 'dodged' | 'blocked' | 'absorbed' | 'parried' | 'none'
  takeHit(dmg, srcPos, o) {
    o = o || {};
    if (this.down || !this.controlled || G.game.ult || G.state !== 'play') return 'none';
    if (this.iframes > 0) {
      if (this.state === 'dodge' && this.stateT < 0.24 && !this._pd) { this._pd = true; fx.slowmo(0.35, 0.3); G.game.addSync(6); fx.num(this.chest(_a), 'PERFECT DODGE', 'note'); }
      return 'dodged';
    }
    dmg *= G.CFG.difficulty[G.save.data.settings.difficulty].dmg;
    const g = G.game;
    if (this.state === 'guard') {
      if (this.isKade) {
        const perfect = this.stateT < 0.24;
        if (o.kind === 'bolt') {
          this.gainEnergy(22); g.addSync(8); G.audio.sfx('absorb'); fx.burst(this.chest(_a), 'elec', { count: 22, speed: 6 }); fx.flash(this.pos, 0x2fb4ff, 40, 0.25);
          const sh = o.shooter;
          if (sh && sh.alive) { this.chest(_a); fx.lightning(_a.clone(), sh.center(V3()), { life: 0.28, width: 0.3 }); sh.takeDamage(this.dmgOut(perfect ? 46 : 30), 'elec', this, { stun: perfect ? 1.6 : 0.6, reflect: true, stagger: 2 }); }
          fx.num(this.chest(_a), perfect ? 'PERFECT REFLECT' : 'REFLECT', 'note'); fx.hitstop(0.06); if (U.chance(0.4)) G.story.bark('absorb');
          G.ui.flashAbility('guard');
          return 'absorbed';
        }
        this.gainEnergy(12 + dmg * 0.4); G.audio.sfx('block'); fx.burst(this.chest(_a), 'elec', { count: 10, speed: 4 }); fx.shake(0.15);
        if (perfect) { if (o.attacker && o.attacker.alive) { o.attacker.takeDamage(this.dmgOut(12), 'elec', this, { stun: 1.0, stagger: 2 }); fx.lightning(this.chest(V3()), o.attacker.center(V3()), { life: 0.2 }); } fx.num(this.chest(_a), 'PERFECT GUARD', 'note'); g.addSync(6); return 'blocked'; }
        dmg *= 0.3; this.hp -= dmg; this.lastHurt = 0; fx.num(this.chest(_a), Math.round(dmg), 'hurt');
        if (this.hp <= 0) this.goDown();
        return 'blocked';
      } else if (this.stateT < 0.32 && o.kind !== 'aoe') {
        // tape-measure parry
        G.audio.sfx('parry'); fx.burst(this.handPos('L', _a), 'metal', { count: 18, speed: 6 }); fx.flash(this.pos, 0xffe08a, 30, 0.2);
        fx.slowmo(0.3, 0.28); fx.hitstop(0.07); this.gainEnergy(15); g.addSync(8); this.parried = true; this.iframes = 0.4;
        fx.num(this.chest(_a), 'PARRY', 'note'); if (U.chance(0.4)) G.story.bark('parry'); G.ui.flashAbility('guard');
        if (o.kind === 'bolt') return 'parried';
        if (o.attacker && o.attacker.alive) o.attacker.takeDamage(this.dmgOut(8), 'silk', this, { stagger: 3, bind: 1.6, stun: 0.6 });
        return 'parried';
      }
    }
    this.hp -= dmg; this.lastHurt = 0; this.iframes = 0.75;
    if (this.isKade) this.gainEnergy(6 + dmg * 0.6);      // piezoelectric: a hit is a charge
    g.combo = 0;
    G.audio.sfx('hurt'); fx.shake(0.4); fx.hitstop(0.06); fx.num(this.chest(_a), Math.round(dmg), 'hurt');
    fx.burst(this.chest(_a), this.isKade ? 'elec' : 'silk', { count: 14, speed: 5 });
    G.ui.hurtFlash();
    if (srcPos) { const a = Math.atan2(this.pos.x - srcPos.x, this.pos.z - srcPos.z), k = o.knock || 6; this.vel.x = Math.sin(a) * k; this.vel.z = Math.cos(a) * k; }
    if (this.hp <= 0) { this.goDown(); return 'hit'; }
    this.setState('hurt'); this.model.setExpression('hurt');
    if (U.chance(0.22)) G.story.bark(this.isKade ? 'kadeHurt' : 'wrenHurt'); else if (this.hp < this.maxHp * 0.3 && U.chance(0.5)) G.story.bark('lowHp');
    return 'hit';
  }
  goDown() {
    this.hp = 0; this.down = true; this.reviveT = 11; this.setState('down'); this.model.setExpression('hurt');
    G.audio.sfx('down'); fx.shake(0.6); fx.slowmo(0.3, 0.5);
    for (const k in this.tethers) this.tethers[k].hide();
    G.game.onHeroDown(this);
  }
  revive(frac) {
    this.down = false; this.hp = this.maxHp * frac; this.setState('idle'); this.iframes = 1.5; this.model.setExpression('neutral');
    G.audio.sfx('revive'); fx.burst(this.chest(_a), 'silk', { count: 30, speed: 4, gravity: -1 }); fx.ring(this.pos, { color: 0xff5a6e, r0: 0.3, r1: 3, life: 0.6 });
    G.story.threadGlow = 1; G.story.bark('revive', true);
  }
  heal(n) { if (this.down) return; this.hp = Math.min(this.maxHp, this.hp + n); fx.num(this.chest(_a), '+' + Math.round(n), 'heal'); fx.burst(this.chest(_a), 'heal', { count: 12, speed: 2 }); }

  setState(s) {
    if (this.state === 'dodge' && !this.isKade) this.model.J.hips.rotation.y = 0;
    if (this.state === 'attack' && this.atk && this.atk.name === 'spin') this.model.J.hips.rotation.y = 0;
    this.state = s; this.stateT = 0; this._pd = false;
    if (s !== 'attack') { this.atk = null; this.hookPhase = null; }
    if (this.model.parts.tape) this.model.parts.tape.visible = false;
  }

  /* ---- attacks ---- */
  startAttack(def) {
    const g = G.game;
    this.setState('attack'); this.atk = def; this.hitDone = []; this.model.setExpression('determined');
    // face the target (soft lock) or the stick
    const tgt = g.pickTarget(this, def.seek || 9, def.hookable);
    this.atkTarget = tgt;
    if (tgt) this.yaw = U.yawTo(this.pos, tgt.pos);
    else if (this.controlled && (G.input.move.x || G.input.move.y)) this.yaw = this.wishYaw;
    // step in: attacks pull you toward what you are hitting
    let lunge = def.lunge || 0;
    if (tgt && def.reach) { const d = U.dist2(this.pos, tgt.pos) - tgt.radius; if (d > def.reach * 0.85) lunge = Math.min(lunge * 2.4, (d - def.reach * 0.7) * 6); else if (d < 1.6) lunge = 0; }
    if (this.onGround) { this.vel.x = Math.sin(this.yaw) * lunge; this.vel.z = Math.cos(this.yaw) * lunge; }
    if (def.start) def.start(this);
    if (def.sfx) G.audio.sfx(def.sfx, this.quiet ? 0.5 : 1);
  }
  updateAttack(dt) {
    const a = this.atk; if (!a) { this.setState('idle'); return; }
    const u = this.stateT / a.dur;
    if (a.hits) for (let i = 0; i < a.hits.length; i++) if (!this.hitDone[i] && u >= a.hits[i].t) { this.hitDone[i] = true; a.hits[i].fn(this, a.hits[i]); }
    if (a.update) a.update(this, dt, u);
    if (this.state !== 'attack') return;
    if (u >= 1 && !a.hold) { const wasLight = a.light; this.setState('idle'); if (wasLight) this.comboT = 0.55; }
  }

  /* ---- player control ---- */
  updateControlled(dt) {
    const inp = G.input, cam = G.cam, g = G.game;
    const fxv = -Math.sin(cam.yaw), fzv = -Math.cos(cam.yaw), rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
    let wx = rx * inp.move.x + fxv * inp.move.y, wz = rz * inp.move.x + fzv * inp.move.y;
    const wl = Math.hypot(wx, wz); this.wish = wl;
    if (wl > 0.05) this.wishYaw = Math.atan2(wx, wz);
    this.dodgeCool -= dt; this.comboT -= dt; if (this.comboT <= 0 && this.state !== 'attack') this.combo = 0;

    if (this.state === 'down') { this.vel.x = U.damp(this.vel.x, 0, 8, dt); this.vel.z = U.damp(this.vel.z, 0, 8, dt); return; }
    if (this.state === 'hurt') { if (this.stateT > 0.3) this.setState('idle'); this.vel.x = U.damp(this.vel.x, 0, 7, dt); this.vel.z = U.damp(this.vel.z, 0, 7, dt); return; }

    const a = this.atk;
    const free = this.state === 'idle';
    const chain = this.state === 'attack' && a && !a.hold && this.stateT >= a.dur * a.cancel;
    // dodge cancels almost anything — you are never stuck watching an animation while something swings at you
    if (inp.buffered('dodge') && this.dodgeCool <= 0 && this.onGround && !(this.state === 'attack' && a && a.hold)) {
      this.setState('dodge'); this.dodgeCool = 0.5; this.iframes = 0.34;
      const yaw = wl > 0.05 ? this.wishYaw : this.yaw + Math.PI; this.dodgeYaw = yaw; if (wl > 0.05) this.yaw = yaw;
      G.audio.sfx('dodge'); fx.burst(this.chest(_a), this.isKade ? 'elec' : 'silk', { count: 10, speed: 3 });
      return;
    }
    if (this.state === 'dodge') {
      const k = this.stateT / 0.42, sp = U.lerp(15, 5, k);
      this.vel.x = Math.sin(this.dodgeYaw) * sp; this.vel.z = Math.cos(this.dodgeYaw) * sp;
      if (this.isKade && Math.random() < 0.6) fx.burst(_a.set(this.pos.x, 0.5, this.pos.z), 'elec', { count: 1, speed: 1.5, life: 0.3 });
      if (k >= 1) this.setState('idle');
      return;
    }
    if (this.state === 'guard') {
      const held = inp.held('guard');
      this.vel.x = U.damp(this.vel.x, wx * 1.8, 10, dt); this.vel.z = U.damp(this.vel.z, wz * 1.8, 10, dt);
      const tgt = g.pickTarget(this, 14); if (tgt) this.yaw = U.angDamp(this.yaw, U.yawTo(this.pos, tgt.pos), 10, dt);
      if (this.isKade) { if (!held && this.stateT > 0.22) this.setState('idle'); }
      else { this.model.parts.tape.visible = this.stateT < 0.36; if (this.parried && this.stateT > 0.12) { this.parried = false; this.setState('idle'); } else if (this.stateT > 0.52) this.setState('idle'); }
      return;
    }
    if (free || chain) {
      if ((inp.buffered('guard') || (this.isKade && free && inp.held('guard'))) && this.onGround) { this.setState('guard'); this.parried = false; if (!this.isKade) G.audio.sfx('silk', 0.6); return; }
      if (inp.buffered('sp1')) { if (this.trySpecial(1)) return; }
      if (inp.buffered('sp2')) { if (this.trySpecial(2)) return; }
      if (inp.buffered('heavy')) { this.startAttack(this.onGround ? this.moves.heavy : this.moves.air); this.combo = 0; return; }
      if (inp.buffered('light')) { const list = this.moves.light; this.startAttack(list[this.combo % list.length]); this.combo++; return; }
    }
    if (this.state === 'attack') {
      this.updateAttack(dt);
      if (this.onGround && !(this.atk && this.atk.keepVel)) { this.vel.x = U.damp(this.vel.x, 0, 9, dt); this.vel.z = U.damp(this.vel.z, 0, 9, dt); }
      return;
    }
    // free movement
    const acc = this.onGround ? 15 : 5;
    this.vel.x = U.damp(this.vel.x, wx * this.speed, acc, dt); this.vel.z = U.damp(this.vel.z, wz * this.speed, acc, dt);
    if (wl > 0.05) this.yaw = U.angDamp(this.yaw, this.wishYaw, 14, dt);
    if (inp.buffered('jump') && (this.onGround || this.coyote > 0)) { this.vel.y = 8.8; this.onGround = false; this.coyote = 0; G.audio.sfx('jump'); }
  }
  trySpecial(n) {
    const def = n === 1 ? this.moves.sp1 : this.moves.sp2;
    if (this.energy < def.cost) { G.audio.sfx('uiNo'); G.ui.flashAbility(n === 1 ? 'sp1' : 'sp2', true); return false; }
    this.energy -= def.cost; this.startAttack(def); this.combo = 0; G.ui.flashAbility(n === 1 ? 'sp1' : 'sp2');
    return true;
  }

  /* ---- the partner, when you're playing the other one ---- */
  updateAI(dt) {
    const g = G.game, lead = G.active;
    if (this.state === 'hurt') this.setState('idle');
    if (this.state === 'attack') { this.updateAttack(dt); this.vel.x = U.damp(this.vel.x, 0, 9, dt); this.vel.z = U.damp(this.vel.z, 0, 9, dt); return; }
    if (this.state !== 'idle') this.setState('idle');
    this.aiT -= dt;
    this.dmgScale = 0.35; this.quiet = true;
    const dLead = U.dist2(this.pos, lead.pos);
    if (dLead > 26) { this.pos.set(lead.pos.x - Math.sin(lead.yaw) * 2, 0, lead.pos.z - Math.cos(lead.yaw) * 2); fx.burst(this.chest(_a), this.isKade ? 'elec' : 'silk', { count: 16, speed: 3 }); }
    let tgt = null, best = 1e9;
    for (const e of g.enemies) { if (!e.alive || e.type === 'pylon' || e.state === 'spawn') continue; const d = U.dist2(lead.pos, e.pos); if (d < 13 && d < best) { best = d; tgt = e; } }
    let gx, gz, want = 0;
    if (tgt) {
      const reach = this.isKade ? 3.6 : 5.2, d = U.dist2(this.pos, tgt.pos);
      const a = Math.atan2(this.pos.x - tgt.pos.x, this.pos.z - tgt.pos.z) + 0.5 * dt;
      gx = tgt.pos.x + Math.sin(a) * reach; gz = tgt.pos.z + Math.cos(a) * reach;
      this.yaw = U.angDamp(this.yaw, U.yawTo(this.pos, tgt.pos), 8, dt);
      if (this.aiT <= 0 && d < reach + 1.5) {
        this.aiN++;
        if (this.aiN % 4 === 0) this.startAttack(this.isKade ? MOVES.kade.aiShock : MOVES.wren.aiBind);
        else this.startAttack(this.moves.light[this.aiN % 2]);
        this.aiT = U.rand(1.5, 2.6);
        return;
      }
      want = U.dist2(this.pos, { x: gx, z: gz }) > 0.8 ? 1 : 0;
    } else {
      const side = this.isKade ? 1 : -1;
      gx = lead.pos.x + Math.cos(lead.yaw) * 1.9 * side - Math.sin(lead.yaw) * 1.6; gz = lead.pos.z - Math.sin(lead.yaw) * 1.9 * side - Math.cos(lead.yaw) * 1.6;
      const d = U.dist2(this.pos, { x: gx, z: gz });
      want = d > 1.1 ? Math.min(1.25, 0.5 + d * 0.15) : 0;
      if (!want) this.yaw = U.angDamp(this.yaw, lead.yaw, 3, dt);
    }
    if (want) { const a = Math.atan2(gx - this.pos.x, gz - this.pos.z); this.vel.x = U.damp(this.vel.x, Math.sin(a) * this.speed * want, 10, dt); this.vel.z = U.damp(this.vel.z, Math.cos(a) * this.speed * want, 10, dt); if (!tgt) this.yaw = U.angDamp(this.yaw, a, 10, dt); }
    else { this.vel.x = U.damp(this.vel.x, 0, 10, dt); this.vel.z = U.damp(this.vel.z, 0, 10, dt); }
    // on the bench you get your breath back
    this.lastHurt += dt; if (this.lastHurt > 3 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + 2.5 * dt);
  }

  update(dt) {
    this.t += dt; this.stateT += dt; this.iframes -= dt;
    if (this.down) { this.vel.x = U.damp(this.vel.x, 0, 8, dt); this.vel.z = U.damp(this.vel.z, 0, 8, dt); }
    else if (this.controlled) { this.dmgScale = 1; this.quiet = false; this.lastHurt += dt; this.updateControlled(dt); }
    else this.updateAI(dt);
    // passive energy
    if (!this.down) { if (this.isKade) { if (this.energy > 30) this.energy = Math.max(30, this.energy - 1.2 * dt); else this.energy = Math.min(30, this.energy + 3 * dt); } else this.energy = Math.min(this.maxEnergy, this.energy + (4 + 1.5 * lvl('skein')) * dt); }
    // physics
    if (!this.onGround) { this.vel.y -= 26 * dt; this.coyote -= dt; }
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; this.pos.y += this.vel.y * dt;
    if (this.pos.y <= 0) {
      if (!this.onGround) { this.onGround = true; if (this.vel.y < -6) { G.audio.sfx('land'); fx.burst(_a.set(this.pos.x, 0.1, this.pos.z), 'dust', { count: 8, speed: 2.5, up: 0.4 }); } if (this.atk && this.atk.onLand) this.atk.onLand(this); }
      this.pos.y = 0; this.vel.y = 0;
    } else if (this.onGround && this.pos.y > 0.01) { this.onGround = false; this.coyote = 0.12; }
    W.resolve(this.pos, this.radius, !this.controlled);
    this.animate(dt);
    this.syncModel();
    this.updateTethers(dt);
    // glow
    if (this.isKade) {
      const c = this.energy / this.maxEnergy, pulse = this.overcharged ? 0.5 + Math.sin(this.t * 14) * 0.4 : 0;
      this.model.setCharge(G.story.threadCut ? 0 : c, this.state === 'guard' ? 1.2 : pulse);
      this.light.intensity = G.story.threadCut ? 0 : 1.5 + c * 9 + (this.state === 'guard' ? 10 : 0);
      if (this.overcharged && Math.random() < 0.25) fx.burst(this.handPos(Math.random() < 0.5 ? 'L' : 'R', _a), 'elec', { count: 1, speed: 2, life: 0.25, size: 0.1 });
    } else { this.model.setCharge(G.story.threadCut ? 0 : this.energy / this.maxEnergy * 0.5); this.light.intensity = 1.2; }
    this.light.position.set(this.pos.x + Math.sin(this.yaw) * 0.5, this.pos.y + 0.2, this.pos.z + Math.cos(this.yaw) * 0.5);
  }

  animate(dt) {
    const m = this.model; let pose, rate = 14;
    const sp = Math.hypot(this.vel.x, this.vel.z);
    switch (this.state) {
      case 'down': pose = P.down(this.H); rate = 9; break;
      case 'hurt': pose = P.hurt(); rate = 26; break;
      case 'dodge': pose = this.isKade ? P.dash() : P.twirl(Math.min(1, this.stateT / 0.42)); rate = 30; break;
      case 'guard': pose = this.isKade ? P.guard(this.t) : P.parry(Math.min(1, this.stateT / 0.2)); rate = 30; break;
      case 'attack': pose = this.atk.anim(Math.min(1, this.stateT / this.atk.dur), this); rate = 26; break;
      default:
        if (!this.onGround) pose = P.air(this.vel.y);
        else if (sp > 0.7) { this.runPh += dt * sp * 1.85; pose = P.run(this.runPh, Math.min(1, sp / this.speed)); if (Math.sin(this.runPh) * Math.sin(this.runPh - dt * sp * 1.85) < 0 && this.controlled) G.audio.sfx('step'); }
        else { pose = P.idle(this.t, G.game.inCombat); if (this.state === 'idle' && this.model.expr !== 'neutral' && this.stateT > 0.5) m.setExpression(G.game.inCombat ? 'determined' : 'neutral'); }
    }
    m.applyPose(pose, rate, dt); m.update(dt);
  }

  updateTethers(dt) {
    const camP = G.camera.position;
    let tipR = null, tipL = null, stiff = 26;
    const a = this.atk;
    if (this.state === 'attack' && a) {
      if (a.whip) {
        const t = tipLocal(a.whip, Math.min(1, this.stateT / a.dur), _b);
        if (t) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.tip.set(this.pos.x + t.x * c + t.z * s, this.pos.y + t.y, this.pos.z - t.x * s + t.z * c); if (a.whip.hand === 'L') tipL = this.tip; else tipR = this.tip; if (a.whip.both) tipL = this.tip; }
      } else if (this.hookPhase && this.hookLine) { tipR = this.hookLine; stiff = 60; }
    } else if (!this.isKade && this.hookTarget && this.hookTarget.alive && this.hookTarget.hooked > 0 && !this.down) { tipR = this.hookTarget.center(this.tip); stiff = 14; }
    this.handPos('R', _c);
    this.tethers.R.update(_c, tipR, dt, camP, stiff);
    if (this.tethers.L) { this.handPos('L', _d); this.tethers.L.update(_d, tipL, dt, camP, stiff); }
    if (this.isKade) { if ((tipR || tipL) && Math.random() < 0.5) fx.burst(tipR || tipL, 'elec', { count: 1, speed: 2.5, life: 0.25, size: 0.13 }); }
    else {
      const h = this.hook, T = this.tethers.R;
      if (tipR && T.active) { h.position.copy(T.pts[T.N - 1]); _a.copy(T.pts[T.N - 1]).sub(T.pts[T.N - 3]).normalize(); h.lookAt(_b.copy(h.position).add(_a)); }
      else { h.position.copy(_c); h.position.y -= 0.12; h.rotation.set(Math.PI / 2, this.yaw, 0, 'YXZ'); }
      h.visible = this.model.root.visible;
    }
  }
}

/* --------------------------------------------------------------- hit rules */
function onHeroHit(h, n, def) {
  if (!n) return;
  const g = G.game;
  if (!h.quiet) {
    fx.hitstop(def.stop || 0.04); fx.shake(def.shake || 0.1); g.combo += n; g.comboT = 2.6; g.addSync(1.6 * n);
  }
  if (h.isKade) h.gainEnergy((h.quiet ? 1 : 3) * n);
  else h.gainEnergy(1.5 * n);
}
// everything in a cone in front of the hero
function arcHit(h, def) {
  const g = G.game; let n = 0;
  const type = def.type || (h.isKade ? 'elec' : 'silk');
  for (const e of g.enemies) {
    if (!e.alive || e.state === 'spawn') continue;
    const d = U.dist2(h.pos, e.pos) - e.radius;
    if (d > def.range) continue;
    if (d > 1.0 && Math.abs(U.angDiff(h.yaw, U.yawTo(h.pos, e.pos))) > def.arc) continue;
    const dealt = e.takeDamage(h.dmgOut(def.dmg), type, h, { knock: def.knock, stun: def.stun, launch: def.launch, trip: def.trip, stagger: def.stagger || 1, quiet: h.quiet });
    if (dealt !== false) n++;
  }
  if (h.isKade && !h.quiet) for (const nd of W.level.nodes) { const d = U.dist2(h.pos, nd.pos); if (d < def.range + 0.5 && (d < 1.5 || Math.abs(U.angDiff(h.yaw, U.yawTo(h.pos, nd.pos))) < def.arc)) G.game.triggerNode(nd); }
  if (n) { G.audio.sfx(def.hitSfx || 'hit', h.quiet ? 0.4 : 1); if (def.chain && !h.quiet) miniChain(h, def.chain); }
  onHeroHit(h, n, def);
  return n;
}
function radialHit(h, center, def) {
  const g = G.game; let n = 0;
  for (const e of g.enemies) {
    if (!e.alive || e.state === 'spawn') continue;
    if (U.dist2(center, e.pos) - e.radius > def.range) continue;
    if (e.takeDamage(h.dmgOut(def.dmg), def.type || (h.isKade ? 'elec' : 'silk'), h, { knock: def.knock, from: center, stun: def.stun, launch: def.launch, stagger: def.stagger || 2 }) !== false) n++;
  }
  if (h.isKade) for (const nd of W.level.nodes) if (U.dist2(center, nd.pos) < def.range + 0.5) G.game.triggerNode(nd);
  onHeroHit(h, n, def);
  return n;
}
function miniChain(h, jumps) {
  const g = G.game; let from = h.atkTarget && h.atkTarget.alive ? h.atkTarget : null; if (!from) return;
  const seen = new Set([from]);
  for (let i = 0; i < jumps; i++) {
    let best = null, bd = 6.5;
    for (const e of g.enemies) { if (!e.alive || seen.has(e) || e.state === 'spawn') continue; const d = U.dist2(from.pos, e.pos); if (d < bd) { bd = d; best = e; } }
    if (!best) break;
    fx.lightning(from.center(V3()), best.center(V3()), { life: 0.18, width: 0.14 });
    best.takeDamage(h.dmgOut(7), 'elec', h, { stun: 0.3, noSpread: true }); seen.add(best); from = best;
  }
}
function slamFx(h, c, r, big) {
  fx.ring(c, { color: h.isKade ? 0x4fc0ff : 0xff5a6e, r0: 0.4, r1: r, life: 0.4 }); fx.ring(c, { color: 0xffffff, r0: 0.2, r1: r * 0.7, life: 0.25 });
  fx.burst(_a.set(c.x, 0.2, c.z), h.isKade ? 'elec' : 'silk', { count: big ? 50 : 34, speed: 9, up: 0.8 }); fx.burst(_a, 'dust', { count: 20, speed: 5, up: 0.5, size: 0.5, life: 0.8 });
  fx.flash(c, h.isKade ? 0x4fc0ff : 0xff5a6e, 60, 0.25); fx.shake(big ? 0.6 : 0.45); G.audio.sfx(h.isKade ? 'slam' : 'hitHeavy');
  const pd = W.puddleAt(c); if (pd && h.isKade) pd.hot = 1;
}

/* ------------------------------------------------------------------- moves */
const MOVES = { kade: {}, wren: {} };
const lightHit = fn => ({ t: 0.38, fn });
MOVES.kade.light = [
  { name: 'lashR', light: true, dur: 0.44, cancel: 0.6, lunge: 3.5, reach: 5, seek: 9, anim: ANIM.lashR, sfx: 'whip', whip: { hand: 'R', kind: 'h', a0: -1.9, a1: 1.7, u0: 0.2, u1: 0.5, reach: 5.2, h: 1.3 },
    hits: [{ t: 0.38, fn: h => arcHit(h, { range: 5.0, arc: 1.2, dmg: 12, stop: 0.045, shake: 0.12 }) }] },
  { name: 'lashL', light: true, dur: 0.44, cancel: 0.6, lunge: 3.5, reach: 5, seek: 9, anim: ANIM.lashL, sfx: 'whip', whip: { hand: 'L', kind: 'h', a0: 1.9, a1: -1.7, u0: 0.2, u1: 0.5, reach: 5.2, h: 1.3 },
    hits: [{ t: 0.38, fn: h => arcHit(h, { range: 5.0, arc: 1.2, dmg: 12, stop: 0.045, shake: 0.12 }) }] },
  { name: 'crack', light: true, dur: 0.62, cancel: 0.62, lunge: 3, reach: 6, seek: 10, anim: ANIM.crack, sfx: 'whip', whip: { hand: 'R', both: true, kind: 'v', a0: 2.3, a1: -0.12, u0: 0.26, u1: 0.46, reach: 6.2, h: 1.4 },
    hits: [{ t: 0.44, fn: h => { const n = arcHit(h, { range: 6.2, arc: 0.6, dmg: 22, stop: 0.09, shake: 0.3, knock: 7, stagger: 2, chain: 2, hitSfx: 'hitHeavy' }); if (n && !h.quiet) { G.audio.sfx('zap'); } const c = _a.set(h.pos.x + Math.sin(h.yaw) * 5.5, 0.1, h.pos.z + Math.cos(h.yaw) * 5.5); fx.burst(c, 'elec', { count: 16, speed: 6, up: 0.8 }); } }] }
];
MOVES.kade.heavy = { name: 'slam', dur: 0.78, cancel: 0.8, lunge: 2.5, reach: 3, seek: 7, anim: ANIM.slam, sfx: 'dodge',
  hits: [{ t: 0.5, fn: h => { const c = V3(h.pos.x + Math.sin(h.yaw) * 1.2, 0, h.pos.z + Math.cos(h.yaw) * 1.2); slamFx(h, c, 4.4); radialHit(h, c, { range: 4.3, dmg: 26, launch: 1.3, knock: 5, stop: 0.11, shake: 0 }); } }] };
MOVES.kade.air = { name: 'plunge', dur: 1.4, cancel: 1, hold: true, keepVel: true, anim: ANIM.plunge, sfx: 'dodge', start: h => { h.vel.y = -24; h.vel.x *= 0.3; h.vel.z *= 0.3; h.iframes = Math.max(h.iframes, 0.2); },
  onLand: h => { slamFx(h, h.pos, 4.9, true); radialHit(h, h.pos, { range: 4.8, dmg: 32, launch: 1.5, knock: 6, stop: 0.13, shake: 0 }); h.atk = MOVES.kade.recover; h.stateT = 0; } };
MOVES.kade.recover = { name: 'recover', dur: 0.3, cancel: 0.4, anim: () => P.kneel(1.87 * 0.6) };
MOVES.kade.sp1 = { name: 'chain', cost: 25, dur: 0.5, cancel: 0.7, lunge: 0, seek: 15, anim: ANIM.castR,
  hits: [{ t: 0.32, fn: h => chainLightning(h, 28, 3 + lvl('arc'), 0.9) }] };
MOVES.kade.sp2 = { name: 'pulse', cost: 30, dur: 0.62, cancel: 0.75, lunge: 0, seek: 0.1, anim: ANIM.pulse, sfx: 'absorb',
  hits: [{ t: 0.4, fn: h => arcPulse(h) }] };
MOVES.kade.aiShock = { name: 'aiShock', dur: 0.5, cancel: 1, seek: 12, anim: ANIM.castR, hits: [{ t: 0.32, fn: h => chainLightning(h, 22, 2, 1.2) }] };

function chainLightning(h, dmg, jumps, stun) {
  const g = G.game; let cur = h.atkTarget && h.atkTarget.alive ? h.atkTarget : g.pickTarget(h, 15);
  h.handPos('R', _a); const start = _a.clone();
  G.audio.sfx('chain', h.quiet ? 0.5 : 1); fx.flash(h.pos, 0x4fc0ff, 50, 0.2);
  if (!cur) { fx.lightning(start, V3(h.pos.x + Math.sin(h.yaw) * 9, 1.2, h.pos.z + Math.cos(h.yaw) * 9), { life: 0.22 }); return; }
  let from = start, n = 0; const seen = new Set();
  for (let i = 0; i <= jumps && cur; i++) {
    const to = cur.center(V3()); fx.lightning(from, to, { life: 0.3, width: i === 0 ? 0.3 : 0.2 });
    if (cur.takeDamage(h.dmgOut(dmg * Math.pow(0.8, i)), 'elec', h, { stun, stagger: 2, quiet: h.quiet }) !== false) n++;
    seen.add(cur); from = to;
    let best = null, bd = 8;
    for (const e of g.enemies) { if (!e.alive || seen.has(e) || e.state === 'spawn') continue; const d = U.dist2(cur.pos, e.pos); if (d < bd) { bd = d; best = e; } }
    cur = best;
  }
  for (const nd of W.level.nodes) for (const e of seen) if (!h.quiet && U.dist2(e.pos, nd.pos) < 2.5) g.triggerNode(nd);
  onHeroHit(h, n, { stop: 0.07, shake: 0.25 });
}
// Q: find something that will take a charge and dump it. If nothing is near, he is the something.
function arcPulse(h) {
  const g = G.game; let node = null, bd = 15;
  for (const nd of W.level.nodes) { if (nd.cool > 0) continue; const d = U.dist2(h.pos, nd.pos); if (d < bd) { bd = d; node = nd; } }
  if (node) { fx.lightning(h.chest(V3()), node.pos.clone(), { life: 0.3, width: 0.3 }); g.triggerNode(node, true); }
  const c = h.pos; slamFx(h, c, node ? 3.2 : 5.2); G.audio.sfx('zap');
  radialHit(h, c, { range: node ? 3 : 5, dmg: node ? 14 : 24, stun: 1.5, knock: 4, stop: 0.08, shake: 0 });
}

MOVES.wren.light = [
  { name: 'jab', light: true, dur: 0.38, cancel: 0.58, lunge: 2, reach: 7, seek: 11, anim: ANIM.jab, sfx: 'silk', whip: { hand: 'R', kind: 't', a0: 0, a1: 0, u0: 0.16, u1: 0.42, reach: 7.6, h: 1.15 },
    hits: [{ t: 0.36, fn: h => arcHit(h, { range: 7.6, arc: 0.3, dmg: 11, stop: 0.04, shake: 0.1, hitSfx: 'clank' }) }] },
  { name: 'sweep', light: true, dur: 0.44, cancel: 0.6, lunge: 3, reach: 5, seek: 9, anim: ANIM.sweep, sfx: 'silk', whip: { hand: 'R', kind: 'h', a0: -2.0, a1: 1.9, u0: 0.18, u1: 0.5, reach: 5.3, h: 1.1 },
    hits: [{ t: 0.38, fn: h => arcHit(h, { range: 5.3, arc: 1.35, dmg: 12, stop: 0.045, shake: 0.12 }) }] },
  { name: 'spin', light: true, dur: 0.6, cancel: 0.7, lunge: 3, reach: 4.4, seek: 8, anim: ANIM.spin, sfx: 'silkLow', whip: { hand: 'R', kind: 'h', a0: -1.6, a1: 1.6 + TAU, u0: 0.1, u1: 0.85, reach: 4.7, h: 1.05 },
    hits: [{ t: 0.3, fn: h => arcHit(h, { range: 4.7, arc: 3.2, dmg: 9, stop: 0.04, shake: 0.12 }) }, { t: 0.62, fn: h => arcHit(h, { range: 4.7, arc: 3.2, dmg: 11, stop: 0.07, shake: 0.2, knock: 6, stagger: 2, hitSfx: 'hitHeavy' }) }] }
];
// note: the spin's silk goes round with her, so tipLocal adds her hip spin implicitly via the wide angle sweep
MOVES.wren.heavy = { name: 'trip', dur: 0.66, cancel: 0.75, lunge: 3, reach: 5, seek: 8, anim: ANIM.trip, sfx: 'silkLow', whip: { hand: 'R', kind: 'h', a0: 2.0, a1: -2.0, u0: 0.28, u1: 0.56, reach: 5.8, h: 0.3 },
  hits: [{ t: 0.46, fn: h => { const n = arcHit(h, { range: 5.8, arc: 1.4, dmg: 16, trip: 1.8, stop: 0.09, shake: 0.25, stagger: 2, hitSfx: 'hitHeavy' }); if (n) fx.num(h.chest(_a), 'TRIPPED', 'note'); } }] };
MOVES.wren.air = { name: 'dive', dur: 1.4, cancel: 1, hold: true, keepVel: true, anim: ANIM.plunge, sfx: 'silk', start: h => { h.vel.y = -24; h.vel.x *= 0.4; h.vel.z *= 0.4; h.iframes = Math.max(h.iframes, 0.2); },
  onLand: h => { slamFx(h, h.pos, 3.4); radialHit(h, h.pos, { range: 3.3, dmg: 28, stun: 1.2, knock: 3, stop: 0.12, shake: 0 }); h.atk = MOVES.kade.recover; h.stateT = 0; } };
MOVES.wren.sp1 = { name: 'hook', cost: 20, dur: 0.8, cancel: 0.9, hold: true, lunge: 0, seek: 19, hookable: true, anim: ANIM.hook, sfx: 'silk',
  start: h => { h.hookPhase = 'wind'; h.hookLine = V3(); h.hookT = 0; },
  update: (h, dt) => hookUpdate(h, dt) };
MOVES.wren.sp2 = { name: 'stitch', cost: 35, dur: 0.7, cancel: 0.8, lunge: 0, seek: 13, anim: ANIM.stitch, sfx: 'silk',
  hits: [{ t: 0.45, fn: h => stitch(h, 3 + lvl('stitch'), 4 + lvl('skein')) }] };
MOVES.wren.aiBind = { name: 'aiBind', dur: 0.6, cancel: 1, seek: 12, anim: ANIM.stitch, hits: [{ t: 0.45, fn: h => stitch(h, 0, 2.6) }] };

/* Hook & Yank: throw, bite, pull. What it does depends on what it bit. */
function hookUpdate(h, dt) {
  const g = G.game, tgt = h.atkTarget && h.atkTarget.alive ? h.atkTarget : null;
  h.hookT += dt; h.handPos('R', _c);
  if (h.hookPhase === 'wind') {
    h.hookLine.copy(_c);
    if (h.hookT > 0.14) { h.hookPhase = 'fly'; h.hookT = 0; h.hookFrom = _c.clone(); G.audio.sfx('whip', 0.5); }
  } else if (h.hookPhase === 'fly') {
    const dest = tgt ? tgt.center(_d) : _d.set(h.pos.x + Math.sin(h.yaw) * 13, 1.2, h.pos.z + Math.cos(h.yaw) * 13);
    const dist = h.hookFrom.distanceTo(dest), dur = Math.max(0.07, dist / 85), k = Math.min(1, h.hookT / dur);
    h.hookLine.lerpVectors(h.hookFrom, dest, k);
    if (k >= 1) {
      if (!tgt) { h.hookPhase = 'miss'; h.hookT = 0; return; }
      h.hookPhase = 'yank'; h.hookT = 0; h.hookTarget = tgt;
      G.audio.sfx('hook'); fx.burst(dest, 'metal', { count: 14, speed: 5 }); fx.burst(dest, 'silk', { count: 10, speed: 3 }); fx.hitstop(0.07); fx.shake(0.2);
      const res = tgt.onHooked(h);          // 'pull' = it comes to her, 'zip' = she goes to it, 'rip' = something tears off
      h.hookRes = res; G.audio.sfx('yank');
      g.addSync(4); g.combo++; g.comboT = 2.6;
      if (res === 'zip') { h.iframes = 0.4; const a = Math.atan2(h.pos.x - tgt.pos.x, h.pos.z - tgt.pos.z); h.zipTo = V3(tgt.pos.x + Math.sin(a) * (tgt.radius + 1.6), 0, tgt.pos.z + Math.cos(a) * (tgt.radius + 1.6)); }
    }
  } else if (h.hookPhase === 'yank') {
    if (tgt) tgt.center(h.hookLine);
    if (h.hookRes === 'zip' && h.zipTo) { const k = Math.min(1, h.hookT / 0.22); h.pos.x = U.lerp(h.pos.x, h.zipTo.x, k * 0.5); h.pos.z = U.lerp(h.pos.z, h.zipTo.z, k * 0.5); if (Math.random() < 0.5) fx.burst(h.chest(_a), 'silk', { count: 1, speed: 1 }); }
    if (h.hookT > 0.3) { h.setState('idle'); }
  } else if (h.hookPhase === 'miss') {
    h.hookLine.lerp(_c, Math.min(1, h.hookT / 0.18));
    if (h.hookT > 0.18) h.setState('idle');
  }
}
/* Stitch: sew a handful of enemies to each other. They are rooted, slowly choked — and now one circuit. */
function stitch(h, extra, dur) {
  const g = G.game, first = h.atkTarget && h.atkTarget.alive ? h.atkTarget : g.pickTarget(h, 13);
  if (!first) { fx.num(h.chest(_a), 'NO TARGET', 'note'); h.energy = Math.min(h.maxEnergy, h.energy + (h.quiet ? 0 : 25)); return; }
  const group = [first];
  const rest = g.enemies.filter(e => e.alive && e !== first && e.state !== 'spawn' && e.type !== 'pylon' && U.dist2(e.pos, first.pos) < 7.5).sort((a, b) => U.dist2(a.pos, first.pos) - U.dist2(b.pos, first.pos));
  for (let i = 0; i < extra && i < rest.length; i++) group.push(rest[i]);
  const id = ++g.stitchSeq; let n = 0;
  G.audio.sfx('bind', h.quiet ? 0.5 : 1);
  let prev = h.handPos('R', V3());
  for (const e of group) {
    const c = e.center(V3()); fx.lightning(prev, c, { life: 0.3, color: 'red', jag: 0.12, width: 0.1 }); prev = c;
    if (e.takeDamage(h.dmgOut(8), 'silk', h, { bind: dur, stitch: group.length > 1 ? id : 0, quiet: h.quiet }) !== false) n++;
  }
  if (group.length > 1) g.stitches.push({ id, members: group, t: dur });
  if (!h.quiet) { fx.num(first.center(_a), group.length > 1 ? 'STITCHED ×' + group.length : 'BOUND', 'note'); onHeroHit(h, n, { stop: 0.06, shake: 0.15 }); }
}
G.MOVES = MOVES;

/* -------------------------------------------------------------------- pets */
class Pet {
  constructor(kind) {
    this.kind = kind; this.model = kind === 'fuse' ? M.buildFuse() : M.buildBobbin();
    this.pos = V3(); this.yaw = 0; this.t = 0; this.cd = 5; this.healCd = 10; this.mode = 'follow'; this.speedNow = 0; this.target = null;
    G.scene.add(this.model.root);
  }
  get owner() { return this.kind === 'fuse' ? G.kade : G.wren; }
  syncModel() { this.model.root.position.copy(this.pos); this.model.root.rotation.y = this.yaw; }
  cineAt(x, z, y, yaw) { if (this.kind === 'fuse') { yaw = y; y = 0; } this.pos.set(x, y, z); if (yaw !== undefined) this.yaw = yaw; this.syncModel(); }
  reset() { const o = this.owner; this.pos.set(o.pos.x + 0.8, this.kind === 'fuse' ? 0 : 1.8, o.pos.z + 0.8); this.mode = 'follow'; this.cd = 5; this.target = null; this.syncModel(); }
  moveTo(x, y, z, speed, dt) {
    const dx = x - this.pos.x, dy = y - this.pos.y, dz = z - this.pos.z, d = Math.hypot(dx, dy, dz);
    if (d < 0.05) { this.speedNow = 0; return d; }
    const s = Math.min(speed, d / dt); this.pos.x += dx / d * s * dt; this.pos.y += dy / d * s * dt; this.pos.z += dz / d * s * dt;
    if (Math.hypot(dx, dz) > 0.1) this.yaw = U.angDamp(this.yaw, Math.atan2(dx, dz), 12, dt);
    this.speedNow = s; return d;
  }
  update(dt, cine) {
    this.t += dt;
    const on = G.story[this.kind];
    if (!on) { this.model.root.visible = false; return; }
    if (cine) { this.model.update(dt, 0, this.t); this.syncModel(); return; }
    this.model.root.visible = true;
    const g = G.game, o = this.owner, act = G.active, cdMul = 1 - 0.18 * lvl('pets');
    this.cd -= dt; this.healCd -= dt;
    if (this.kind === 'fuse') {
      if (this.mode === 'follow') {
        const fx_ = o.pos.x - Math.sin(o.yaw) * 1.3 + Math.cos(o.yaw) * 0.8, fz = o.pos.z - Math.cos(o.yaw) * 1.3 - Math.sin(o.yaw) * 0.8;
        const d = Math.hypot(fx_ - this.pos.x, fz - this.pos.z);
        if (d > 0.5) this.moveTo(fx_, 0, fz, Math.min(11, 3 + d * 2.5), dt); else { this.speedNow = 0; }
        if (d > 30) this.pos.set(fx_, 0, fz);
        if (this.cd <= 0 && g.inCombat) { let best = null, bd = 15; for (const e of g.enemies) { if (!e.alive || e.state === 'spawn' || e.type === 'pylon' || e.stunned > 0.5) continue; const dd = U.dist2(act.pos, e.pos); if (dd < bd) { bd = dd; best = e; } } if (best) { this.mode = 'zap'; this.target = best; } }
        else if (g.pickups.length) { let best = null, bd = 30; for (const p of g.pickups) { if (p.claimed || p.t < 0.6) continue; const dd = U.dist2(this.pos, p.pos); if (dd < bd && U.dist2(act.pos, p.pos) > 3) { bd = dd; best = p; } } if (best) { this.mode = 'fetch'; this.target = best; best.claimed = true; } }
      } else if (this.mode === 'zap') {
        const e = this.target;
        if (!e || !e.alive) { this.mode = 'follow'; this.cd = 2; }
        else if (this.moveTo(e.pos.x, 0, e.pos.z, 14, dt) < e.radius + 0.7) {
          e.takeDamage(10, 'elec', null, { stun: e.type === 'boss' ? 0.9 : 2.3, stagger: 2, pet: true });
          G.audio.sfx('pet'); G.audio.sfx('zap', 0.7); fx.burst(e.center(_a), 'elec', { count: 26, speed: 6 }); fx.flash(this.pos, 0x4fc0ff, 30, 0.2); fx.num(e.center(_a), 'SHORT CIRCUIT', 'note');
          this.cd = 9 * cdMul; this.mode = 'follow'; if (U.chance(0.3)) G.story.bark('fuse');
        }
        if (Math.random() < 0.4) fx.burst(_a.set(this.pos.x, 0.2, this.pos.z), 'elec', { count: 1, speed: 1.5, life: 0.25 });
      } else if (this.mode === 'fetch') {
        const p = this.target;
        if (!p || p.dead) { this.mode = 'follow'; }
        else if (this.moveTo(p.pos.x, 0, p.pos.z, 13, dt) < 0.6) { g.collect(p, true); this.mode = 'follow'; }
      }
      this.pos.y = 0;
      this.model.light.intensity = this.mode === 'zap' ? 8 : (this.cd <= 0 ? 2.5 : 0.6);
      W.resolve(this.pos, 0.2, true);
    } else {
      if (this.mode === 'follow') {
        const bob = Math.sin(this.t * 1.3) * 0.25;
        const fx_ = o.pos.x + Math.cos(o.yaw) * -0.75 - Math.sin(o.yaw) * 0.3, fz = o.pos.z - Math.sin(o.yaw) * -0.75 - Math.cos(o.yaw) * 0.3;
        const d = Math.hypot(fx_ - this.pos.x, fz - this.pos.z);
        this.moveTo(fx_, o.pos.y + 1.95 + bob, fz, Math.min(11, 1 + d * 3), dt);
        if (d > 30) this.pos.set(fx_, 2, fz);
        // a cocoon of silk for whoever is hurting most
        if (this.healCd <= 0) { let low = null; for (const h of [G.kade, G.wren]) if (!h.down && h.hp < h.maxHp * 0.35 && (!low || h.hp < low.hp)) low = h; if (low) { this.mode = 'heal'; this.target = low; } }
        if (this.mode === 'follow' && this.cd <= 0 && g.inCombat) {
          let best = null, bn = 0;
          for (const e of g.enemies) { if (!e.alive || e.state === 'spawn' || e.type === 'pylon' || U.dist2(act.pos, e.pos) > 17) continue; let n = 1; for (const f of g.enemies) if (f !== e && f.alive && U.dist2(e.pos, f.pos) < 5) n++; if (n > bn) { bn = n; best = e; } }
          if (best) { this.mode = 'dust'; this.target = best; }
        }
      } else if (this.mode === 'dust') {
        const e = this.target;
        if (!e || !e.alive) { this.mode = 'follow'; this.cd = 2; }
        else if (this.moveTo(e.pos.x, 3.0, e.pos.z, 12, dt) < 0.8) {
          G.audio.sfx('moth'); fx.burst(this.pos, 'white', { count: 60, speed: 4, life: 1.2, gravity: 2.5, size: 0.14, radius: 2 });
          fx.ring(_a.set(e.pos.x, 0, e.pos.z), { color: 0xfff0d8, r0: 0.5, r1: 5, life: 0.7, opacity: 0.7 });
          for (const f of g.enemies) if (f.alive && U.dist2(e.pos, f.pos) < 5.2) { f.slowed = 6; f.marked = 6; }
          fx.num(e.center(_a), 'SILK DUST', 'note'); this.cd = 12 * cdMul; this.mode = 'follow'; if (U.chance(0.3)) G.story.bark('bobbin');
        }
      } else if (this.mode === 'heal') {
        const h = this.target;
        if (!h || h.down) this.mode = 'follow';
        else if (this.moveTo(h.pos.x, h.pos.y + 2.0, h.pos.z, 13, dt) < 0.7) { h.heal(24); G.audio.sfx('heal'); G.audio.sfx('moth', 0.5); this.healCd = 26 * cdMul; this.mode = 'follow'; }
      }
    }
    this.model.update(dt, this.speedNow, this.t); this.syncModel();
  }
}

/* ----------------------------------------------------------------- enemies */
const EN = {
  snip:    { hp: 62,  speed: 4.3, radius: 0.5,  scrap: [3, 5],  poise: 1 },
  spitter: { hp: 44,  speed: 3.4, radius: 0.55, scrap: [4, 6],  poise: 1 },
  bulwark: { hp: 230, speed: 2.4, radius: 0.95, scrap: [10, 14], poise: 3 },
  shearer: { hp: 84,  speed: 7.4, radius: 0.5,  scrap: [5, 8],  poise: 2 },
  pylon:   { hp: 70,  speed: 0,   radius: 0.9,  scrap: [0, 0],  poise: 9 }
};
G.EN = EN;
const BUILD = { snip: M.buildSnip, spitter: M.buildSpitter, bulwark: M.buildBulwark, shearer: M.buildShearer, pylon: M.buildPylon };

class Enemy {
  constructor(type, pos, model, def) {
    this.type = type; this.def = def || EN[type]; this.m = model || BUILD[type](); this.model = this.m;
    const diff = G.CFG.difficulty[G.save.data.settings.difficulty];
    this.maxHp = this.hp = this.def.hp * diff.hp; this.radius = this.def.radius; this.height = this.m.height;
    this.pos = pos.clone(); this.pos.y = 0; this.yaw = Math.random() * TAU; this.kx = 0; this.kz = 0;
    this.state = 'spawn'; this.stateT = 0; this.stateDur = 0.75; this.t = 0; this.seed = Math.random() * 10; this.speedNow = 0;
    this.stunned = 0; this.bound = 0; this.downT = 0; this.hooked = 0; this.shocked = 0; this.slowed = 0; this.marked = 0; this.flash = 0; this.stitchId = 0;
    this.atkCool = U.rand(0.4, 1.8); this.dead = false; this.deadT = 0; this.token = false; this.tele = null; this.strafe = U.chance(0.5) ? 1 : -1; this.noteT = 0;
    this.hasShield = type === 'bulwark'; this.capOff = false; this.grounded = false; this.pull = null; this.wraps = null;
    G.scene.add(this.m.root); this.m.root.position.copy(this.pos); this.m.root.scale.setScalar(0.01);
    fx.ring(this.pos, { color: 0xffb040, r0: 0.2, r1: this.radius * 2.6, life: 0.6 }); G.audio.sfx('spawn', 0.5);
  }
  get alive() { return !this.dead && this.hp > 0; }
  get helpless() { return this.stunned > 0 || this.bound > 0 || this.downT > 0; }
  center(out) { return out.set(this.pos.x, this.pos.y + (this.m.hover ? this.m.body.position.y : this.height * 0.55), this.pos.z); }
  setState(s, dur) { this.state = s; this.stateT = 0; this.stateDur = dur || 0; }
  note(text) { if (this.noteT <= 0) { fx.num(this.center(_a), text, 'note'); this.noteT = 0.9; } }
  releaseToken() { if (this.token) { const g = G.game, k = this.type === 'spitter' ? 'ranged' : 'melee'; g.tokens[k]--; this.token = false; } }
  getToken() { if (this.token) return true; const g = G.game, k = this.type === 'spitter' ? 'ranged' : 'melee'; if (g.tokens[k] < g.maxTokens) { g.tokens[k]++; this.token = true; return true; } return false; }
  interrupt() { if (this.state === 'windup' || this.state === 'attack') { fx.cancelTelegraph(this.tele); this.tele = null; this.releaseToken(); this.setState('recover', 0.5); this.atkCool = U.rand(0.6, 1.2); } }

  /* What the hook does when it bites this. */
  onHooked(h) {
    this.takeDamage(h.dmgOut(16), 'silk', h, { stagger: 3 });
    if (this.type === 'pylon') {
      if (!this.capOff) { this.capOff = true; this.flyOff(this.m.cap, h); G.audio.sfx('shieldOff'); fx.num(this.center(_a), 'CAP OFF', 'note'); G.story.bark('shieldOff'); }
      return 'rip';
    }
    if (this.type === 'bulwark') {
      if (this.hasShield) { this.hasShield = false; this.flyOff(this.m.shield, h); this.stunned = Math.max(this.stunned, 1.6); this.interrupt(); G.audio.sfx('shieldOff'); fx.num(this.center(_a), 'SHIELD TORN OFF', 'note'); fx.shake(0.4); if (U.chance(0.6)) G.story.bark('shieldOff'); return 'rip'; }
      this.hooked = 3; return 'zip';
    }
    if (!this.alive) return 'pull';
    // light things come to her
    const a = h.yaw; this.pull = { x: h.pos.x + Math.sin(a) * 1.9, z: h.pos.z + Math.cos(a) * 1.9, t: 0 };
    this.stunned = Math.max(this.stunned, 1.4); this.hooked = 3.2; this.interrupt();
    if (this.type === 'spitter') { this.grounded = true; this.stunned = Math.max(this.stunned, 2.6); }
    return 'pull';
  }
  // detach a part and throw it away (shield, cap)
  flyOff(part, h) {
    part.getWorldPosition(_a); const wp = _a.clone(); part.parent.remove(part); G.scene.add(part); part.position.copy(wp); part.rotation.set(0, this.yaw, 0);
    const a = U.yawTo(this.pos, h.pos) + U.rand(-0.6, 0.6);
    G.game.debris.push({ o: part, vx: Math.sin(a) * 7, vy: 7, vz: Math.cos(a) * 7, rx: U.rand(-6, 6), rz: U.rand(-6, 6), t: 0 });
  }

  /* All damage comes through here. Returns false if it did nothing at all. */
  takeDamage(amount, type, src, o) {
    o = o || {};
    if (!this.alive || this.state === 'spawn') return false;
    const g = G.game; let mult = 1, note = null;
    if (this.type === 'pylon') {
      if (!this.capOff) { this.note('CAPPED — HOOK IT'); fx.burst(this.center(_a), 'metal', { count: 5, speed: 3 }); return false; }
      if (type !== 'elec') { this.note('NEEDS CURRENT'); return false; }
    }
    if (this.hasShield && !this.helpless && !o.pierce && src && src.pos) {
      const front = Math.abs(U.angDiff(this.yaw, U.yawTo(this.pos, o.from || src.pos))) < 1.25;
      if (front) {
        if (type === 'elec') { this.note('INSULATED'); fx.burst(this.center(_a), 'white', { count: 8, speed: 4 }); if (!o.quiet) { G.audio.sfx('block', 0.7); if (U.chance(0.5)) G.story.bark('insulated'); } return false; }
        mult *= 0.3; note = 'SHIELD';
      }
    }
    if (type === 'elec' && this.bound > 0) { mult *= 2; note = 'LIVE WIRE'; }
    if (type === 'silk' && this.shocked > 0) { mult *= 1.5; }
    if (this.marked > 0) mult *= 1.25;
    if (this.downT > 0) mult *= 1.2;
    const dmg = amount * mult;
    this.hp -= dmg; this.flash = 0.1;
    // feedback
    const c = this.center(_a);
    if (!o.dot) {
      fx.burst(c, type === 'elec' ? 'elec' : (type === 'silk' ? 'silk' : 'metal'), { count: o.quiet ? 5 : 12, speed: 6 });
      if (!o.quiet) fx.burst(c, 'metal', { count: 4, speed: 5 });
      if (type === 'elec') fx.flash(c, 0x4fc0ff, 14, 0.12);
    }
    fx.num(c, Math.round(dmg), (type === 'elec' ? 'elec' : (type === 'silk' ? 'silk' : '')) + (mult >= 1.9 ? ' big' : ''));
    if (note && mult > 1) this.note(note);
    // status
    if (type === 'elec') this.shocked = Math.max(this.shocked, 0.6 + (o.stun || 0));
    if (o.stun) { const k = this.type === 'shearer' ? 1.8 : (this.type === 'bulwark' ? 0.6 : 1); this.stunned = Math.max(this.stunned, o.stun * k); this.interrupt(); }
    if (o.bind && this.type !== 'pylon') { this.bound = Math.max(this.bound, this.type === 'shearer' ? Math.min(o.bind, 1.1) : o.bind); this.stitchId = o.stitch || this.stitchId; this.interrupt(); }
    if ((o.launch || o.trip) && this.def.poise < 3 && this.type !== 'pylon') { this.downT = Math.max(this.downT, o.launch || o.trip); this.interrupt(); if (this.type === 'spitter') this.grounded = true; }
    else if ((o.stagger || 0) >= this.def.poise + (this.state === 'windup' && !o.pierce ? 1 : 0)) this.interrupt();   // a committed swing shrugs off light hits: dodge, guard, or hit harder
    if (o.knock && this.def.poise < 3) { const from = o.from || (src && src.pos); if (from) { const a = Math.atan2(this.pos.x - from.x, this.pos.z - from.z); this.kx += Math.sin(a) * o.knock; this.kz += Math.cos(a) * o.knock; } }
    // conduction: puddles and stitches carry current to everything they touch
    if (type === 'elec' && !o.noSpread) {
      const pd = W.puddleAt(this.pos);
      if (pd) { pd.hot = 1; for (const e of g.enemies) if (e !== this && e.alive && W.puddleAt(e.pos) === pd) { fx.lightning(this.center(V3()), e.center(V3()), { life: 0.16, width: 0.12 }); e.takeDamage(amount * 0.6, 'elec', src, { noSpread: true, stun: (o.stun || 0) * 0.6, quiet: true }); } }
    }
    if (this.stitchId && !o.noSpread && !o.dot) {
      for (const e of g.enemies) if (e !== this && e.alive && e.stitchId === this.stitchId && e.bound > 0) {
        if (type === 'elec') { fx.lightning(this.center(V3()), e.center(V3()), { life: 0.2, width: 0.16, color: 'mix' }); e.takeDamage(amount, 'elec', src, { noSpread: true, stun: o.stun, quiet: true }); }
        else e.takeDamage(amount * 0.4, type, src, { noSpread: true, quiet: true });
      }
    }
    if (this.hp <= 0) this.die(src, o);
    return dmg;
  }
  die(src, o) {
    const g = G.game; this.dead = true; this.deadT = 0; this.releaseToken(); fx.cancelTelegraph(this.tele);
    const c = this.center(_a);
    fx.burst(c, 'metal', { count: 30, speed: 9 }); fx.burst(c, 'amber', { count: 22, speed: 6 }); fx.flash(c, 0xffb040, 50, 0.25);
    G.audio.sfx('die'); fx.shake(0.18);
    if (this.type !== 'pylon') {
      const n = U.randInt(this.def.scrap[0], this.def.scrap[1]);
      for (let i = 0; i < Math.min(5, Math.ceil(n / 2)); i++) g.dropPickup('scrap', this.pos, Math.ceil(n / Math.min(5, Math.ceil(n / 2))));
      if (U.chance(0.14)) g.dropPickup('heal', this.pos, 16); if (U.chance(0.12)) g.dropPickup('cell', this.pos, 25);
    }
    g.onKill(this, src);
  }

  update(dt) {
    this.t += dt; this.stateT += dt; this.noteT -= dt;
    const m = this.m, g = G.game;
    if (this.dead) {
      this.deadT += dt; const k = 1 - Math.min(1, this.deadT / 0.4);
      m.root.scale.setScalar(Math.max(0.01, k)); m.root.rotation.z += dt * 6; m.root.position.y -= dt * 0.6;
      return this.deadT > 0.4;
    }
    // flash white when hit
    if (this.flash > 0) { this.flash -= dt; const v = this.flash > 0 ? 0.75 : 0; for (const fm of m.flashMats) fm.emissiveIntensity = v; }
    if (this.state === 'spawn') {
      const k = Math.min(1, this.stateT / this.stateDur); m.root.scale.setScalar(U.easeOut(k)); m.root.position.set(this.pos.x, (1 - k) * 2.5, this.pos.z);
      this.yaw = U.yawTo(this.pos, G.active.pos); m.root.rotation.y = this.yaw;
      if (k >= 1) { this.setState('chase'); m.root.scale.setScalar(1); }
      return false;
    }
    // timers
    const wasBound = this.bound > 0;
    this.stunned -= dt; this.downT -= dt; this.hooked -= dt; this.shocked -= dt; this.slowed -= dt; this.marked -= dt;
    if (this.bound > 0) { this.bound -= dt; this._dot = (this._dot || 0) + dt; if (this._dot > 0.5) { this._dot = 0; this.takeDamage(3, 'silk', null, { dot: true, noSpread: true }); if (!this.alive) return false; } }
    if (wasBound && this.bound <= 0) { this.stitchId = 0; if (this.type === 'shearer') { fx.burst(this.center(_a), 'silk', { count: 14, speed: 5 }); this.note('CUT FREE'); } }
    this.setWraps(this.bound > 0);
    if (this.grounded && this.stunned <= 0 && this.downT <= 0) this.grounded = false;
    this.speedNow = 0;
    const hero = G.active, d = U.dist2(this.pos, hero.pos);
    if (this.pull) {
      this.pull.t += dt; const k = Math.min(1, this.pull.t / 0.2);
      this.pos.x = U.lerp(this.pos.x, this.pull.x, k * 0.6); this.pos.z = U.lerp(this.pos.z, this.pull.z, k * 0.6);
      if (k >= 1) this.pull = null;
    } else if (this.helpless) {
      this.releaseToken();
      if (this.stunned > 0 && Math.random() < 0.3) fx.burst(this.center(_a), 'elec', { count: 1, speed: 2.5, life: 0.25, size: 0.12 });
    } else if (!G.game.frozen) this.ai(dt, hero, d);
    // knockback and crowding
    this.pos.x += this.kx * dt; this.pos.z += this.kz * dt; this.kx = U.damp(this.kx, 0, 7, dt); this.kz = U.damp(this.kz, 0, 7, dt);
    if (this.def.speed > 0) {
      for (const e of g.enemies) { if (e === this || !e.alive) continue; const dx = this.pos.x - e.pos.x, dz = this.pos.z - e.pos.z, dd = Math.hypot(dx, dz), mn = this.radius + e.radius; if (dd < mn && dd > 0.001) { const p = (mn - dd) * (e.def.speed > 0 ? 0.5 : 1); this.pos.x += dx / dd * p; this.pos.z += dz / dd * p; } }
      for (const h of [G.kade, G.wren]) { const dx = this.pos.x - h.pos.x, dz = this.pos.z - h.pos.z, dd = Math.hypot(dx, dz), mn = this.radius + h.radius; if (dd < mn && dd > 0.001 && this.state !== 'attack') { this.pos.x += dx / dd * (mn - dd); this.pos.z += dz / dd * (mn - dd); } }
      W.resolve(this.pos, this.radius);
    }
    // show it
    m.root.position.copy(this.pos); m.root.rotation.y = this.yaw;
    const lie = this.downT > 0 && !m.hover ? 1 : 0;
    m.root.rotation.x = U.damp(m.root.rotation.x, lie * -1.35, 14, dt); if (lie) m.root.position.y = 0.25;
    m.anim(this, dt);
    return false;
  }
  setWraps(on) {
    if (on && !this.wraps) {
      this.wraps = new THREE.Group();
      const mt = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.2, 0.3) });
      for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(this.radius * 0.95, 0.025, 5, 18), mt); r.rotation.x = Math.PI / 2 + (i - 1) * 0.35; r.position.y = this.height * (0.3 + i * 0.18); this.wraps.add(r); }
      this.m.root.add(this.wraps);
    } else if (!on && this.wraps) { this.m.root.remove(this.wraps); this.wraps.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.wraps = null; }
    if (this.wraps) this.wraps.rotation.y += 0.05;
  }
  moveToward(x, z, speed, dt, face) {
    const dx = x - this.pos.x, dz = z - this.pos.z, d = Math.hypot(dx, dz); if (d < 0.05) return;
    const s = speed * (this.slowed > 0 ? 0.5 : 1); this.pos.x += dx / d * s * dt; this.pos.z += dz / d * s * dt; this.speedNow = s;
    if (face !== false) this.yaw = U.angDamp(this.yaw, Math.atan2(dx, dz), 8, dt);
  }
  ai(dt, hero, d) { AI[this.type](this, dt, hero, d); }
  dispose() { G.scene.remove(this.m.root); this.m.root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); fx.cancelTelegraph(this.tele); }
}
G.Enemy = Enemy;

function heroInFront(e, hero, reach, arc) { return U.dist2(e.pos, hero.pos) < reach + hero.radius && Math.abs(U.angDiff(e.yaw, U.yawTo(e.pos, hero.pos))) < arc; }
const AI = {
  snip(e, dt, hero, d) {
    const toHero = U.yawTo(e.pos, hero.pos); e.atkCool -= dt;
    if (e.state === 'chase') {
      if (d > 2.3) {
        if (d < 6.5 && !e.token && G.game.tokens.melee >= G.game.maxTokens) {   // no slot: circle and wait, don't queue up in a line
          const a = Math.atan2(e.pos.x - hero.pos.x, e.pos.z - hero.pos.z) + e.strafe * 0.7 * dt * 2;
          e.moveToward(hero.pos.x + Math.sin(a) * 4.8, hero.pos.z + Math.cos(a) * 4.8, e.def.speed * 0.6, dt, false); e.yaw = U.angDamp(e.yaw, toHero, 8, dt);
        } else e.moveToward(hero.pos.x, hero.pos.z, e.def.speed, dt);
      } else { e.yaw = U.angDamp(e.yaw, toHero, 8, dt); if (e.atkCool <= 0 && e.getToken()) { e.setState('windup', 0.52); G.audio.sfx('tele', 0.7); e.m.mats.eye.emissiveIntensity = 8; } }
    } else if (e.state === 'windup') {
      e.yaw = U.angDamp(e.yaw, toHero, 5, dt);
      if (e.stateT >= e.stateDur) { e.setState('attack', 0.22); e.hit = false; e.m.mats.eye.emissiveIntensity = 2; }
    } else if (e.state === 'attack') {
      const s = 13 * (e.slowed > 0 ? 0.6 : 1); e.pos.x += Math.sin(e.yaw) * s * dt; e.pos.z += Math.cos(e.yaw) * s * dt; e.speedNow = s;
      if (!e.hit && heroInFront(e, hero, 1.5, 1.1)) { e.hit = true; hero.takeHit(10, e.pos, { kind: 'melee', attacker: e }); G.audio.sfx('clank', 0.6); }
      if (e.stateT >= e.stateDur) { e.setState('recover', 0.75); }
    } else if (e.state === 'recover') {
      if (e.stateT >= e.stateDur) { e.releaseToken(); e.atkCool = U.rand(0.9, 1.8); e.setState('chase'); }
    }
  },
  spitter(e, dt, hero, d) {
    const toHero = U.yawTo(e.pos, hero.pos); e.atkCool -= dt; e.yaw = U.angDamp(e.yaw, toHero, 6, dt);
    if (e.state === 'chase') {
      let a = Math.atan2(e.pos.x - hero.pos.x, e.pos.z - hero.pos.z); a += e.strafe * dt * 0.35;
      const want = U.clamp(d, 8.5, 12);
      e.moveToward(hero.pos.x + Math.sin(a) * want, hero.pos.z + Math.cos(a) * want, e.def.speed, dt, false);
      if (U.chance(dt * 0.3)) e.strafe *= -1;
      if (e.atkCool <= 0 && d < 17 && e.getToken()) { e.setState('windup', 0.7); G.audio.sfx('tele', 0.5); }
    } else if (e.state === 'windup') {
      if (e.stateT >= e.stateDur) {
        const from = e.center(V3()); from.x += Math.sin(e.yaw) * 0.4; from.z += Math.cos(e.yaw) * 0.4;
        const to = hero.chest(V3()); to.x += hero.vel.x * 0.25; to.z += hero.vel.z * 0.25;
        G.game.shoot(from, to.sub(from).normalize().multiplyScalar(12.5), 9, e); G.audio.sfx('bolt');
        e.setState('recover', 0.4);
      }
    } else if (e.state === 'recover') { if (e.stateT >= e.stateDur) { e.releaseToken(); e.atkCool = U.rand(2.2, 3.6); e.setState('chase'); } }
  },
  bulwark(e, dt, hero, d) {
    const toHero = U.yawTo(e.pos, hero.pos); e.atkCool -= dt;
    const turn = dt * 1.7 * (e.slowed > 0 ? 0.6 : 1);
    if (e.state === 'chase' || e.state === 'windup') { const df = U.angDiff(e.yaw, toHero); e.yaw += U.clamp(df, -turn, turn) * (e.state === 'windup' ? 0.4 : 1); }
    if (e.state === 'chase') {
      if (d > 3.2) e.moveToward(e.pos.x + Math.sin(e.yaw), e.pos.z + Math.cos(e.yaw), e.def.speed, dt, false);
      else if (e.atkCool <= 0 && e.getToken()) {
        if (d < 2.6 && heroInFront(e, hero, 2.6, 0.9) && U.chance(0.5)) { e.atkKind = 'bash'; e.setState('windup', 0.5); G.audio.sfx('tele', 0.7); }
        else { e.atkKind = 'slam'; e.setState('windup', 0.95); G.audio.sfx('teleBig'); e.slamAt = V3(e.pos.x + Math.sin(e.yaw) * 1.9, 0, e.pos.z + Math.cos(e.yaw) * 1.9); e.tele = fx.telegraph(e.slamAt, 3.7, 0.95); }
      }
    } else if (e.state === 'windup') {
      if (e.stateT >= e.stateDur) {
        e.setState('attack', 0.3); e.tele = null;
        if (e.atkKind === 'slam') {
          fx.ring(e.slamAt, { color: 0xffb040, r0: 0.5, r1: 3.9, life: 0.4 }); fx.burst(_a.copy(e.slamAt).setY(0.2), 'amber', { count: 30, speed: 8, up: 0.8 }); fx.burst(_a, 'dust', { count: 18, speed: 5, up: 0.5, size: 0.5, life: 0.8 }); fx.shake(0.5); G.audio.sfx('slam', 0.9);
          if (U.dist2(e.slamAt, hero.pos) < 3.7 + hero.radius && hero.pos.y < 1.6) hero.takeHit(22, e.slamAt, { kind: 'aoe', attacker: e, knock: 9 });
        } else { G.audio.sfx('hitHeavy', 0.8); if (heroInFront(e, hero, 2.9, 1.0)) hero.takeHit(14, e.pos, { kind: 'melee', attacker: e, knock: 13 }); }
      }
    } else if (e.state === 'attack') { if (e.atkKind === 'bash') { e.pos.x += Math.sin(e.yaw) * 6 * dt; e.pos.z += Math.cos(e.yaw) * 6 * dt; } if (e.stateT >= e.stateDur) e.setState('recover', 1.15); }
    else if (e.state === 'recover') { if (e.stateT >= e.stateDur) { e.releaseToken(); e.atkCool = U.rand(1.0, 2.0); e.setState('chase'); } }
  },
  shearer(e, dt, hero, d) {
    const toHero = U.yawTo(e.pos, hero.pos); e.atkCool -= dt;
    if (e.state === 'chase') {
      const a = Math.atan2(e.pos.x - hero.pos.x, e.pos.z - hero.pos.z) + e.strafe * dt * 6;
      e.moveToward(hero.pos.x + Math.sin(a) * 7, hero.pos.z + Math.cos(a) * 7, e.def.speed, dt);
      if (U.chance(dt * 0.25)) e.strafe *= -1;
      if (e.atkCool <= 0 && d < 11 && e.getToken()) { e.setState('windup', 0.46); G.audio.sfx('tele'); e.m.mats.eye.emissiveIntensity = 9; e.tele = fx.telegraph(e.pos, 1.1, 0.46, e.pos); }
    } else if (e.state === 'windup') {
      e.yaw = U.angDamp(e.yaw, toHero, 12, dt);
      if (e.stateT >= e.stateDur) { e.setState('attack', 0.36); e.hit = false; e.tele = null; e.m.mats.eye.emissiveIntensity = 2; G.audio.sfx('dodge', 0.8); }
    } else if (e.state === 'attack') {
      const s = 23 * (e.slowed > 0 ? 0.6 : 1); e.pos.x += Math.sin(e.yaw) * s * dt; e.pos.z += Math.cos(e.yaw) * s * dt; e.speedNow = s;
      if (Math.random() < 0.6) fx.burst(e.center(_a), 'amber', { count: 1, speed: 1, life: 0.2 });
      if (!e.hit && U.dist2(e.pos, hero.pos) < 1.5 && hero.pos.y < 1.4) { e.hit = true; hero.takeHit(14, e.pos, { kind: 'melee', attacker: e, knock: 8 }); G.audio.sfx('clank', 0.8); }
      if (e.stateT >= e.stateDur) e.setState('recover', 0.95);
    } else if (e.state === 'recover') { if (e.stateT >= e.stateDur) { e.releaseToken(); e.atkCool = U.rand(1.2, 2.4); e.setState('chase'); } }
  },
  pylon() {}
};

/* -------------------------------------------------------------------- game */
const g = G.game = {
  enemies: [], projectiles: [], pickups: [], stitches: [], debris: [], tokens: { melee: 0, ranged: 0 }, maxTokens: 2,
  sync: 0, combo: 0, comboT: 0, swapCool: 0, ult: null, inCombat: false, frozen: false, lock: null, soft: null, severT: 0, stitchSeq: 0,
  stats: { kills: 0, liveWires: 0, ults: 0, downs: 0, time: 0 },

  init() {
    G.kade = new Hero('kade'); G.wren = new Hero('wren');
    G.kade.moves = MOVES.kade; G.wren.moves = MOVES.wren;
    G.vale = new Actor(M.buildVale()); G.vale.model.root.visible = false;
    G.fuse = new Pet('fuse'); G.bobbin = new Pet('bobbin');
    G.active = G.kade; G.partner = G.wren; G.kade.controlled = true;
    this.thread = new fx.Ribbon(20, [1.5, 0.08, 0.16], { opacity: 0.4 }); this.threadCore = new fx.Ribbon(20, [0.5, 1.4, 3], { opacity: 0, order: 9 });
    this.threadPts = []; for (let i = 0; i < 20; i++) this.threadPts.push(V3());
    this.stitchRibbons = []; for (let i = 0; i < 10; i++) this.stitchRibbons.push(new fx.Ribbon(2, [2.6, 0.2, 0.3], { opacity: 0.9 }));
    // pooled projectile and pickup meshes
    const boltGeo = new THREE.SphereGeometry(0.2, 10, 8), boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.1, 0.9) });
    this.boltPool = []; for (let i = 0; i < 24; i++) { const m = new THREE.Mesh(boltGeo, boltMat); m.visible = false; G.scene.add(m); this.boltPool.push(m); }
    this.pickGeo = { scrap: new THREE.OctahedronGeometry(0.13, 0), heal: new THREE.TorusGeometry(0.13, 0.07, 6, 12), cell: new THREE.BoxGeometry(0.16, 0.26, 0.16) };
    this.pickMat = { scrap: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.5, 0.4) }), heal: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.3, 0.4) }), cell: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.4, 3) }) };
  },

  // wipe the battlefield (between levels, on retry)
  clear() {
    for (const e of this.enemies) e.dispose(); this.enemies = [];
    for (const p of this.projectiles) p.mesh.visible = false; this.projectiles = [];
    for (const p of this.pickups) G.scene.remove(p.mesh); this.pickups = [];
    for (const d of this.debris) { if (d.o.parent) d.o.parent.remove(d.o); } this.debris = [];
    this.stitches = []; for (const r of this.stitchRibbons) r.hide();
    this.tokens.melee = this.tokens.ranged = 0; this.combo = 0; this.ult = null; this.frozen = false; this.lock = null; this.soft = null; this.severT = 0; this.inCombat = false; this.swapCool = 0;
    this.maxTokens = G.CFG.difficulty[G.save.data.settings.difficulty].tokens;
    fx.reset(); G.story.clearBarks();
  },
  setActive(h) { G.active = h; G.partner = h === G.kade ? G.wren : G.kade; G.active.controlled = true; G.partner.controlled = false; },

  spawn(type, pos) { const e = new Enemy(type, pos); this.enemies.push(e); return e; },
  addSync(n) { if (!G.story.sync || this.ult) return; this.sync = Math.min(100, this.sync + n * (1 + 0.25 * lvl('knot'))); },

  // Who would an attack go for? The locked target, else the best thing roughly ahead of the stick / the hero.
  pickTarget(h, range, hookable) {
    if (h.controlled && this.lock && this.lock.alive && U.dist2(h.pos, this.lock.pos) < range * 1.5) return this.lock;
    let best = null, bs = 1e9;
    const aim = h.controlled && (G.input.move.x || G.input.move.y) ? h.wishYaw : h.yaw;
    for (const e of this.enemies) {
      if (!e.alive || e.state === 'spawn') continue;
      if (e.type === 'pylon' && !hookable && !e.capOff) continue;
      const d = U.dist2(h.pos, e.pos) - e.radius; if (d > range) continue;
      const ang = Math.abs(U.angDiff(aim, U.yawTo(h.pos, e.pos)));
      if (d > 3 && ang > 1.75) continue;
      let s = d + ang * 3.2;
      if (hookable && e.type === 'pylon' && !e.capOff) s -= 4; if (hookable && e.hasShield) s -= 2.5;
      if (s < bs) { bs = s; best = e; }
    }
    return best;
  },

  shoot(from, vel, dmg, shooter) {
    let mesh = null; for (const m of this.boltPool) if (!m.visible) { mesh = m; break; } if (!mesh) return;
    mesh.visible = true; mesh.position.copy(from); mesh.scale.setScalar(1);
    this.projectiles.push({ pos: from.clone(), vel: vel.clone(), dmg, shooter, mesh, life: 5, hero: false });
  },
  dropPickup(kind, pos, value) {
    const mesh = new THREE.Mesh(this.pickGeo[kind], this.pickMat[kind]); G.scene.add(mesh);
    const a = Math.random() * TAU, s = U.rand(1.5, 4);
    this.pickups.push({ kind, value, mesh, pos: V3(pos.x, 0.9, pos.z), vel: V3(Math.sin(a) * s, U.rand(4, 7), Math.cos(a) * s), t: 0, dead: false, claimed: false });
  },
  collect(p, byPet) {
    if (p.dead) return; p.dead = true; G.scene.remove(p.mesh);
    const h = G.active;
    if (p.kind === 'scrap') { G.save.data.scrap += p.value; G.audio.sfx('pickup', 0.5); G.ui.scrapBump(); }
    else if (p.kind === 'heal') { const t = (!G.partner.down && G.partner.hp / G.partner.maxHp < h.hp / h.maxHp) ? G.partner : h; t.heal(p.value); G.audio.sfx('heal'); }
    else { h.gainEnergy(p.value); G.audio.sfx('pickup'); fx.burst(h.chest(_a), 'elec', { count: 10, speed: 3 }); }
    fx.burst(p.pos, p.kind === 'scrap' ? 'amber' : (p.kind === 'heal' ? 'silk' : 'elec'), { count: 6, speed: 2 });
  },

  /* Kade jump-starts a cabinet / motor / generator and it dumps its charge into everything nearby. */
  triggerNode(nd, forced) {
    if (nd.cool > 0) return; nd.cool = 7; nd.hot = 1;
    const c = nd.pos; G.audio.sfx('chain'); G.audio.sfx('slam', 0.6); fx.shake(0.35); fx.flash(c, 0x4fc0ff, 120, 0.35);
    fx.ring(_a.set(c.x, 0, c.z), { color: 0x4fc0ff, r0: 0.5, r1: nd.radius, life: 0.5 }); fx.burst(c, 'elec', { count: 50, speed: 10 });
    let n = 0;
    for (const e of this.enemies) if (e.alive && e.state !== 'spawn' && U.dist2(c, e.pos) < nd.radius + e.radius) { fx.lightning(c.clone(), e.center(V3()), { life: 0.35, width: 0.24 }); if (e.takeDamage(G.kade.dmgOut(34), 'elec', G.kade, { stun: 2.0, from: c, knock: 3, stagger: 3, pierce: true }) !== false) n++; }
    if (n) { this.addSync(3 * n); fx.hitstop(0.08); if (U.chance(0.4)) G.story.bark('node'); }
    fx.num(c, 'JUMP-STARTED', 'note');
  },

  /* ---- tag team ---- */
  canSwap() { return this.swapCool <= 0 && this.severT <= 0 && !G.story.threadCut && !G.partner.down && !this.ult && G.active.state !== 'down'; },
  swap(forced) {
    const from = G.active, to = G.partner;
    if (!forced && !this.canSwap()) { G.audio.sfx('uiNo'); return; }
    if (from.state === 'attack' || from.state === 'guard' || from.state === 'dodge') from.setState('idle');
    this.setActive(to); this.swapCool = 0.9; to.iframes = Math.max(to.iframes, 0.5); this.lock = null;
    if (to.state === 'attack') to.setState('idle');
    if (U.dist2(from.pos, to.pos) > 8 && !from.down) { const a = from.yaw + Math.PI / 2; to.pos.set(from.pos.x + Math.sin(a) * 1.8, 0, from.pos.z + Math.cos(a) * 1.8); W.resolve(to.pos, to.radius); }
    to.yaw = from.yaw;
    G.audio.sfx('swap'); G.story.threadGlow = 1; G.ui.flashAbility('swap');
    fx.ring(to.pos, { color: to.isKade ? 0x4fc0ff : 0xff5a6e, r0: 0.3, r1: 3.4, life: 0.35 }); fx.burst(to.chest(_a), to.isKade ? 'elec' : 'silk', { count: 24, speed: 6 });
    for (const e of this.enemies) if (e.alive && e.state !== 'spawn' && U.dist2(to.pos, e.pos) < 3.2 + e.radius) e.takeDamage(to.dmgOut(6), to.isKade ? 'elec' : 'silk', to, { knock: 7, stagger: 1, from: to.pos });
    if (forced) return;
    // the tag combos
    if (to.isKade) {
      const list = this.enemies.filter(e => e.alive && (e.hooked > 0 || e.bound > 0) && U.dist2(to.pos, e.pos) < 18).slice(0, 6);
      if (list.length) this.liveWire(from, to, list); else if (U.chance(0.35)) G.story.bark('swapKade');
    } else {
      const list = this.enemies.filter(e => e.alive && e.stunned > 0 && e.shocked > 0 && e.type !== 'pylon' && U.dist2(to.pos, e.pos) < 15).slice(0, 5);
      if (list.length) this.pincushion(to, list); else if (U.chance(0.35)) G.story.bark('swapWren');
    }
  },
  // She set the line; he sends the current down it.
  liveWire(wren, kade, list) {
    G.ui.banner('Live Wire', '', 'combo', 1.2); G.audio.sfx('combo'); G.audio.sfx('chain'); fx.hitstop(0.13); fx.shake(0.55); fx.screenFlash('#bfe6ff', 0.3, 0.35);
    const wh = wren.handPos('R', V3()), kh = kade.handPos('R', V3());
    fx.lightning(kh, wh, { life: 0.45, width: 0.3, color: 'mix' });
    for (const e of list) { const c = e.center(V3()); fx.lightning(wh, c, { life: 0.45, width: 0.32, color: 'mix' }); fx.lightning(wh, c, { life: 0.45, width: 0.1, color: 'red', jag: 0.1 }); e.takeDamage(kade.dmgOut(45), 'elec', kade, { stun: 1.6, stagger: 3, pierce: true }); e.hooked = 0; }
    this.addSync(22); this.combo += list.length; this.comboT = 2.6; this.stats.liveWires++;
    G.story.bark('liveWire'); G.main.onCombo('liveWire');
  },
  // He stunned them; she pins them where they stand.
  pincushion(wren, list) {
    G.ui.banner('Pincushion', '', 'combo', 1.2); G.audio.sfx('combo'); G.audio.sfx('hook'); fx.hitstop(0.12); fx.shake(0.45);
    const wh = wren.handPos('R', V3());
    for (const e of list) { const c = e.center(V3()); fx.lightning(wh, c, { life: 0.35, width: 0.12, color: 'red', jag: 0.06 }); fx.burst(c, 'silk', { count: 20, speed: 7 }); e.takeDamage(wren.dmgOut(34), 'silk', wren, { trip: 1.4, stagger: 3, pierce: true }); }
    this.addSync(22); this.combo += list.length; this.comboT = 2.6; this.stats.liveWires++;
    G.story.bark('pincushion'); G.main.onCombo('pincushion');
  },

  /* The ultimate: she weaves the whole fight into one circuit, he closes it. */
  startUlt() {
    if (this.sync < 100 || !G.story.sync || this.ult || this.severT > 0 || G.partner.down) { G.audio.sfx('uiNo'); return; }
    const targets = this.enemies.filter(e => e.alive && e.state !== 'spawn' && U.dist2(G.active.pos, e.pos) < 22);
    this.ult = { t: 0, targets, fired: false, tick: 0, linked: 0 }; this.frozen = true; this.stats.ults++;
    for (const h of [G.kade, G.wren]) { if (h.state !== 'down') h.setState('idle'); h.vel.set(0, 0, 0); }
    // bring them together
    const a = G.active, p = G.partner; if (U.dist2(a.pos, p.pos) > 5) { p.pos.set(a.pos.x + Math.cos(a.yaw) * 1.8, 0, a.pos.z - Math.sin(a.yaw) * 1.8); W.resolve(p.pos, p.radius); }
    G.ui.banner('Red Thread', G.story.knot ? 'tied twice, holds forever' : 'his current, her silk', 'combo', 2.2);
    G.audio.sfx('ultStart'); G.story.bark('ult', true); fx.slowmo(0.5, 1.0); G.ui.flashAbility('ult');
    for (const p of this.projectiles) p.mesh.visible = false; this.projectiles = [];
  },
  updateUlt(dt) {
    const u = this.ult; u.t += dt; u.tick -= dt;
    const w = G.wren, k = G.kade;
    w.atkTarget = null;
    const wh = w.handPos('R', V3()), kh = k.handPos('R', V3());
    u.linked = Math.min(u.targets.length, Math.floor(u.t / 0.75 * u.targets.length + 0.999));
    G.story.threadGlow = 1;
    if (u.tick <= 0) {
      u.tick = 0.07;
      let prev = wh;
      for (let i = 0; i < u.linked; i++) { const e = u.targets[i]; if (!e.alive) continue; const c = e.center(V3()); fx.lightning(prev, c, { life: 0.1, color: 'red', jag: 0.08, width: 0.12 }); if (i >= u.linked - 1 && u.t < 0.8) { fx.burst(c, 'silk', { count: 6, speed: 3 }); G.audio.sfx('silk', 0.4); } prev = c; }
      fx.lightning(kh, wh, { life: 0.1, color: u.fired ? 'mix' : 'red', jag: 0.1, width: 0.12 });
    }
    if (!u.fired && u.t >= 1.05) {
      u.fired = true; const mul = G.story.knot ? 1.5 : 1;
      G.audio.sfx('thunder'); G.audio.sfx('chain'); fx.screenFlash('#ffffff', 0.85, 0.7); fx.shake(1); fx.hitstop(0.2);
      let prev = wh; fx.lightning(kh, wh, { life: 0.6, width: 0.5, color: 'mix' });
      for (const e of u.targets) { if (!e.alive) continue; const c = e.center(V3()); fx.lightning(prev, c, { life: 0.6, width: 0.45, color: 'mix' }); fx.ring(_a.set(e.pos.x, 0, e.pos.z), { color: 0x9fd0ff, r0: 0.3, r1: 4, life: 0.5 }); e.takeDamage(k.dmgOut(130) * mul / (k.dmgScale || 1), 'elec', k, { stun: 2.6, pierce: true, stagger: 9, ult: true, noSpread: true }); prev = c; }
      fx.ring(k.pos, { color: 0xffffff, r0: 0.5, r1: 16, life: 0.7 });
    }
    if (u.t >= 1.75) { this.ult = null; this.frozen = false; this.sync = 0; G.kade.iframes = G.wren.iframes = 0.8; }
  },

  onHeroDown(h) {
    this.stats.downs++;
    G.story.bark(h.isKade ? 'kadeDown' : 'wrenDown', true);
    if (G.partner.down || G.active.down && G.partner.down) return;
  },
  onKill(e, src) {
    this.stats.kills++;
    if (this.lock === e) this.lock = null;
    this.addSync(4);
    G.main.onKill(e);
  },

  update(dt, rawDt) {
    const inp = G.input;
    this.stats.time += rawDt;
    this.swapCool -= dt; this.comboT -= dt; if (this.comboT <= 0) this.combo = 0;
    if (this.severT > 0) { this.severT -= dt; if (this.severT <= 0) { G.story.bark('retied', true); G.story.threadGlow = 1; G.audio.sfx('bind'); G.ui.banner('Tied again', '', 'combo', 1); } }
    // both down → lose. One down → the other takes over and holds the thread.
    if (G.kade.down && G.wren.down) { G.main.gameOver(); return; }
    if (G.active.down && G.active.stateT > 0.7 && !G.partner.down) this.swap(true);
    for (const h of [G.kade, G.wren]) if (h.down && !(G.kade.down && G.wren.down)) { h.reviveT -= dt; if (h.reviveT <= 0) h.revive(0.4); }
    if (!this.ult) {
      if (inp.buffered('swap', 0.2)) this.swap();
      if (inp.buffered('ult', 0.2)) this.startUlt();
      if (inp.pressed('lock')) { if (this.lock) this.lock = null; else { this.lock = this.pickTarget(G.active, 22, true); if (this.lock) G.audio.sfx('ui'); } }
    } else this.updateUlt(rawDt);
    if (this.lock && (!this.lock.alive || U.dist2(G.active.pos, this.lock.pos) > 30)) this.lock = null;
    this.soft = this.lock || this.pickTarget(G.active, G.active.isKade ? 9 : 14, !G.active.isKade);

    G.kade.update(dt); G.wren.update(dt);
    G.fuse.update(dt); G.bobbin.update(dt);
    // enemies
    let alive = 0;
    for (let i = this.enemies.length - 1; i >= 0; i--) { const e = this.enemies[i]; if (e.update(dt)) { e.dispose(); this.enemies.splice(i, 1); } else if (e.alive) alive++; }
    this.inCombat = alive > 0;
    // projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]; p.life -= dt;
      p.pos.addScaledVector(p.vel, dt); p.mesh.position.copy(p.pos); p.mesh.scale.setScalar(1 + Math.sin(p.life * 30) * 0.15);
      if (Math.random() < 0.7) fx.spark(p.pos.x, p.pos.y, p.pos.z, 0, 0, 0, p.hero ? 0.4 : 2.2, p.hero ? 1.2 : 1.2, p.hero ? 2.6 : 0.3, 0.22, 0.3, 0, 0);
      let gone = p.life <= 0 || p.pos.y < 0;
      if (!gone && !p.hero) {
        const h = G.active; h.chest(_a);
        if (_a.distanceTo(p.pos) < 0.85) {
          const r = h.takeHit(p.dmg, p.pos, { kind: 'bolt', shooter: p.shooter, knock: 3 });
          if (r === 'parried') { p.hero = true; p.life = 3; const sh = p.shooter && p.shooter.alive ? p.shooter.center(_b) : null; if (sh) p.vel.copy(sh).sub(p.pos).normalize().multiplyScalar(22); else p.vel.multiplyScalar(-1.6); }
          else if (r !== 'dodged' && r !== 'none') { gone = true; fx.burst(p.pos, 'amber', { count: 10, speed: 4 }); }
        }
      } else if (!gone && p.hero) {
        for (const e of this.enemies) if (e.alive && e.center(_a).distanceTo(p.pos) < e.radius + 0.5) { e.takeDamage(G.wren.dmgOut(22), 'phys', G.wren, { stun: 1.2, stagger: 3, reflect: true }); fx.burst(p.pos, 'amber', { count: 12, speed: 5 }); G.audio.sfx('hitHeavy', 0.7); gone = true; break; }
      }
      if (gone) { p.mesh.visible = false; this.projectiles.splice(i, 1); }
    }
    // pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i]; if (p.dead) { this.pickups.splice(i, 1); continue; }
      p.t += dt; const h = G.active, d = Math.hypot(h.pos.x - p.pos.x, h.pos.z - p.pos.z);
      if (p.t > 0.5 && (d < 4.5 || p.t > 9)) { _a.set(h.pos.x, h.pos.y + 1, h.pos.z).sub(p.pos); const l = _a.length(); p.pos.addScaledVector(_a, Math.min(1, (16 + p.t * 4) * dt / Math.max(0.01, l))); if (l < 0.7) { this.collect(p); continue; } }
      else { p.vel.y -= 18 * dt; p.pos.addScaledVector(p.vel, dt); if (p.pos.y < 0.3) { p.pos.y = 0.3; p.vel.set(0, 0, 0); } W.resolve(p.pos, 0.2, true); }
      p.mesh.position.copy(p.pos); p.mesh.position.y += Math.sin(p.t * 4) * 0.06; p.mesh.rotation.y += dt * 4; p.mesh.rotation.x += dt * 2;
    }
    // thrown-off shields and caps
    for (let i = this.debris.length - 1; i >= 0; i--) { const d = this.debris[i]; d.t += dt; d.vy -= 22 * dt; d.o.position.x += d.vx * dt; d.o.position.y += d.vy * dt; d.o.position.z += d.vz * dt; d.o.rotation.x += d.rx * dt; d.o.rotation.z += d.rz * dt; if (d.o.position.y < 0.2 && d.vy < 0) { d.vy *= -0.3; d.vx *= 0.5; d.vz *= 0.5; d.rx *= 0.4; d.rz *= 0.4; d.o.position.y = 0.2; } if (d.t > 5) { G.scene.remove(d.o); this.debris.splice(i, 1); } }
    this.updateStitches(dt);
  },

  updateStitches(dt) {
    let r = 0; const camP = G.camera.position;
    for (let i = this.stitches.length - 1; i >= 0; i--) {
      const s = this.stitches[i]; s.t -= dt;
      const live = s.members.filter(e => e.alive && e.bound > 0 && e.stitchId === s.id);
      if (s.t <= 0 || live.length < 2) { this.stitches.splice(i, 1); continue; }
      for (let k = 0; k < live.length - 1 && r < this.stitchRibbons.length; k++) { const rb = this.stitchRibbons[r++]; rb.set([live[k].center(_a), live[k + 1].center(_b)], 2, 0.05, 1, camP); }
    }
    for (; r < this.stitchRibbons.length; r++) this.stitchRibbons[r].hide();
  },

  /* The red thread between them. Always there; brighter when they act together; gone when it's cut. */
  updateThread(rawDt) {
    const st = G.story;
    st.threadGlow = Math.max(0, st.threadGlow - rawDt * 0.8);
    const show = st.thread && !st.threadCut && this.severT <= 0 && G.kade.model.root.visible && G.wren.model.root.visible;
    if (!show) { this.thread.hide(); this.threadCore.hide(); return; }
    G.kade.model.J.elL.getWorldPosition(_a); G.kade.model.J.handL.getWorldPosition(_c); _a.lerp(_c, 0.88);
    G.wren.model.J.elL.getWorldPosition(_b); G.wren.model.J.handL.getWorldPosition(_c); _b.lerp(_c, 0.7);
    const d = _a.distanceTo(_b), sag = Math.min(0.9, 0.12 + d * 0.07), N = 20, t = performance.now() * 0.001;
    for (let i = 0; i < N; i++) { const k = i / (N - 1); const p = this.threadPts[i].lerpVectors(_a, _b, k); p.y -= Math.sin(k * Math.PI) * sag; p.y = Math.max(0.04, p.y + Math.sin(t * 2 + k * 7) * 0.015); }
    const glow = st.threadGlow;
    this.thread.mat.opacity = Math.min(1, 0.45 + glow * 0.55 + (st.knot ? 0.1 : 0)); this.thread.set(this.threadPts, N, 0.016 + glow * 0.022, 1, G.camera.position);
    if (glow > 0.05 || st.knot) { this.threadCore.mat.opacity = Math.min(1, glow * 0.9 + (st.knot ? 0.18 : 0)); this.threadCore.set(this.threadPts, N, 0.007 + glow * 0.012, 1, G.camera.position); } else this.threadCore.hide();
  }
};
})();
