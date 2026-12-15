/* ============================================================
 *  戰鬥：轉珠盤面、Combo、傷害計算、技能、敵人回合
 * ============================================================ */

const ROWS = 5, COLS = 6;
const BASE_MOVE_TIME = 5;
const sleep = ms => new Promise(r => setTimeout(r, ms));

class Battle {
  constructor(stage, teamIds, save, onEnd) {
    this.stage = stage;
    this.onEnd = onEnd;
    this.members = teamIds.map((id, slot) => {
      if (!id) return null;
      const card = CARDS[id];
      const lv = (save.owned[id] && save.owned[id].lv) || 1;
      const st = statAt(card, lv);
      const cdMax = card.active.cd;
      return { slot, id, card, lv, ...st, cdMax, cd: Math.ceil(cdMax / 2) };
    });
    this.team = this.members.filter(Boolean);
    this.leaders = [];
    if (this.members[0]) this.leaders.push(...this.members[0].card.leader);
    if (this.members[5]) this.leaders.push(...this.members[5].card.leader);

    this.maxHp = Math.round(this.team.reduce((s, m) => s + m.hp * this.memberMult('hp', m), 0));
    this.hp = this.maxHp;
    this.buffs = [];       // {attr, race, mult, turns}
    this.timeBuffs = [];   // {sec, turns}
    this.shields = [];     // {pct, turns}
    this.defBreak = 0;
    this.waveIdx = 0;
    this.enemies = [];
    this.busy = true;
    this.turn = 0;
    this.drops = [];
    this.targetIdx = -1;
    this.grid = [];
  }

  /* ---------------- 隊長技能計算 ---------------- */
  matches(c, m) {
    return (!c.attr || c.attr === m.card.attr) && (!c.race || c.race === m.card.race);
  }
  memberMult(type, m) {
    let k = 1;
    for (const c of this.leaders) if (c.t === type && this.matches(c, m)) k *= c.mult;
    return k;
  }
  globalAtk(combos, colors, hpPct) {
    let k = 1;
    for (const c of this.leaders) {
      if (c.t === 'combo' && combos >= c.min) k *= Math.min(c.max || c.mult, c.mult + (c.step || 0) * (combos - c.min));
      if (c.t === 'colors' && colors >= c.min) k *= Math.min(c.max || c.mult, c.mult + (c.step || 0) * (colors - c.min));
      if (c.t === 'hpAbove' && hpPct >= c.pct) k *= c.mult;
    }
    return k;
  }
  buffMult(m) {
    let k = 1;
    for (const b of this.buffs) if (this.matches(b, m)) k *= b.mult;
    return k;
  }
  moveTime() {
    let t = BASE_MOVE_TIME;
    for (const c of this.leaders) if (c.t === 'time') t += c.sec;
    for (const b of this.timeBuffs) t += b.sec;
    return t;
  }
  damageTakenFactor() {
    let k = 1;
    for (const c of this.leaders) if (c.t === 'reduce') k *= 1 - c.pct / 100;
    for (const s of this.shields) k *= 1 - s.pct / 100;
    return k;
  }
  regenPct() {
    return this.leaders.filter(c => c.t === 'regen').reduce((s, c) => s + c.pct, 0);
  }

  /* ---------------- 畫面 ---------------- */
  mount(root) {
    const ch = CHAPTERS[this.stage.chapter];
    root.innerHTML = `
      <div class="battle" style="--bg1:${ch.bg[0]};--bg2:${ch.bg[1]}">
        <div class="b-top">
          <button class="b-menu" data-act="quit">☰</button>
          <div class="b-title">${ch.name} ${this.stage.chapter + 1}-${this.stage.num}　${this.stage.name}</div>
          <div class="b-wave"></div>
        </div>
        <div class="b-enemies"><div class="b-banner"></div></div>
        <div class="b-team"></div>
        <div class="b-hp"><div class="b-hp-fill"></div><div class="b-hp-heal"></div><span class="b-hp-text"></span><div class="b-status"></div></div>
        <div class="b-board-wrap">
          <div class="b-timer"><div class="b-timer-fill"></div></div>
          <div class="b-board"></div>
          <div class="b-combo"></div>
        </div>
      </div>`;
    this.root = root.querySelector('.battle');
    this.$enemies = this.root.querySelector('.b-enemies');
    this.$banner = this.root.querySelector('.b-banner');
    this.$team = this.root.querySelector('.b-team');
    this.$board = this.root.querySelector('.b-board');
    this.$combo = this.root.querySelector('.b-combo');
    this.$timer = this.root.querySelector('.b-timer');
    this.$timerFill = this.root.querySelector('.b-timer-fill');
    this.$wave = this.root.querySelector('.b-wave');
    this.$status = this.root.querySelector('.b-status');

    this.root.querySelector('[data-act=quit]').onclick = () => this.askQuit();
    this.renderTeam();
    this.renderHp();
    this.initBoard();
    this.bindBoard();
    this.startWave(0);
  }

  renderTeam() {
    this.$team.innerHTML = this.members.map((m, i) => {
      if (!m) return `<div class="tm empty"></div>`;
      const ready = m.cd <= 0;
      return `<div class="tm attr-${m.card.attr} ${ready ? 'ready' : ''}" data-slot="${i}">
        <img src="${cardIcon(m.id)}" alt="">
        ${i === 0 ? '<span class="tm-tag">隊長</span>' : i === 5 ? '<span class="tm-tag friend">戰友</span>' : ''}
        <span class="tm-cd">${ready ? 'READY' : 'CD ' + m.cd}</span>
      </div>`;
    }).join('');
    this.$team.querySelectorAll('.tm[data-slot]').forEach(el => {
      el.onclick = () => this.showMember(+el.dataset.slot);
    });
  }

  renderHp(healAmt) {
    const p = Math.max(0, this.hp / this.maxHp);
    const fill = this.root.querySelector('.b-hp-fill');
    fill.style.width = (p * 100) + '%';
    fill.classList.toggle('low', p < 0.3);
    this.root.querySelector('.b-hp-text').textContent = `${Math.max(0, Math.round(this.hp))} / ${this.maxHp}`;
    const st = [];
    for (const b of this.buffs) st.push(`<span class="st up">${b.attr ? ATTRS[b.attr].name : b.race || '全'}↑${b.turns}</span>`);
    for (const s of this.shields) st.push(`<span class="st sh">盾${s.pct}%·${s.turns}</span>`);
    for (const t of this.timeBuffs) st.push(`<span class="st tm2">⏱+${t.sec}·${t.turns}</span>`);
    if (this.defBreak > 0) st.push(`<span class="st db">破防·${this.defBreak}</span>`);
    this.$status.innerHTML = st.join('');
  }

  /* ---------------- 敵人 ---------------- */
  startWave(i) {
    this.waveIdx = i;
    const wave = this.stage.waves[i];
    this.enemies = wave.map((e, k) => ({
      ...e, idx: k, maxHp: e.hp, hp: e.hp, cdMax: e.cd, cd: e.cd, attr: CARDS[e.card].attr, dead: false,
    }));
    this.targetIdx = -1;
    this.$wave.textContent = `WAVE ${i + 1}/${this.stage.waves.length}`;
    this.renderEnemies(true);
    const last = i === this.stage.waves.length - 1;
    this.banner(last ? 'BOSS' : `WAVE ${i + 1}`, last ? 'boss' : '');
    this.busy = false;
  }

  renderEnemies(enter) {
    const big = this.enemies.length === 1;
    this.$enemies.querySelectorAll('.en').forEach(e => e.remove());
    for (const e of this.enemies) {
      const el = document.createElement('div');
      el.className = `en attr-${e.attr} ${e.boss ? 'boss' : ''} ${big ? 'big' : ''} ${enter ? 'enter' : ''} ${e.dead ? 'dead' : ''}`;
      el.dataset.idx = e.idx;
      const traits = e.traits.map(t => {
        const icon = { enrage: '怒', absorb: '吸', comboShield: '盾' }[t.t];
        const extra = t.t === 'comboShield' ? t.n : t.t === 'absorb' ? ATTRS[t.attrs[0]].name : '';
        return `<span class="tr tr-${t.t}" title="${describeTrait(t)}">${icon}${extra}</span>`;
      }).join('');
      el.innerHTML = `
        <div class="en-cd">${e.cd}</div>
        <div class="en-target">▼</div>
        <img src="${cardImg(e.card)}" alt="" draggable="false">
        <div class="en-traits">${traits}${e.def ? `<span class="tr tr-def">防${e.def}</span>` : ''}</div>
        <div class="en-hp"><div class="en-hp-fill"></div></div>`;
      el.onclick = () => this.onEnemyTap(e.idx);
      this.$enemies.appendChild(el);
      e.el = el;
      this.updateEnemy(e);
    }
  }

  onEnemyTap(idx) {
    const e = this.enemies[idx];
    if (!e || e.dead) return;
    if (this.targetIdx === idx) {
      UI.modal(`
        <div class="enemy-info">
          <img src="${cardImg(e.card)}" alt="">
          <h3><span class="attr-dot attr-${e.attr}"></span>${CARDS[e.card].name}${e.boss ? '（首領）' : ''}</h3>
          <p>生命力 ${Math.round(e.hp)} / ${e.maxHp}　攻擊力 ${e.atk}　防禦力 ${e.def}</p>
          <p>每 ${e.cdMax} 回合攻擊一次　弱點：${ATTRS[Object.keys(STRONG).find(a => STRONG[a] === e.attr)].name}</p>
          ${e.traits.map(t => `<p class="trait">◆ ${describeTrait(t)}</p>`).join('')}
          <button class="btn" data-close>關閉</button>
        </div>`);
      return;
    }
    this.targetIdx = idx;
    this.enemies.forEach(x => x.el && x.el.classList.toggle('targeted', x.idx === idx));
  }

  updateEnemy(e) {
    if (!e.el) return;
    e.el.querySelector('.en-hp-fill').style.width = Math.max(0, e.hp / e.maxHp * 100) + '%';
    const cdEl = e.el.querySelector('.en-cd');
    cdEl.textContent = e.cd;
    cdEl.classList.toggle('soon', e.cd <= 1);
    e.el.classList.toggle('enraged', !!this.isEnraged(e));
  }

  isEnraged(e) {
    const t = e.traits.find(t => t.t === 'enrage');
    return !!t && e.hp / e.maxHp * 100 < t.below;
  }

  alive() { return this.enemies.filter(e => !e.dead); }
  currentTarget() {
    const t = this.enemies[this.targetIdx];
    if (t && !t.dead) return t;
    return this.alive()[0];
  }

  floatText(parentEl, text, cls) {
    const d = document.createElement('div');
    d.className = 'float ' + (cls || '');
    d.textContent = text;
    d.style.left = (35 + Math.random() * 30) + '%';
    parentEl.appendChild(d);
    setTimeout(() => d.remove(), 1100);
  }

  banner(text, cls) {
    this.$banner.className = 'b-banner show ' + (cls || '');
    this.$banner.textContent = text;
    clearTimeout(this._bt);
    this._bt = setTimeout(() => (this.$banner.className = 'b-banner'), 1300);
  }

  /* ---------------- 盤面 ---------------- */
  randOrb() { return ORB_TYPES[Math.floor(Math.random() * ORB_TYPES.length)]; }

  initBoard() {
    this.$board.innerHTML = '';
    this.grid = [];
    for (let r = 0; r < ROWS; r++) {
      this.grid.push([]);
      for (let c = 0; c < COLS; c++) {
        let a;
        do { a = this.randOrb(); } while (
          (c >= 2 && this.grid[r][c - 1].attr === a && this.grid[r][c - 2].attr === a) ||
          (r >= 2 && this.grid[r - 1][c].attr === a && this.grid[r - 2][c].attr === a)
        );
        const o = this.makeOrb(a, false);
        this.grid[r].push(o);
        this.placeOrb(o, r, c);
      }
    }
  }

  makeOrb(attr, enh) {
    const el = document.createElement('div');
    el.className = `orb o-${attr}${enh ? ' enh' : ''}`;
    el.innerHTML = `<span>${ATTRS[attr].name}</span>`;
    this.$board.appendChild(el);
    return { attr, enh, el };
  }

  setOrb(o, attr, enh) {
    o.attr = attr; o.enh = enh;
    o.el.className = `orb o-${attr}${enh ? ' enh' : ''} morph`;
    o.el.innerHTML = `<span>${ATTRS[attr].name}</span>`;
    setTimeout(() => o.el.classList.remove('morph'), 400);
  }

  placeOrb(o, r, c) {
    o.el.style.left = (c * 100 / COLS) + '%';
    o.el.style.top = (r * 100 / ROWS) + '%';
  }

  bindBoard() {
    const b = this.$board;
    let held = null, pos = null, moved = false, startT = 0, raf = 0, pid = null;
    const cellOf = (ev) => {
      const rect = b.getBoundingClientRect();
      const x = Math.min(rect.width - 1, Math.max(0, ev.clientX - rect.left));
      const y = Math.min(rect.height - 1, Math.max(0, ev.clientY - rect.top));
      return { r: Math.floor(y / rect.height * ROWS), c: Math.floor(x / rect.width * COLS), x, y, rect };
    };
    const follow = (ev) => {
      const { x, y, rect } = cellOf(ev);
      const cw = rect.width / COLS, chh = rect.height / ROWS;
      held.el.style.left = ((x - cw / 2) / rect.width * 100) + '%';
      held.el.style.top = ((y - chh / 2) / rect.height * 100) + '%';
    };
    const finish = () => {
      if (!held) return;
      cancelAnimationFrame(raf);
      held.el.classList.remove('held');
      this.placeOrb(held, pos.r, pos.c);
      held = null;
      this.$timer.classList.remove('on');
      this.$board.classList.remove('dragging');
      if (pid !== null) { try { b.releasePointerCapture(pid); } catch (e) {} }
      pid = null;
      if (moved) this.afterMove();
    };
    this._finishDrag = finish;
    const tick = () => {
      if (!held) return;
      if (moved) {
        const total = this.moveTime() * 1000;
        const left = total - (performance.now() - startT);
        this.$timerFill.style.width = Math.max(0, left / total * 100) + '%';
        if (left <= 0) { finish(); return; }
      }
      raf = requestAnimationFrame(tick);
    };
    b.addEventListener('pointerdown', ev => {
      if (this.busy || held) return;
      ev.preventDefault();
      const { r, c } = cellOf(ev);
      held = this.grid[r][c];
      pos = { r, c };
      moved = false;
      pid = ev.pointerId;
      b.setPointerCapture(pid);
      held.el.classList.add('held');
      this.$board.classList.add('dragging');
      follow(ev);
      raf = requestAnimationFrame(tick);
    });
    b.addEventListener('pointermove', ev => {
      if (!held || ev.pointerId !== pid) return;
      follow(ev);
      const { r, c } = cellOf(ev);
      while (pos.r !== r || pos.c !== c) {
        const nr = pos.r + Math.sign(r - pos.r);
        const nc = pos.c + Math.sign(c - pos.c);
        const other = this.grid[nr][nc];
        this.grid[pos.r][pos.c] = other;
        this.grid[nr][nc] = held;
        this.placeOrb(other, pos.r, pos.c);
        pos = { r: nr, c: nc };
        if (!moved) {
          moved = true;
          startT = performance.now();
          this.$timer.classList.add('on');
        }
        Sound.tick();
      }
    });
    b.addEventListener('pointerup', ev => { if (ev.pointerId === pid) finish(); });
    b.addEventListener('pointercancel', ev => { if (ev.pointerId === pid) finish(); });
  }

  findGroups() {
    const mark = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
    const g = this.grid;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS - 2; c++) {
        const a = g[r][c] && g[r][c].attr;
        if (a && g[r][c + 1] && g[r][c + 1].attr === a && g[r][c + 2] && g[r][c + 2].attr === a) {
          mark[r][c] = mark[r][c + 1] = mark[r][c + 2] = true;
        }
      }
    }
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS - 2; r++) {
        const a = g[r][c] && g[r][c].attr;
        if (a && g[r + 1][c] && g[r + 1][c].attr === a && g[r + 2][c] && g[r + 2][c].attr === a) {
          mark[r][c] = mark[r + 1][c] = mark[r + 2][c] = true;
        }
      }
    }
    const seen = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
    const groups = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!mark[r][c] || seen[r][c]) continue;
        const attr = g[r][c].attr;
        const cells = [];
        const stack = [[r, c]];
        seen[r][c] = true;
        while (stack.length) {
          const [y, x] = stack.pop();
          cells.push([y, x]);
          for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const ny = y + dy, nx = x + dx;
            if (ny < 0 || nx < 0 || ny >= ROWS || nx >= COLS) continue;
            if (seen[ny][nx] || !mark[ny][nx] || g[ny][nx].attr !== attr) continue;
            seen[ny][nx] = true;
            stack.push([ny, nx]);
          }
        }
        // 由上而下、由左而右的順序消除
        cells.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        groups.push({ attr, cells, n: cells.length, enh: cells.filter(([y, x]) => g[y][x].enh).length });
      }
    }
    // 先消除下方的（看起來比較自然）
    groups.sort((a, b) => b.cells[b.cells.length - 1][0] - a.cells[a.cells.length - 1][0]);
    return groups;
  }

  async resolveBoard() {
    const all = [];
    let combo = 0;
    for (;;) {
      const groups = this.findGroups();
      if (!groups.length) break;
      for (const gr of groups) {
        combo++;
        all.push(gr);
        for (const [r, c] of gr.cells) this.grid[r][c].el.classList.add('pop');
        this.showCombo(combo);
        Sound.combo(combo);
        await sleep(230);
        for (const [r, c] of gr.cells) {
          const o = this.grid[r][c];
          if (o) { o.el.remove(); this.grid[r][c] = null; }
        }
      }
      await this.dropAndFill();
      await sleep(260);
    }
    return { groups: all, combos: combo };
  }

  async dropAndFill() {
    for (let c = 0; c < COLS; c++) {
      let write = ROWS - 1;
      for (let r = ROWS - 1; r >= 0; r--) {
        const o = this.grid[r][c];
        if (o) {
          if (write !== r) { this.grid[write][c] = o; this.grid[r][c] = null; }
          write--;
        }
      }
      let k = 1;
      for (let r = write; r >= 0; r--) {
        const o = this.makeOrb(this.randOrb(), false);
        o.el.style.transition = 'none';
        this.placeOrb(o, -k, c);
        k++;
        this.grid[r][c] = o;
      }
    }
    void this.$board.offsetHeight;
    await sleep(20);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const o = this.grid[r][c];
      o.el.style.transition = '';
      this.placeOrb(o, r, c);
    }
  }

  showCombo(n) {
    this.$combo.innerHTML = `<b>${n}</b> Combo`;
    this.$combo.classList.remove('show');
    void this.$combo.offsetWidth;
    this.$combo.classList.add('show');
  }

  /* ---------------- 回合流程 ---------------- */
  async afterMove() {
    this.busy = true;
    const hpPct = this.hp / this.maxHp * 100;
    const { groups, combos } = await this.resolveBoard();
    if (combos > 0) await this.playerAttack(groups, combos, hpPct);
    // 回合結束：增益倒數
    this.buffs.forEach(b => b.turns--);
    this.buffs = this.buffs.filter(b => b.turns > 0);
    this.timeBuffs.forEach(b => b.turns--);
    this.timeBuffs = this.timeBuffs.filter(b => b.turns > 0);
    this.turn++;

    if (this.alive().length === 0) {
      await sleep(400);
      if (this.waveIdx + 1 < this.stage.waves.length) {
        this.tickSkills();
        this.startWave(this.waveIdx + 1);
      } else {
        this.finish(true);
      }
      return;
    }
    await this.enemyPhase();
    if (this.hp <= 0) { this.finish(false); return; }
    this.tickSkills();
    this.renderHp();
    this.busy = false;
  }

  tickSkills() {
    for (const m of this.team) if (m.cd > 0) m.cd--;
    this.renderTeam();
  }

  async playerAttack(groups, combos, hpPct) {
    const by = {};
    for (const g of groups) {
      const f = (1 + (g.n - 3) * 0.25) * (1 + 0.1 * g.enh);
      if (!by[g.attr]) by[g.attr] = { F: 0, aoe: false };
      by[g.attr].F += f;
      if (g.n >= 5) by[g.attr].aoe = true;
    }
    const colors = ELEMENTS.filter(a => by[a]).length;
    const comboMult = 1 + (combos - 1) * 0.25;
    const gAtk = this.globalAtk(combos, colors, hpPct);

    const attacks = [];
    for (const m of this.members) {
      if (!m || !by[m.card.attr]) continue;
      const d = m.atk * by[m.card.attr].F * comboMult * this.memberMult('atk', m) * gAtk * this.buffMult(m);
      attacks.push({ m, raw: d, attr: m.card.attr, aoe: by[m.card.attr].aoe });
    }

    if (gAtk > 1) this.banner(`攻擊力 ×${Math.round(gAtk * 100) / 100}`, 'mult');

    for (const a of attacks) {
      if (!this.alive().length) break;
      const tmEl = this.$team.querySelector(`.tm[data-slot="${a.m.slot}"]`);
      if (tmEl) { tmEl.classList.remove('attack'); void tmEl.offsetWidth; tmEl.classList.add('attack'); }
      const targets = a.aoe ? this.alive() : [this.currentTarget()];
      for (const e of targets) this.hitEnemy(e, a.raw, a.attr, { combos });
      Sound.hit();
      await sleep(170);
    }

    // 回復
    let heal = 0;
    if (by.h) {
      const rcv = this.team.reduce((s, m) => s + m.rcv * this.memberMult('rcv', m), 0);
      heal += rcv * by.h.F * comboMult;
    }
    heal += this.maxHp * this.regenPct() / 100;
    if (heal > 0 && this.hp < this.maxHp) {
      heal = Math.round(heal);
      this.hp = Math.min(this.maxHp, this.hp + heal);
      this.floatText(this.root.querySelector('.b-hp'), '+' + heal, 'heal');
      Sound.heal();
    }
    this.renderHp();
    await sleep(250);
    await this.cleanupDead();
  }

  hitEnemy(e, raw, attr, opts) {
    if (e.dead) return;
    const absorb = e.traits.find(t => t.t === 'absorb' && t.attrs.includes(attr));
    if (absorb && !opts.ignoreAbsorb) {
      const h = Math.round(raw);
      e.hp = Math.min(e.maxHp, e.hp + h);
      this.floatText(e.el, '吸收 +' + h, 'absorb');
      this.updateEnemy(e);
      return;
    }
    const shield = e.traits.find(t => t.t === 'comboShield');
    if (shield && !opts.ignoreShield && opts.combos < shield.n) {
      this.floatText(e.el, '無效', 'miss');
      return;
    }
    const eff = attrEffect(attr, e.attr);
    let d = raw * eff;
    if (!opts.ignoreDef && this.defBreak <= 0) d -= e.def;
    d = Math.max(1, Math.floor(d));
    e.hp -= d;
    this.floatText(e.el, d.toLocaleString(), `dmg c-${attr} ${eff > 1 ? 'crit' : eff < 1 ? 'weak' : ''}`);
    e.el.classList.remove('hit'); void e.el.offsetWidth; e.el.classList.add('hit');
    if (e.hp <= 0) { e.hp = 0; e.dead = true; }
    this.updateEnemy(e);
  }

  async cleanupDead() {
    for (const e of this.enemies) {
      if (e.dead && !e.el.classList.contains('dead')) {
        e.el.classList.add('dead');
        // 掉落
        const chance = e.boss ? 0.12 : 0.18;
        if (Math.random() < chance) {
          this.drops.push(e.card);
          this.floatText(e.el, '掉落！', 'drop');
        }
      }
    }
  }

  async enemyPhase() {
    await sleep(200);
    for (const e of this.alive()) {
      e.cd--;
      if (e.cd <= 0) {
        e.cd = e.cdMax;
        let dmg = e.atk * (this.isEnraged(e) ? e.traits.find(t => t.t === 'enrage').mult : 1);
        dmg = Math.round(dmg * this.damageTakenFactor());
        e.el.classList.remove('lunge'); void e.el.offsetWidth; e.el.classList.add('lunge');
        await sleep(220);
        this.hp -= dmg;
        this.root.classList.remove('shake'); void this.root.offsetWidth; this.root.classList.add('shake');
        this.floatText(this.root.querySelector('.b-hp'), '-' + dmg, 'hurt');
        Sound.hurt();
        this.renderHp();
        await sleep(300);
        if (this.hp <= 0) break;
      }
      this.updateEnemy(e);
    }
    this.shields.forEach(s => s.turns--);
    this.shields = this.shields.filter(s => s.turns > 0);
    if (this.defBreak > 0) this.defBreak--;
    this.enemies.forEach(e => this.updateEnemy(e));
  }

  /* ---------------- 主動技能 ---------------- */
  showMember(slot) {
    const m = this.members[slot];
    if (!m) return;
    const c = m.card;
    const ready = m.cd <= 0 && !this.busy;
    const isLeader = slot === 0 || slot === 5;
    UI.modal(`
      <div class="skill-pop attr-${c.attr}">
        <div class="sp-head">
          <img src="${cardIcon(c.id)}" alt="">
          <div>
            <div class="sp-name">${c.name}</div>
            <div class="sp-sub">${'★'.repeat(c.rarity)}　Lv.${m.lv}　${ATTRS[c.attr].name}・${c.race}</div>
            <div class="sp-sub">攻擊 ${m.atk}　回復 ${m.rcv}</div>
          </div>
        </div>
        <div class="sk-box active"><b>主動技能</b>　CD ${m.cdMax}<p>${describeActive(c.active)}</p></div>
        <div class="sk-box ${isLeader ? 'on' : 'off'}"><b>隊長技能</b>${isLeader ? '' : '（未生效）'}<p>${describeLeader(c.leader)}</p></div>
        <div class="row">
          <button class="btn ghost" data-close>關閉</button>
          <button class="btn gold" data-use ${ready ? '' : 'disabled'}>${m.cd > 0 ? `還需 ${m.cd} 回合` : '發動技能'}</button>
        </div>
      </div>`, (box) => {
      const btn = box.querySelector('[data-use]');
      btn.onclick = () => { UI.closeModal(); this.useSkill(m); };
    });
  }

  async useSkill(m) {
    if (m.cd > 0 || this.busy) return;
    this.busy = true;
    m.cd = m.cdMax;
    this.renderTeam();
    this.banner(m.card.name.split(' ').pop() + '・技能發動', 'skill');
    Sound.skill();
    const all = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) all.push(this.grid[r][c]);
    for (const e of m.card.active.fx) {
      switch (e.t) {
        case 'convert':
          for (const o of all) if (e.from.includes(o.attr)) this.setOrb(o, e.to, false);
          break;
        case 'board': {
          const list = [];
          for (let i = 0; i < all.length; i++) list.push(e.attrs[i % e.attrs.length]);
          list.sort(() => Math.random() - 0.5);
          all.forEach((o, i) => this.setOrb(o, list[i], false));
          break;
        }
        case 'spawn': {
          const cand = all.filter(o => o.attr !== e.attr).sort(() => Math.random() - 0.5).slice(0, e.n);
          for (const o of cand) this.setOrb(o, e.attr, false);
          break;
        }
        case 'enhance':
          for (const o of all) if (o.attr === e.attr) this.setOrb(o, o.attr, true);
          break;
        case 'refresh':
          for (const o of all) this.setOrb(o, this.randOrb(), false);
          break;
        case 'heal': {
          const h = Math.round(this.maxHp * e.pct / 100);
          this.hp = Math.min(this.maxHp, this.hp + h);
          this.floatText(this.root.querySelector('.b-hp'), '+' + h, 'heal');
          break;
        }
        case 'selfdmg': {
          const d = Math.min(this.hp - 1, Math.round(this.hp * e.pct / 100));
          this.hp -= d;
          this.floatText(this.root.querySelector('.b-hp'), '-' + d, 'hurt');
          break;
        }
        case 'buff': this.buffs.push({ attr: e.attr, race: e.race, mult: e.mult, turns: e.turns }); break;
        case 'shield': this.shields.push({ pct: e.pct, turns: e.turns }); break;
        case 'timebuff': this.timeBuffs.push({ sec: e.sec, turns: e.turns }); break;
        case 'defbreak': this.defBreak = Math.max(this.defBreak, e.turns); break;
        case 'delay':
          for (const en of this.alive()) { en.cd += e.turns; this.updateEnemy(en); }
          break;
        case 'gravity':
          for (const en of this.alive()) {
            const d = Math.floor(en.hp * e.pct / 100);
            en.hp -= d;
            this.floatText(en.el, d.toLocaleString(), 'dmg grav');
            this.updateEnemy(en);
          }
          break;
        case 'nuke':
          for (const en of this.alive()) this.hitEnemy(en, m.atk * e.mult * this.memberMult('atk', m), e.attr, { ignoreShield: true, ignoreDef: true });
          break;
      }
    }
    this.renderHp();
    await sleep(450);
    await this.cleanupDead();
    if (this.alive().length === 0) {
      await sleep(300);
      if (this.waveIdx + 1 < this.stage.waves.length) this.startWave(this.waveIdx + 1);
      else this.finish(true);
      return;
    }
    this.busy = false;
  }

  askQuit() {
    UI.modal(`
      <h3>放棄戰鬥？</h3>
      <p>放棄後不會獲得任何獎勵。</p>
      <div class="row"><button class="btn ghost" data-close>繼續戰鬥</button><button class="btn red" data-q>放棄</button></div>`,
      box => { box.querySelector('[data-q]').onclick = () => { UI.closeModal(); this.onEnd({ quit: true }); }; });
  }

  finish(win) {
    this.busy = true;
    if (win) Sound.win(); else Sound.lose();
    this.onEnd({ win, turns: this.turn, drops: this.drops });
  }
}
