/* ui.js — menus, HUD, prompts, banners, the workbench. All plain DOM over the canvas. */
(function () {
'use strict';
const G = window.G, U = G.U, N = G.CFG.names;
const $ = id => document.getElementById(id);
const _v = new THREE.Vector3();

const KEYS = {
  light: ['LMB', 'X'], heavy: ['RMB', 'Y'], sp1: ['E', 'RB'], sp2: ['Q', 'RT'], guard: ['F', 'LB'], swap: ['Tab', 'LT'], ult: ['R', 'D-pad ↑'],
  jump: ['Space', 'A'], dodge: ['Shift', 'B'], lock: ['T', 'R3'], move: ['WASD', 'left stick'], pause: ['Esc', 'Start']
};
const ABIL = {
  kade: { light: ['Whip', ''], heavy: ['Ground Slam', ''], sp1: ['Chain Lightning', 25], sp2: ['Arc Pulse', 30], guard: ['Absorb', ''], swap: ['Switch', ''], ult: ['Red Thread', 'SYNC'] },
  wren: { light: ['Rope Dart', ''], heavy: ['Trip Line', ''], sp1: ['Hook & Yank', 20], sp2: ['Stitch', 35], guard: ['Tape Parry', ''], swap: ['Switch', ''], ult: ['Red Thread', 'SYNC'] }
};
const SLOTS = ['light', 'heavy', 'sp1', 'sp2', 'guard', 'swap', 'ult'];

const ui = G.ui = {
  screen: null, returnTo: null, focus: 0, el: {}, cache: {}, bannerT: 0, promptT: 0, upgResolve: null, lastPad: null, lastHero: null,

  init() {
    for (const id of ['hud', 'objective', 'bossbar', 'boss-hp', 'boss-ins', 'boss-state', 'combo', 'combo-n', 'prompt', 'sync', 'sync-fill', 'sync-label', 'abilities', 'scrap', 'scrap-n', 'reticle', 'vignette', 'banner', 'banner-main', 'banner-sub', 'fade', 'pet-fuse', 'pet-bobbin', 'upg-list', 'upg-scrap-n', 'chapter-list', 'win-stats', 'over-line', 'upg-sub']) this.el[id] = $(id);
    for (const h of ['kade', 'wren']) { this.el['card-' + h] = $('card-' + h); this.el['hp-' + h] = $('hp-' + h); this.el['hpg-' + h] = $('hpg-' + h); this.el['en-' + h] = $('en-' + h); this.el['tag-' + h] = $('tag-' + h); $('name-' + h).textContent = N[h].toUpperCase(); }
    $('pet-fuse').textContent = N.fuse.toUpperCase(); $('pet-bobbin').textContent = N.bobbin.toUpperCase();
    // ability bar
    this.ab = {};
    for (const s of SLOTS) { const d = document.createElement('div'); d.className = 'ab' + (s === 'ult' ? ' ult' : ''); d.innerHTML = '<div class="ab-key"></div><div class="ab-name"></div><div class="ab-cost"></div>'; this.el.abilities.appendChild(d); this.ab[s] = { root: d, key: d.children[0], name: d.children[1], cost: d.children[2] }; }
    // buttons
    document.addEventListener('click', e => {
      const b = e.target.closest('[data-act]'); if (b && !b.disabled) { G.audio.init(); this.act(b.dataset.act, b); return; }
      const sg = e.target.closest('.seg button'); if (sg) { this.setSetting(sg.parentElement.dataset.set, sg.dataset.v); return; }
      const up = e.target.closest('.upg'); if (up) this.buy(up.dataset.id);
    });
    document.addEventListener('mouseover', e => { const b = e.target.closest('.screen.show .menu button, .screen.show .upg'); if (b) this.setFocusEl(b); });
    for (const r of document.querySelectorAll('[data-range]')) r.addEventListener('input', () => { G.save.data.settings[r.dataset.range] = +r.value; G.audio.applyVolumes(); G.save.store(); });
    this.syncSettings();
  },

  key(a) { const k = KEYS[a]; return k ? k[G.input.usingPad ? 1 : 0] : a; },

  /* ---- screens ---- */
  show(id) {
    for (const s of document.querySelectorAll('.screen')) s.classList.remove('show');
    this.screen = id;
    if (id) { $(id).classList.add('show'); this.focus = 0; this.applyFocus(); }
  },
  focusables() { if (!this.screen) return []; return Array.from($(this.screen).querySelectorAll('.menu button:not(.hidden):not(:disabled), .upg')); },
  applyFocus() { const f = this.focusables(); f.forEach((b, i) => b.classList.toggle('focus', i === this.focus && (G.input.usingPad || this.kbNav))); },
  setFocusEl(el) { const f = this.focusables(), i = f.indexOf(el); if (i >= 0 && i !== this.focus) { this.focus = i; this.kbNav = false; this.applyFocus(); } },
  // keyboard / gamepad navigation for whichever screen is up
  updateMenu() {
    if (!this.screen) return;
    const inp = G.input, f = this.focusables(); if (!f.length) return;
    const cols = this.screen === 'scr-upgrade' ? 3 : 1;
    let mv = 0;
    if (inp.pressed('down')) mv = cols; else if (inp.pressed('up')) mv = -cols; else if (cols > 1 && inp.pressed('right')) mv = 1; else if (cols > 1 && inp.pressed('left')) mv = -1;
    if (mv) { this.kbNav = true; this.focus = U.clamp(this.focus + mv, 0, f.length - 1); this.applyFocus(); G.audio.sfx('ui'); }
    if ((inp.just.confirm && !inp.down.Mouse0) || (inp.usingPad && inp.pressed('confirm'))) {
      if (this.kbNav || inp.usingPad) { const b = f[this.focus]; if (b) b.click(); }
      else { this.kbNav = true; this.applyFocus(); }      // first key press just shows where the focus is
    }
    else if (inp.pressed('back') || (inp.usingPad && inp.pressed('pause') && this.screen === 'scr-pause')) {
      if (this.screen === 'scr-pause') this.act('resume'); else if (['scr-controls', 'scr-settings', 'scr-chapters'].includes(this.screen)) this.act('back');
    }
  },
  act(a, btn) {
    const m = G.main;
    switch (a) {
      case 'continue': G.audio.sfx('uiOk'); m.startChapter(Math.min(4, G.save.data.chapter)); break;
      case 'new': G.audio.sfx('uiOk'); m.newGame(); break;
      case 'chapters': G.audio.sfx('ui'); this.buildChapters(); this.returnTo = 'scr-title'; this.show('scr-chapters'); break;
      case 'chapter': G.audio.sfx('uiOk'); m.startChapter(+btn.dataset.ch); break;
      case 'controls': G.audio.sfx('ui'); this.returnTo = this.screen; this.show('scr-controls'); break;
      case 'settings': G.audio.sfx('ui'); this.returnTo = this.screen; this.syncSettings(); this.show('scr-settings'); break;
      case 'back': G.audio.sfx('ui'); this.show(this.returnTo || 'scr-title'); this.returnTo = null; break;
      case 'resume': G.audio.sfx('uiOk'); m.resume(); break;
      case 'retry': G.audio.sfx('uiOk'); m.retry(); break;
      case 'quit': G.audio.sfx('ui'); m.toTitle(); break;
      case 'upg-done': G.audio.sfx('uiOk'); if (this.upgResolve) { const r = this.upgResolve; this.upgResolve = null; this.show(null); r(); } break;
    }
  },
  refreshTitle() { const c = document.querySelector('#scr-title [data-act="continue"]'); c.classList.toggle('hidden', !(G.save.data.chapter > 1)); },
  buildChapters() {
    const box = this.el['chapter-list']; box.innerHTML = '';
    for (const c of G.CFG.chapters) {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.act = 'chapter'; b.dataset.ch = c.id; b.disabled = c.id > G.save.data.chapter;
      b.innerHTML = 'Chapter ' + c.id + ' — ' + c.name + '<small>' + (b.disabled ? 'Not reached yet' : c.place) + '</small>';
      box.appendChild(b);
    }
  },

  /* ---- settings ---- */
  setSetting(k, v) {
    G.save.data.settings[k] = v; G.save.store(); this.syncSettings(); G.audio.sfx('ui');
    if (k === 'quality') { G.main.applyQuality(); G.main.warm(); }
    if (k === 'difficulty') G.game.maxTokens = G.CFG.difficulty[v].tokens;
  },
  syncSettings() {
    const s = G.save.data.settings;
    for (const seg of document.querySelectorAll('.seg')) for (const b of seg.children) b.classList.toggle('on', s[seg.dataset.set] === b.dataset.v);
    for (const r of document.querySelectorAll('[data-range]')) r.value = s[r.dataset.range];
  },

  /* ---- the workbench ---- */
  openUpgrades(sub) {
    return new Promise(res => { this.upgResolve = res; if (sub) this.el['upg-sub'].textContent = sub; this.buildUpgrades(); this.show('scr-upgrade'); G.state = 'upgrade'; G.input.releaseLock(); });
  },
  buildUpgrades() {
    const box = this.el['upg-list'], sv = G.save.data; box.innerHTML = '';
    this.el['upg-scrap-n'].textContent = sv.scrap;
    for (const u of G.UPGRADES) {
      const l = sv.upgrades[u.id] || 0, maxed = l >= 3, cost = G.UPG_COST[l], poor = !maxed && sv.scrap < cost;
      const d = document.createElement('div'); d.className = 'upg ' + u.who + (maxed ? ' maxed' : '') + (poor ? ' poor' : ''); d.dataset.id = u.id;
      d.innerHTML = '<div class="u-who">' + (u.who === 'both' ? 'Both' : N[u.who]) + '</div><div class="u-name">' + u.name + '</div><div class="u-desc">' + u.desc + '</div><div class="u-foot"><span class="u-pips">' + [0, 1, 2].map(i => '<i class="' + (i < l ? 'on' : '') + '"></i>').join('') + '</span><span class="u-cost">' + (maxed ? 'MAX' : cost) + '</span></div>';
      box.appendChild(d);
    }
    this.applyFocus();
  },
  buy(id) {
    const sv = G.save.data, l = sv.upgrades[id] || 0; if (l >= 3) { G.audio.sfx('uiNo'); return; }
    const cost = G.UPG_COST[l]; if (sv.scrap < cost) { G.audio.sfx('uiNo'); return; }
    sv.scrap -= cost; sv.upgrades[id] = l + 1; G.save.store(); G.audio.sfx('upgrade');
    const f = this.focus; this.buildUpgrades(); this.focus = f; this.applyFocus();
  },

  /* ---- transient messages ---- */
  fade(toBlack, dur) { const f = this.el.fade; f.style.transitionDuration = (dur === undefined ? 0.6 : dur) + 's'; f.style.opacity = toBlack ? 1 : 0; return U.wait((dur === undefined ? 0.6 : dur) + 0.05); },
  banner(main, sub, cls, dur) { const b = this.el.banner; this.el['banner-main'].textContent = main; this.el['banner-sub'].textContent = sub || ''; b.className = 'on ' + (cls || ''); this.bannerT = dur || 2; },
  prompt(html, dur) { const p = this.el.prompt; if (!html) { p.classList.remove('on'); this.promptT = 0; return; } p.innerHTML = html; p.classList.add('on'); this.promptT = dur || 7; },
  objective(t) { this.el.objective.textContent = t || ''; },
  showHud(on) { this.el.hud.classList.toggle('hidden', !on); if (!on) { this.el.banner.className = ''; } },
  flashAbility(slot, fail) { const a = this.ab[slot]; if (!a) return; a.root.classList.remove('flash'); void a.root.offsetWidth; a.root.classList.add('flash'); },
  hurtFlash() { const v = this.el.vignette; v.style.transition = 'none'; v.style.opacity = 1; void v.offsetWidth; v.style.transition = 'opacity .6s'; v.style.opacity = 0; this.hurtT = 0.6; },
  scrapBump() { this.cache.scrap = -1; },
  set(key, el, prop, val) { if (this.cache[key] !== val) { this.cache[key] = val; if (prop === 'text') el.textContent = val; else if (prop === 'scale') el.style.transform = 'scaleX(' + val + ')'; else if (prop === 'class') el.className = val; else el.style[prop] = val; } },

  updateHud(rawDt) {
    const g = G.game, e = this.el, st = G.story;
    if (this.bannerT > 0) { this.bannerT -= rawDt; if (this.bannerT <= 0) e.banner.className = ''; }
    if (this.promptT > 0) { this.promptT -= rawDt; if (this.promptT <= 0) e.prompt.classList.remove('on'); }
    for (const id of ['kade', 'wren']) {
      const h = G[id], f = Math.max(0, h.hp / h.maxHp).toFixed(3);
      this.set('hp' + id, e['hp-' + id], 'scale', f); this.set('hpg' + id, e['hpg-' + id], 'scale', f);
      this.set('en' + id, e['en-' + id], 'scale', Math.max(0, h.energy / h.maxEnergy).toFixed(3));
      this.set('card' + id, e['card-' + id], 'class', 'char' + (h.controlled ? ' active' : '') + (h.down ? ' down' : ''));
      this.set('low' + id, e['hp-' + id].parentElement, 'class', 'bar hp' + (h.hp < h.maxHp * 0.3 ? ' low' : ''));
      let tag = '';
      if (h.down) tag = 'down · back in ' + Math.ceil(h.reviveT) + 's'; else if (h.overcharged) tag = 'overcharged'; else if (!h.controlled && h.hp < h.maxHp) tag = 'resting';
      this.set('tag' + id, e['tag-' + id], 'text', tag);
      if (id === 'kade') this.set('hot', e['en-kade'].parentElement, 'class', 'bar en' + (h.overcharged ? ' hot' : ''));
    }
    // sync
    this.set('syncShow', e.sync, 'class', (st.sync ? '' : 'hidden ') + (g.sync >= 100 && g.severT <= 0 ? 'full ' : '') + (g.severT > 0 ? 'cut' : ''));
    this.set('sync', e['sync-fill'], 'scale', (g.sync / 100).toFixed(3));
    this.set('syncL', e['sync-label'], 'text', g.severT > 0 ? 'THREAD CUT · ' + Math.ceil(g.severT) + 's' : (g.sync >= 100 ? this.key('ult') + ' — RED THREAD' : 'SYNC'));
    // abilities
    const a = G.active, pad = G.input.usingPad;
    if (this.lastHero !== a || this.lastPad !== pad) {
      this.lastHero = a; this.lastPad = pad; e.abilities.className = a.id;
      for (const s of SLOTS) { const d = ABIL[a.id][s]; this.ab[s].key.textContent = this.key(s); this.ab[s].name.textContent = s === 'swap' ? 'Switch to ' + N[a.isKade ? 'wren' : 'kade'] : d[0]; this.ab[s].cost.textContent = d[1]; }
    }
    this.set('ab1', this.ab.sp1.root, 'opacity', a.energy >= a.moves.sp1.cost ? '' : '0.38');
    this.set('ab2', this.ab.sp2.root, 'opacity', a.energy >= a.moves.sp2.cost ? '' : '0.38');
    this.set('abS', this.ab.swap.root, 'opacity', g.canSwap() ? '' : '0.38');
    this.set('abU', this.ab.ult.root, 'display', st.sync ? '' : 'none');
    this.set('abU2', this.ab.ult.root, 'opacity', g.sync >= 100 && g.severT <= 0 ? '' : '0.38');
    // pets
    this.set('pf', e['pet-fuse'], 'class', 'pet' + (st.fuse ? ' on' : '') + (G.fuse.cd <= 0 ? ' ready' : ''));
    this.set('pb', e['pet-bobbin'], 'class', 'pet' + (st.bobbin ? ' on' : '') + (G.bobbin.cd <= 0 ? ' ready' : ''));
    // combo
    if (g.combo >= 3) { if (this.cache.combo !== g.combo) { e.combo.classList.add('on'); e.combo.classList.remove('bump'); void e.combo.offsetWidth; e.combo.classList.add('bump'); e['combo-n'].textContent = g.combo; this.cache.combo = g.combo; } }
    else if (this.cache.combo) { e.combo.classList.remove('on'); this.cache.combo = 0; }
    this.set('scrap', e['scrap-n'], 'text', G.save.data.scrap);
    // boss
    const b = G.boss && G.boss.alive && G.world.level && G.world.level.boss ? G.boss : null;
    this.set('bossShow', e.bossbar, 'class', b ? '' : 'hidden');
    if (b) {
      this.set('bhp', e['boss-hp'], 'scale', Math.max(0, b.hp / b.maxHp).toFixed(3)); this.set('bins', e['boss-ins'], 'scale', Math.max(0, b.ins / 100).toFixed(3));
      this.set('bst', e['boss-state'], 'text', b.finish ? 'FINISH HIM TOGETHER' : (b.shieldOn ? 'NULL SHIELD — BREAK THE PYLONS' : (b.exposedT > 0 ? 'EXPOSED · ' + Math.ceil(b.exposedT) + 's' : 'INSULATED')));
    }
    // reticle on whatever the next attack would go for
    const t = g.soft;
    if (t && t.alive) { t.center(_v).project(G.camera); if (_v.z < 1) { e.reticle.style.left = ((_v.x * .5 + .5) * window.innerWidth).toFixed(0) + 'px'; e.reticle.style.top = ((-_v.y * .5 + .5) * window.innerHeight).toFixed(0) + 'px'; this.set('ret', e.reticle, 'class', 'on' + (g.lock === t ? ' locked' : '')); } else this.set('ret', e.reticle, 'class', ''); }
    else this.set('ret', e.reticle, 'class', '');
    // low health: the edges of the screen stay red
    if (!(this.hurtT > 0)) { const low = a.hp < a.maxHp * 0.3 && !a.down; this.set('vig', e.vignette, 'opacity', low ? (0.35 + Math.sin(performance.now() * 0.006) * 0.15).toFixed(2) : '0'); } else this.hurtT -= rawDt;
  }
};
})();
