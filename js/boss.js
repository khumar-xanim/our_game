/* boss.js — Oren Vale, the Cutter. Insulated against lightning, quick enough to cut silk:
   neither of them can beat him alone. */
(function () {
'use strict';
const G = window.G, U = G.U, M = G.models, P = M.poses, fx = G.fx, W = G.world;
const V3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
const _a = V3(), _b = V3();

const DEF = { hp: 1500, speed: 4.6, radius: 0.7, scrap: [0, 0], poise: 6 };

class Boss extends G.Enemy {
  constructor() {
    const vm = G.vale.model;
    const wrap = { root: vm.root, height: 2.08, hover: false, flashMats: [vm.mats.ceramic], mats: { eye: vm.mats.amber }, anim: (e, dt) => e.animate(dt) };
    super('boss', V3(0, 0, -5), wrap, DEF);
    this.vm = vm; vm.root.visible = true; vm.root.scale.setScalar(1); vm.root.rotation.set(0, 0, 0);
    this.setState('chase'); this.yaw = 0; this.atkCool = 1.6;
    this.ins = 100; this.exposedT = 0; this.phase = 1; this.shieldOn = false; this.finish = false; this.finished = false;
    this.pylons = []; this.atkKind = null; this.severCool = 10; this.addT = 8; this.beamT = 0; this.shots = 0; this.shotT = 0; this.runPh = 0; this.open = 0.08; this.hintT = 6; this.hinted = {};
    this.setPlates(true);
  }
  setPlates(on) { for (const p of this.vm.parts.plates) p.visible = on; }
  dispose() { fx.cancelTelegraph(this.tele); this.vm.root.visible = false; this.vm.root.rotation.set(0, 0, 0); }
  interrupt() { fx.cancelTelegraph(this.tele); this.tele = null; if (this.state === 'windup' || this.state === 'attack') { this.setState('recover', 0.4); this.atkCool = 0.8; } }

  expose(stun) {
    if (this.exposedT > 0) return;
    this.ins = 0; this.exposedT = 7; this.stunned = Math.max(this.stunned, stun || 2.6); this.interrupt(); this.setPlates(false);
    const c = this.center(_a);
    fx.burst(c, 'white', { count: 50, speed: 9, gravity: 12 }); fx.burst(c, 'metal', { count: 30, speed: 8 }); fx.ring(_b.set(this.pos.x, 0, this.pos.z), { color: 0xffffff, r0: 0.5, r1: 6, life: 0.5 });
    G.audio.sfx('shieldOff'); fx.shake(0.5); fx.hitstop(0.1); G.ui.banner('Exposed', 'now, Kade', 'combo', 1.4); G.story.bark('exposed', true);
  }

  onHooked(h) {
    if (this.finish) return 'zip';
    if (this.shieldOn) { this.note('NULLED — BREAK THE PYLONS'); return 'zip'; }
    if (this.exposedT > 0) { this.takeDamage(h.dmgOut(16), 'silk', h, {}); return 'zip'; }
    fx.burst(this.center(_a), 'white', { count: 26, speed: 8, gravity: 12 }); G.audio.sfx('shieldOff', 0.7); fx.num(this.center(_a), 'PLATE TORN', 'note');
    this.takeDamage(h.dmgOut(24), 'silk', h, { stagger: 9 });
    return 'zip';
  }

  takeDamage(amount, type, src, o) {
    o = o || {};
    if (!this.alive) return false;
    if (this.finish) { if (o.ult && !this.finished) { this.finished = true; G.main.bossDefeated(); } return false; }
    if (this.shieldOn) { this.note('NULLED — BREAK THE PYLONS'); if (!o.quiet) fx.burst(this.center(_a), 'amber', { count: 6, speed: 4 }); return false; }
    const exposed = this.exposedT > 0; let hpDmg = 0, cls = type === 'elec' ? 'elec' : (type === 'silk' ? 'silk' : '');
    if (o.ult) { hpDmg = amount * 0.55; this.expose(3); }
    else if (!exposed) {
      if (type === 'elec') {
        if (o.reflect) { this.ins -= 36; this.stunned = Math.max(this.stunned, 1.1); this.interrupt(); hpDmg = amount * 0.3; this.note('OWN MEDICINE'); }
        else if (o.pierce) { this.ins -= 22; hpDmg = amount * 0.35; }
        else { this.ins -= amount * 0.12; hpDmg = amount * 0.08; this.note('INSULATED'); if (!o.quiet && !this.hinted.ins) { this.hinted.ins = true; G.story.bark('insulated', true); } }
      } else { this.ins -= amount * 1.15; hpDmg = amount * 0.15; }
      if (o.pet) this.ins -= 8;
      if (this.ins <= 0) this.expose();
    } else {
      hpDmg = type === 'elec' ? amount * 1.6 : amount * 0.55;
      if (o.bind) { this.bound = Math.max(this.bound, Math.min(o.bind, 2.5)); this.stitchId = o.stitch || 0; }
      if (type === 'elec' && this.bound > 0) { hpDmg *= 1.5; this.note('LIVE WIRE'); cls += ' big'; }
      if (o.stun) this.stunned = Math.max(this.stunned, o.stun * 0.4);
    }
    if (this.marked > 0) hpDmg *= 1.2;
    if (type === 'elec') this.shocked = Math.max(this.shocked, 0.6);
    this.hp = Math.max(1, this.hp - hpDmg); this.flash = 0.1;
    const c = this.center(_a);
    fx.burst(c, type === 'elec' ? 'elec' : 'silk', { count: o.quiet ? 4 : 10, speed: 6 });
    if (hpDmg >= 1) fx.num(c, Math.round(hpDmg), cls + (exposed && type === 'elec' ? ' big' : ''));
    if (this.phase === 1 && this.hp <= this.maxHp * 0.5) this.startPhase2();
    if (this.hp <= 1 && !this.finish) this.enterFinish();
    return hpDmg || 0.01;
  }

  startPhase2() {
    this.phase = 2; this.interrupt(); this.shieldOn = true; this.exposedT = 0; this.ins = 100; this.setPlates(true); this.stunned = 0; this.bound = 0;
    fx.burst(this.center(_a), 'amber', { count: 60, speed: 10 }); this.pos.set(0, 0, -2); fx.ring(this.pos, { color: 0xffb040, r0: 0.5, r1: 10, life: 0.8 });
    G.audio.sfx('thunder'); fx.shake(0.7); fx.screenFlash('#ffd9a0', 0.4, 0.6); fx.slowmo(0.4, 0.8);
    for (const s of W.level.pylonSpots) this.pylons.push(G.game.spawn('pylon', V3(s.x, 0, s.z)));
    G.ui.banner('The Coil feeds him', 'three pylons — caps off, then current', '', 3);
    G.story.bark('boss50', true); setTimeout(() => { if (G.state === 'play') G.story.bark('pylons', true); }, 7000);
    this.setState('recover', 1.6); this.atkCool = 2;
  }
  enterFinish() {
    this.finish = true; this.interrupt(); this.exposedT = 0; this.stunned = 0; this.setPlates(false); this.setState('finish');
    for (const e of G.game.enemies) if (e !== this && e.alive) e.takeDamage(9999, 'elec', null, { pierce: true, noSpread: true });
    G.game.severT = 0; G.story.sync = true; G.game.sync = 100; G.game.projectiles.forEach(p => p.mesh.visible = false); G.game.projectiles = [];
    fx.slowmo(0.25, 1.2); G.audio.sfx('down'); fx.shake(0.5);
    G.ui.banner('Finish it together', '', 'combo', 2.5);
    G.ui.prompt('He is on his knees. Press <b>' + G.ui.key('ult') + '</b> — <b>Red Thread</b>.', 999);
    G.audio.setMusic('sad');
  }

  ai(dt, hero, d) {
    const toHero = U.yawTo(this.pos, hero.pos), enr = this.phase >= 3, fast = enr ? 0.78 : 1;
    this.atkCool -= dt; this.severCool -= dt;
    // phase 2: the pylons hold a shield on him, and he calls in help
    if (this.shieldOn) {
      this.pylons = this.pylons.filter(p => p.alive);
      this.beamT -= dt;
      if (this.beamT <= 0) { this.beamT = 0.22; for (const p of this.pylons) fx.lightning(V3(p.pos.x, 2.7, p.pos.z), this.center(V3()), { life: 0.22, color: 'amber', width: 0.14, jag: 0.35 }); }
      this.addT -= dt;
      if (this.addT <= 0) { this.addT = 15; const n = G.game.enemies.filter(e => e.alive && e.type !== 'pylon' && e !== this).length; if (n < 3) for (let i = 0; i < 2; i++) G.game.spawn(U.chance(0.7) ? 'snip' : 'shearer', W.spawnPoint(hero.pos, 6, 11)); }
      if (!this.pylons.length) {
        this.shieldOn = false; this.phase = 3; G.audio.sfx('powerOff'); G.ui.banner('Shield down', '', 'combo', 1.4); this.expose(4); this.severCool = 9;
        return;
      }
    }
    if (this.state === 'finish') return;
    if (this.state === 'chase') {
      // teach, gently, if the fight has stalled
      this.hintT -= dt; if (this.hintT <= 0 && this.ins > 60 && this.exposedT <= 0 && !this.shieldOn) { this.hintT = 22; G.ui.prompt('<b>' + G.CFG.names.wren + '</b>\'s silk strips his insulation — hook him with <b>' + G.ui.key('sp1') + '</b>. When he is <b>EXPOSED</b>, switch (<b>' + G.ui.key('swap') + '</b>) and hit him with <b>' + G.CFG.names.kade + '</b>. Or catch his bolts with Kade\'s guard (<b>' + G.ui.key('guard') + '</b>).', 9); }
      this.yaw = U.angDamp(this.yaw, toHero, 7, dt);
      const want = 2.8;
      if (d > want) this.moveToward(hero.pos.x, hero.pos.z, this.def.speed * (enr ? 1.2 : 1), dt);
      else if (d < 1.8) this.moveToward(this.pos.x - Math.sin(toHero), this.pos.z - Math.cos(toHero), 2, dt, false);
      if (this.atkCool <= 0) {
        let kind;
        if (enr && this.severCool <= 0 && d < 9 && !G.partner.down) kind = 'sever';
        else if (d < 3.8) kind = U.chance(0.75) ? 'slash' : 'bolts';
        else if (d < 13) kind = U.chance(this.shieldOn ? 0.4 : 0.6) ? 'lunge' : 'bolts';
        else kind = 'bolts';
        this.atkKind = kind;
        if (kind === 'slash') { this.setState('windup', 0.55 * fast); G.audio.sfx('tele'); }
        else if (kind === 'lunge') { this.setState('windup', 0.72 * fast); G.audio.sfx('teleBig'); this.tele = fx.telegraph(this.pos, 1.3, 0.72 * fast, this.pos); }
        else if (kind === 'bolts') { this.setState('windup', 0.8 * fast); G.audio.sfx('tele'); }
        else { this.setState('windup', 1.15); this.severCool = 15; G.audio.sfx('teleBig'); G.audio.sfx('tele'); this.tele = fx.telegraph(this.pos, 5.2, 1.15, this.pos); this.note('SEVER — DODGE'); }
      }
    } else if (this.state === 'windup') {
      this.yaw = U.angDamp(this.yaw, toHero, this.atkKind === 'lunge' ? 10 : 5, dt);
      if (this.stateT >= this.stateDur) {
        this.tele = null; const k = this.atkKind;
        if (k === 'slash') { this.setState('attack', 0.72); this.hitA = this.hitB = false; }
        else if (k === 'lunge') { this.setState('attack', 0.4); this.hitA = false; G.audio.sfx('dodge'); }
        else if (k === 'bolts') { this.setState('attack', 1.2); this.shots = enr ? 5 : 3; this.shotT = 0; }
        else {
          this.setState('attack', 0.4); G.audio.sfx('snip'); fx.shake(0.6); fx.ring(_a.set(this.pos.x, 0, this.pos.z), { color: 0xffffff, r0: 0.5, r1: 5.4, life: 0.3 }); fx.screenFlash('#ffffff', 0.25, 0.25);
          if (U.dist2(this.pos, hero.pos) < 5.2 + hero.radius) {
            const r = hero.takeHit(18, this.pos, { kind: 'aoe', attacker: this, knock: 10 });
            if (r === 'hit' || r === 'blocked') { G.game.severT = 7; G.story.bark('cut', true); G.ui.banner('Thread cut', 'no switching until it is tied', '', 1.6); fx.burst(hero.chest(_a), 'silk', { count: 30, speed: 5, gravity: 8 }); }
          }
        }
      }
    } else if (this.state === 'attack') {
      const k = this.atkKind;
      if (k === 'slash') {
        this.pos.x += Math.sin(this.yaw) * 3.4 * dt; this.pos.z += Math.cos(this.yaw) * 3.4 * dt; this.yaw = U.angDamp(this.yaw, toHero, 3, dt);
        for (const [flag, t] of [['hitA', 0.12], ['hitB', 0.46]]) if (!this[flag] && this.stateT >= t) {
          this[flag] = true; G.audio.sfx('whip', 0.7); G.audio.sfx('snip', 0.4);
          if (U.dist2(this.pos, hero.pos) < 3.6 + hero.radius && Math.abs(U.angDiff(this.yaw, toHero)) < 1.35 && hero.pos.y < 1.5) hero.takeHit(16, this.pos, { kind: 'melee', attacker: this, knock: 7 });
        }
      } else if (k === 'lunge') {
        const s = 27; this.pos.x += Math.sin(this.yaw) * s * dt; this.pos.z += Math.cos(this.yaw) * s * dt; this.speedNow = s;
        if (Math.random() < 0.8) fx.burst(this.center(_a), 'amber', { count: 1, speed: 1, life: 0.25 });
        if (!this.hitA && U.dist2(this.pos, hero.pos) < 1.9 && hero.pos.y < 1.5) { this.hitA = true; hero.takeHit(20, this.pos, { kind: 'melee', attacker: this, knock: 10 }); }
      } else if (k === 'bolts') {
        this.yaw = U.angDamp(this.yaw, toHero, 8, dt); this.shotT -= dt;
        if (this.shots > 0 && this.shotT <= 0) {
          this.shots--; this.shotT = 0.2;
          const from = this.vm.J.handL.getWorldPosition(V3()), to = hero.chest(V3()); to.x += hero.vel.x * 0.2 + U.rand(-0.5, 0.5); to.z += hero.vel.z * 0.2 + U.rand(-0.5, 0.5);
          G.game.shoot(from, to.sub(from).normalize().multiplyScalar(14), 11, this); G.audio.sfx('bolt'); fx.burst(from, 'amber', { count: 8, speed: 3 });
        }
      }
      if (this.stateT >= this.stateDur) this.setState('recover', (k === 'lunge' ? 0.95 : (k === 'sever' ? 1.3 : 0.7)) * fast);
    } else if (this.state === 'recover') {
      if (this.stateT >= this.stateDur) { this.atkCool = U.rand(0.7, 1.4) * fast; this.setState('chase'); }
    }
  }

  update(dt) {
    // exposure runs out: the suit seals again
    if (this.exposedT > 0 && !this.finish) { this.exposedT -= dt; if (this.exposedT <= 0) { this.ins = 100; this.setPlates(true); G.audio.sfx('clank'); fx.burst(this.center(_a), 'white', { count: 20, speed: 3 }); this.note('RE-PLATED'); this.hintT = 12; } }
    if (this.exposedT > 0 && Math.random() < 0.2) fx.burst(this.center(_a), 'elec', { count: 1, speed: 2, life: 0.3 });
    if (this.pos.length() > 18.2) this.pos.setLength(18.2);
    return super.update(dt);
  }

  animate(dt) {
    const m = this.vm, t = this.t, u = this.stateDur ? Math.min(1, this.stateT / this.stateDur) : 0;
    let pose, rate = 14, open = 0.08, glow = 0;
    const idleArms = p => { p.shR = [-0.35, 0, -0.25]; p.elR = [-1.0, 0, 0]; p.shL = [0.05, 0, 0.16]; p.elL = [-0.35, 0, 0]; return p; };
    if (this.finish) { pose = P.kneel(2.08); pose.head = [0.5, 0, 0]; pose.shR = [0.1, 0, -0.2]; pose.elR = [-0.2, 0, 0]; rate = 5; open = 0.5; }
    else if (this.stunned > 0) { pose = { y: -0.25, spine: [0.5 + Math.sin(t * 9) * 0.05, 0, Math.sin(t * 7) * 0.08], head: [0.4, 0, 0], shR: [0.1, 0, -0.3], elR: [-0.3, 0, 0], shL: [0.1, 0, 0.3], elL: [-0.3, 0, 0], hipL: [-0.5, 0, 0.1], knL: [0.9, 0, 0], hipR: [-0.2, 0, -0.1], knR: [0.7, 0, 0] }; rate = 10; open = 0.4; }
    else if (this.state === 'windup') {
      glow = u; rate = 12;
      if (this.atkKind === 'slash') { pose = idleArms({ y: -0.1 }); pose.chest = [0, -0.8, 0]; pose.shR = [-0.5, 0, -1.4]; pose.elR = [-0.6, 0, 0]; open = 0.5; }
      else if (this.atkKind === 'lunge') { pose = { y: -0.3, spine: [0.5, 0, 0], head: [-0.4, 0, 0], shR: [0.5, 0, -0.3], elR: [-1.7, 0, 0], shL: [-0.9, 0, 0.2], elL: [-0.4, 0, 0], hipL: [-0.9, 0, 0], knL: [1.1, 0, 0], hipR: [0.5, 0, 0], knR: [0.5, 0, 0] }; open = 0.02; }
      else if (this.atkKind === 'bolts') { pose = idleArms({}); pose.shL = [-2.7, 0, 0.25]; pose.elL = [-0.2, 0, 0]; pose.head = [-0.2, 0, 0]; if (Math.random() < 0.5) fx.burst(m.J.handL.getWorldPosition(_a), 'amber', { count: 1, speed: 2, life: 0.3 }); }
      else { pose = { y: 0.03, spine: [-0.2, 0, 0], head: [-0.2, 0, 0], shR: [-2.9, 0, -0.25], elR: [-0.2, 0, 0], shL: [-2.9, 0, 0.25], elL: [-0.2, 0, 0] }; open = 0.2 + u * 0.9; }
    } else if (this.state === 'attack') {
      rate = 30;
      if (this.atkKind === 'slash') { const second = this.stateT > 0.4; pose = idleArms({ y: -0.12 }); pose.spine = [0.2, 0, 0]; pose.chest = [0, second ? -0.9 : 0.9, 0]; pose.shR = second ? [-1.1, 0, -1.3] : [-1.2, 0, 0.7]; pose.elR = [-0.15, 0, 0]; open = 0.35; }
      else if (this.atkKind === 'lunge') { pose = { y: -0.25, spine: [0.6, 0, 0], head: [-0.5, 0, 0], shR: [-1.55, 0, 0], elR: [0, 0, 0], shL: [0.7, 0, 0.3], elL: [-0.3, 0, 0], hipL: [-1.0, 0, 0], knL: [1.0, 0, 0], hipR: [0.7, 0, 0], knR: [0.4, 0, 0] }; open = 0.02; }
      else if (this.atkKind === 'bolts') { pose = idleArms({}); pose.shL = [-1.5, 0, 0.1]; pose.elL = [-0.05, 0, 0]; }
      else { pose = { y: -0.2, spine: [0.5, 0, 0], shR: [-1.2, 0, 0.1], elR: [-0.2, 0, 0], shL: [-1.2, 0, -0.1], elL: [-0.2, 0, 0], hipL: [-0.5, 0, 0], knL: [0.7, 0, 0], hipR: [0.2, 0, 0], knR: [0.4, 0, 0] }; open = 0; }
    } else {
      if (this.speedNow > 0.5) { this.runPh += dt * this.speedNow * 1.5; pose = idleArms(P.run(this.runPh, 0.55)); }
      else pose = idleArms(P.idle(t, true));
    }
    m.applyPose(pose, rate, dt); m.update(dt);
    this.open = U.damp(this.open, open, 22, dt); m.setShears(this.open);
    m.mats.amber.emissiveIntensity = 2 + glow * 9 + (this.shieldOn ? 3 : 0); m.mats.blade.emissiveIntensity = glow * 1.4;
    m.setExpression(this.finish ? 'sad' : (this.stunned > 0 ? 'hurt' : 'determined'));
  }
}

G.spawnBoss = function () {
  const b = new Boss(); G.boss = b; G.game.enemies.push(b);
  b.m.root.position.copy(b.pos);
  return b;
};
})();
