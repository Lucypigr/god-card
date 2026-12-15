/* ============================================================
 *  主程式：存檔、各畫面、召喚、強化進化
 * ============================================================ */

const SAVE_KEY = 'godcard_save_v1';
const STARTERS = [5, 1, 9, 13, 17, 96, 98, 100, 102, 104];

function newSave() {
  const owned = {};
  for (const id of STARTERS) owned[id] = { lv: 1, exp: 0 };
  return { v: 1, gems: 30, coins: 1000, owned, team: [5, 1, 9, 13, 17, 98], cleared: {}, sound: true };
}
let SAVE;
function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s && s.v === 1) { SAVE = s; return; }
  } catch (e) {}
  SAVE = newSave();
}
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) {} }

/* ---------------- 音效（WebAudio 合成） ---------------- */
const Sound = (() => {
  let ctx = null;
  const tone = (freq, dur, type = 'sine', vol = 0.08, slide = 0) => {
    if (!SAVE || !SAVE.sound) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = freq;
      if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, ctx.currentTime + dur);
      g.gain.setValueAtTime(vol, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + dur);
    } catch (e) {}
  };
  return {
    tick: () => tone(880, 0.04, 'square', 0.025),
    combo: n => tone(440 * Math.pow(1.122, Math.min(n, 16)), 0.18, 'triangle', 0.09),
    hit: () => tone(180, 0.12, 'sawtooth', 0.05, 0.5),
    hurt: () => tone(120, 0.3, 'square', 0.07, 0.5),
    heal: () => tone(660, 0.25, 'sine', 0.06, 1.5),
    skill: () => { tone(523, 0.15, 'triangle', 0.08); setTimeout(() => tone(784, 0.25, 'triangle', 0.08), 120); },
    win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.08), i * 130)),
    lose: () => [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'sine', 0.08), i * 200)),
    pull: () => tone(300, 0.6, 'sine', 0.06, 3),
  };
})();

/* ---------------- 共用 UI ---------------- */
const UI = {
  modal(html, setup, cls) {
    const m = document.getElementById('modal');
    m.className = 'modal-bg ' + (cls || '');
    m.innerHTML = `<div class="modal">${html}</div>`;
    m.onclick = (e) => { if (e.target === m) UI.closeModal(); };
    m.querySelectorAll('[data-close]').forEach(b => (b.onclick = () => UI.closeModal()));
    if (setup) setup(m.querySelector('.modal'));
  },
  closeModal() {
    const m = document.getElementById('modal');
    m.className = 'hidden';
    m.innerHTML = '';
  },
  toast(text) {
    const t = document.getElementById('toast');
    t.textContent = text;
    t.className = 'show';
    clearTimeout(UI._t);
    UI._t = setTimeout(() => (t.className = ''), 1800);
  },
};

function stars(n) { return `<span class="stars">${'★'.repeat(n)}</span>`; }

function cardTile(id, opts = {}) {
  const c = CARDS[id];
  const own = SAVE.owned[id];
  const lv = own ? own.lv : null;
  const locked = opts.dex && !own;
  return `<div class="tile attr-${c.attr} r${c.rarity} ${locked ? 'locked' : ''} ${opts.cls || ''}" data-id="${id}">
    <img src="${cardIcon(id)}" alt="" loading="lazy">
    <span class="tile-attr">${ATTRS[c.attr].name}</span>
    ${lv ? `<span class="tile-lv">${lv >= c.maxLv ? 'MAX' : 'Lv' + lv}</span>` : ''}
    ${opts.badge ? `<span class="tile-badge">${opts.badge}</span>` : ''}
    <span class="tile-stars">${'★'.repeat(c.rarity)}</span>
  </div>`;
}

function topBar(title, back) {
  return `<div class="topbar">
    ${back ? `<button class="back" data-go="${back}">‹</button>` : '<span class="logo">GOD CARD</span>'}
    <div class="tb-title">${title || ''}</div>
    <div class="res"><span class="gem">◆ ${SAVE.gems}</span><span class="coin">● ${SAVE.coins.toLocaleString()}</span></div>
  </div>`;
}

function teamStats(team) {
  const leaders = [];
  if (team[0]) leaders.push(...CARDS[team[0]].leader);
  if (team[5]) leaders.push(...CARDS[team[5]].leader);
  let hp = 0, atk = 0, rcv = 0;
  for (const id of team) {
    if (!id) continue;
    const c = CARDS[id];
    const s = statAt(c, (SAVE.owned[id] || { lv: 1 }).lv);
    let kh = 1;
    for (const l of leaders) if (l.t === 'hp' && (!l.attr || l.attr === c.attr) && (!l.race || l.race === c.race)) kh *= l.mult;
    hp += s.hp * kh; atk += s.atk; rcv += s.rcv;
  }
  return { hp: Math.round(hp), atk, rcv };
}

/* ---------------- 畫面路由 ---------------- */
const App = {
  screen: 'home',
  cardsTab: 'own',
  cardsFilter: 'all',
  go(screen) { this.screen = screen; this.render(); },
  render() {
    const root = document.getElementById('screen');
    root.className = 'screen-' + this.screen;
    switch (this.screen) {
      case 'home': return Screens.home(root);
      case 'stages': return Screens.stages(root);
      case 'team': return Screens.team(root);
      case 'cards': return Screens.cards(root);
      case 'summon': return Screens.summon(root);
    }
  },
};

document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-go]');
  if (g) App.go(g.dataset.go);
});

const Screens = {
  /* ---------- 首頁 ---------- */
  home(root) {
    const lead = SAVE.team[0];
    const clearedN = Object.keys(SAVE.cleared).length;
    root.innerHTML = `
      ${topBar('', null)}
      <div class="home">
        <div class="home-hero attr-${CARDS[lead].attr}">
          <img src="${cardImg(lead)}" alt="">
          <div class="home-title"><h1>神卡轉珠</h1><p>GOD CARD PUZZLE</p></div>
        </div>
        <div class="home-progress">冒險進度 ${clearedN} / ${STAGES.length}　・　收集 ${Object.keys(SAVE.owned).length} / ${CARD_IDS.length}</div>
        <div class="home-menu">
          <button class="menu-btn big" data-go="stages"><span>⚔</span>冒險</button>
          <button class="menu-btn" data-go="team"><span>♛</span>隊伍</button>
          <button class="menu-btn" data-go="cards"><span>▤</span>卡片</button>
          <button class="menu-btn" data-go="summon"><span>✦</span>召喚</button>
          <button class="menu-btn" id="btn-settings"><span>⚙</span>設定</button>
        </div>
      </div>`;
    root.querySelector('#btn-settings').onclick = () => Screens.settings();
  },

  settings() {
    UI.modal(`
      <h3>設定</h3>
      <div class="set-list">
        <button class="btn" id="s-sound">音效：${SAVE.sound ? '開' : '關'}</button>
        <button class="btn" id="s-help">遊戲說明</button>
        <button class="btn ghost" id="s-unlock">測試：解鎖全部卡片（滿級）</button>
        <button class="btn red" id="s-reset">重置存檔</button>
      </div>
      <button class="btn ghost" data-close>關閉</button>`, box => {
      box.querySelector('#s-sound').onclick = () => { SAVE.sound = !SAVE.sound; persist(); Screens.settings(); };
      box.querySelector('#s-help').onclick = () => Screens.help();
      box.querySelector('#s-unlock').onclick = () => {
        for (const id of CARD_IDS) SAVE.owned[id] = { lv: CARDS[id].maxLv, exp: 0 };
        SAVE.gems += 500; SAVE.coins += 100000;
        persist(); UI.closeModal(); UI.toast('已解鎖全部卡片'); App.render();
      };
      box.querySelector('#s-reset').onclick = () => {
        UI.modal(`<h3>確定重置？</h3><p>所有進度都會消失。</p>
          <div class="row"><button class="btn ghost" data-close>取消</button><button class="btn red" id="s-yes">重置</button></div>`, b2 => {
          b2.querySelector('#s-yes').onclick = () => { SAVE = newSave(); persist(); UI.closeModal(); App.go('home'); };
        });
      };
    });
  },

  help() {
    UI.modal(`
      <h3>遊戲說明</h3>
      <div class="help">
        <p><b>轉珠</b>：按住任一顆符石拖動，在時限內可任意移動，經過的符石會跟著交換位置。放開後，橫或直連成 3 顆以上同色符石即可消除，連在一起的同色符石算 1 Combo。消除後掉落的新符石再連成也算 Combo。</p>
        <p><b>攻擊</b>：每個成員依自己屬性的符石消除量攻擊。Combo 越多傷害越高；一次消除 5 顆以上同色符石時，該屬性成員改為攻擊全體敵人。心符石會回復生命力。</p>
        <p><b>強化符石</b>：有光環的符石，每顆增加該組 10% 傷害。</p>
        <p><b>屬性相剋</b>：水 → 火 → 木 → 水（2 倍傷害，反向 0.5 倍）；光、暗互剋。</p>
        <p><b>隊長技能</b>：隊伍第 1 格（隊長）與第 6 格（戰友）的隊長技能都會生效。</p>
        <p><b>主動技能</b>：點擊成員頭像查看技能；CD 歸零後即可發動，不消耗回合。</p>
        <p><b>敵人</b>：頭上數字是攻擊倒數。點擊敵人可以鎖定攻擊目標，再點一次可查看詳細資料。</p>
        <p><b>成長</b>：通關可得金幣、經驗與魔石；滿級後可花金幣進化成下一階段。敵人有機率掉落卡片。</p>
      </div>
      <button class="btn" data-close>了解</button>`);
  },

  /* ---------- 關卡 ---------- */
  stages(root) {
    const unlockedUpTo = (() => {
      let i = 0;
      while (i < STAGES.length && SAVE.cleared[i]) i++;
      return i;
    })();
    root.innerHTML = `
      ${topBar('冒險', 'home')}
      <div class="stage-list">
        ${CHAPTERS.map((ch, ci) => {
          const sts = STAGES.filter(s => s.chapter === ci);
          const chLocked = sts[0].id > unlockedUpTo;
          return `<div class="chapter ${chLocked ? 'locked' : ''}" style="--bg1:${ch.bg[0]};--bg2:${ch.bg[1]}">
            <div class="ch-head"><span class="ch-num">第 ${ci + 1} 章</span><span class="ch-name">${ch.name}</span>
              <img class="ch-boss" src="${cardIcon(sts[4].waves[sts[4].waves.length - 1].slice(-1)[0].card)}" alt=""></div>
            <div class="ch-stages">
            ${sts.map(s => {
              const lock = s.id > unlockedUpTo;
              const done = SAVE.cleared[s.id];
              return `<button class="st-btn ${lock ? 'locked' : ''} ${done ? 'done' : ''}" data-stage="${s.id}" ${lock ? 'disabled' : ''}>
                <span class="attr-dot attr-${s.focus}"></span>
                <span class="st-num">${ci + 1}-${s.num}</span>
                <span class="st-name">${lock ? '？？？' : s.name}</span>
                <span class="st-mark">${done ? '✔' : lock ? '🔒' : 'NEW'}</span>
              </button>`;
            }).join('')}
            </div>
          </div>`;
        }).join('')}
      </div>`;
    root.querySelectorAll('[data-stage]').forEach(b => (b.onclick = () => Screens.stagePreview(STAGES[+b.dataset.stage])));
    const cur = root.querySelector(`[data-stage="${Math.min(unlockedUpTo, STAGES.length - 1)}"]`);
    if (cur) cur.scrollIntoView({ block: 'center' });
  },

  stagePreview(st) {
    const first = !SAVE.cleared[st.id];
    const ts = teamStats(SAVE.team);
    UI.modal(`
      <h3>${st.chapter + 1}-${st.num}　${st.name}</h3>
      <div class="waves">
        ${st.waves.map((w, i) => `<div class="wave-row"><span>W${i + 1}</span>${w.map(e =>
          `<div class="mini attr-${CARDS[e.card].attr} ${e.boss ? 'boss' : ''}"><img src="${cardIcon(e.card)}" alt=""></div>`).join('')}</div>`).join('')}
      </div>
      <div class="reward">獎勵：● ${st.coins}　EXP ${st.exp}${first ? `　<b>首通 ◆ ${st.gems}</b>` : ''}</div>
      <div class="pv-team">${SAVE.team.map(id => id ? `<img src="${cardIcon(id)}" class="attr-${CARDS[id].attr}" alt="">` : '<i></i>').join('')}</div>
      <div class="reward">隊伍生命力 ${ts.hp.toLocaleString()}</div>
      <div class="row"><button class="btn ghost" data-go="team" data-close>編輯隊伍</button><button class="btn gold" id="go">出發</button></div>`, box => {
      box.querySelector('#go').onclick = () => { UI.closeModal(); startBattle(st); };
      box.querySelector('[data-go="team"]').onclick = () => { UI.closeModal(); App.go('team'); };
    });
  },

  /* ---------- 隊伍 ---------- */
  team(root) {
    const ts = teamStats(SAVE.team);
    const labels = ['隊長', '成員', '成員', '成員', '成員', '戰友'];
    root.innerHTML = `
      ${topBar('隊伍編成', 'home')}
      <div class="team-page">
        <div class="team-slots">
          ${SAVE.team.map((id, i) => `<div class="slot" data-slot="${i}">
            <div class="slot-label ${i === 0 || i === 5 ? 'lead' : ''}">${labels[i]}</div>
            ${id ? cardTile(id) : '<div class="tile empty">＋</div>'}
          </div>`).join('')}
        </div>
        <div class="team-stats">
          <div><span>生命力</span><b>${ts.hp.toLocaleString()}</b></div>
          <div><span>總攻擊</span><b>${ts.atk.toLocaleString()}</b></div>
          <div><span>總回復</span><b>${ts.rcv.toLocaleString()}</b></div>
        </div>
        <div class="lead-box">
          <h4>隊長技能 <small>${SAVE.team[0] ? CARDS[SAVE.team[0]].name : ''}</small></h4>
          <p>${SAVE.team[0] ? describeLeader(CARDS[SAVE.team[0]].leader) : '—'}</p>
          <h4>戰友技能 <small>${SAVE.team[5] ? CARDS[SAVE.team[5]].name : ''}</small></h4>
          <p>${SAVE.team[5] ? describeLeader(CARDS[SAVE.team[5]].leader) : '—'}</p>
        </div>
        <p class="hint">點擊格子更換成員。隊長（第 1 格）與戰友（第 6 格）的隊長技能會同時生效。</p>
      </div>`;
    root.querySelectorAll('.slot').forEach(s => (s.onclick = () => Screens.pickCard(+s.dataset.slot)));
  },

  pickCard(slot) {
    const ids = Object.keys(SAVE.owned).map(Number).sort((a, b) => CARDS[b].rarity - CARDS[a].rarity || a - b);
    UI.modal(`
      <h3>選擇${slot === 0 ? '隊長' : slot === 5 ? '戰友' : '成員'}</h3>
      <div class="pick-grid">
        ${slot !== 0 ? '<div class="tile empty" data-id="0">移除</div>' : ''}
        ${ids.map(id => cardTile(id, { badge: SAVE.team.includes(id) ? '隊伍中' : '' })).join('')}
      </div>
      <button class="btn ghost" data-close>取消</button>`, box => {
      box.querySelectorAll('.tile[data-id]').forEach(t => (t.onclick = () => {
        const id = +t.dataset.id || null;
        const team = SAVE.team;
        const existing = id ? team.indexOf(id) : -1;
        if (existing >= 0) { team[existing] = team[slot]; }
        team[slot] = id;
        if (!team[0]) { UI.toast('隊長不可為空'); return; }
        persist(); UI.closeModal(); App.render();
      }));
    }, 'wide');
  },

  /* ---------- 卡片 ---------- */
  cards(root) {
    const dex = App.cardsTab === 'dex';
    const f = App.cardsFilter;
    let ids = dex ? CARD_IDS : Object.keys(SAVE.owned).map(Number).sort((a, b) => a - b);
    if (f !== 'all') ids = ids.filter(id => CARDS[id].attr === f);
    root.innerHTML = `
      ${topBar('卡片', 'home')}
      <div class="cards-page">
        <div class="tabs">
          <button class="${!dex ? 'on' : ''}" data-tab="own">我的卡片 (${Object.keys(SAVE.owned).length})</button>
          <button class="${dex ? 'on' : ''}" data-tab="dex">圖鑑 (${CARD_IDS.length})</button>
        </div>
        <div class="filters">
          <button class="${f === 'all' ? 'on' : ''}" data-f="all">全部</button>
          ${ELEMENTS.map(a => `<button class="attr-${a} ${f === a ? 'on' : ''}" data-f="${a}">${ATTRS[a].name}</button>`).join('')}
        </div>
        <div class="card-grid">${ids.map(id => cardTile(id, { dex })).join('')}</div>
      </div>`;
    root.querySelectorAll('[data-tab]').forEach(b => (b.onclick = () => { App.cardsTab = b.dataset.tab; App.render(); }));
    root.querySelectorAll('[data-f]').forEach(b => (b.onclick = () => { App.cardsFilter = b.dataset.f; App.render(); }));
    root.querySelectorAll('.card-grid .tile').forEach(t => (t.onclick = () => Screens.cardDetail(+t.dataset.id)));
  },

  cardDetail(id) {
    const c = CARDS[id];
    const own = SAVE.owned[id];
    const lv = own ? own.lv : 1;
    const s = statAt(c, lv);
    const isMax = own && lv >= c.maxLv;
    const need = own && !isMax ? expToNext(lv) - own.exp : 0;
    let toMax = 0;
    if (own && !isMax) { toMax = need; for (let l = lv + 1; l < c.maxLv; l++) toMax += expToNext(l); }
    const ec = evoCost(c);
    UI.modal(`
      <div class="detail attr-${c.attr}">
        <div class="dt-art"><img src="${cardImg(id)}" alt=""><span class="dt-no">No.${pad4(id)}</span></div>
        <div class="dt-name">${c.name}</div>
        <div class="dt-sub">${stars(c.rarity)}　<span class="attr-dot attr-${c.attr}"></span>${ATTRS[c.attr].name}屬性・${c.race}</div>
        ${own ? `<div class="dt-lv">Lv.${lv} / ${c.maxLv}${!isMax ? `<div class="exp"><div style="width:${own.exp / expToNext(lv) * 100}%"></div></div>` : ' <b>MAX</b>'}</div>` : '<div class="dt-lv off">未擁有</div>'}
        <div class="dt-stats">
          <div><span>生命</span><b>${s.hp}</b></div><div><span>攻擊</span><b>${s.atk}</b></div><div><span>回復</span><b>${s.rcv}</b></div>
        </div>
        <div class="sk-box"><b>隊長技能</b><p>${describeLeader(c.leader)}</p></div>
        <div class="sk-box active"><b>主動技能</b>　CD ${c.active.cd}<p>${describeActive(c.active)}</p></div>
        <div class="chain">${c.chain.map((cid, i) => `${i ? '<span class="arrow">›</span>' : ''}<div class="mini attr-${CARDS[cid].attr} ${cid === id ? 'cur' : ''} ${SAVE.owned[cid] ? '' : 'dim'}" data-cid="${cid}"><img src="${cardIcon(cid)}" alt=""></div>`).join('')}</div>
        ${own ? `<div class="row">
          ${!isMax ? `<button class="btn" id="lv1" ${SAVE.coins < need ? 'disabled' : ''}>升 1 級 <small>● ${need}</small></button>
                     <button class="btn" id="lvmax" ${SAVE.coins < toMax ? 'disabled' : ''}>升到滿級 <small>● ${toMax}</small></button>` : ''}
          ${isMax && c.evo ? `<button class="btn gold" id="evo" ${SAVE.coins < ec ? 'disabled' : ''}>進化 <small>● ${ec}</small></button>` : ''}
        </div>` : ''}
        ${own && !isMax && c.evo ? `<p class="hint">達到滿級後可進化為「${CARDS[c.evo].name}」</p>` : ''}
        <button class="btn ghost" data-close>關閉</button>
      </div>`, box => {
      box.querySelectorAll('[data-cid]').forEach(m => (m.onclick = () => Screens.cardDetail(+m.dataset.cid)));
      const lv1 = box.querySelector('#lv1'), lvm = box.querySelector('#lvmax'), evo = box.querySelector('#evo');
      if (lv1) lv1.onclick = () => { SAVE.coins -= need; addExp(id, need); persist(); Screens.cardDetail(id); App.render(); };
      if (lvm) lvm.onclick = () => { SAVE.coins -= toMax; addExp(id, toMax); persist(); Screens.cardDetail(id); App.render(); };
      if (evo) evo.onclick = () => {
        SAVE.coins -= ec;
        const nid = evolve(id);
        persist();
        Screens.evolveAnim(id, nid);
        App.render();
      };
    }, 'wide');
  },

  evolveAnim(from, to) {
    Sound.win();
    UI.modal(`
      <div class="evo-anim">
        <img class="evo-from" src="${cardImg(from)}" alt="">
        <img class="evo-to" src="${cardImg(to)}" alt="">
        <div class="evo-flash"></div>
      </div>
      <h3>進化成功！</h3>
      <p class="center">${CARDS[from].name} → <b>${CARDS[to].name}</b></p>
      <div class="row"><button class="btn" data-close>好</button><button class="btn gold" id="see">查看</button></div>`,
      box => { box.querySelector('#see').onclick = () => Screens.cardDetail(to); });
  },

  /* ---------- 召喚 ---------- */
  summon(root) {
    root.innerHTML = `
      ${topBar('召喚', 'home')}
      <div class="summon-page">
        <div class="summon-altar">
          <div class="altar-ring"></div>
          <div class="altar-cards">
            ${[1, 25, 86, 13, 33].map((id, i) => `<img src="${cardImg(id)}" style="--i:${i}" alt="">`).join('')}
          </div>
        </div>
        <h2>神卡召喚</h2>
        <p class="hint">可召喚所有卡片的初階型態。重複獲得的卡片會轉為該卡的經驗值。</p>
        <div class="rates">
          ${[['神獸', 'beast'], ['英雄', 'hero'], ['魔女', 'witch'], ['幻獸', 'pet'], ['精靈・龍族・獸類', 'spirit'], ['哥布林', 'goblin'], ['史萊姆', 'slime']].map(([n, k]) => {
            const total = SUMMON_POOL.reduce((s, p) => s + p.w, 0);
            const w = SUMMON_POOL.filter(p => {
              const fam = CARDS[p.id].fam;
              return k === 'spirit' ? ['spirit', 'lizard', 'wolf'].includes(fam) : fam === k;
            }).reduce((s, p) => s + p.w, 0);
            return `<span>${n} ${(w / total * 100).toFixed(1)}%</span>`;
          }).join('')}
        </div>
        <div class="row">
          <button class="btn gold" id="pull1" ${SAVE.gems < 5 ? 'disabled' : ''}>單抽 <small>◆ 5</small></button>
          <button class="btn gold" id="pull10" ${SAVE.gems < 45 ? 'disabled' : ''}>十連抽 <small>◆ 45</small></button>
        </div>
      </div>`;
    root.querySelector('#pull1').onclick = () => doSummon(1, 5);
    root.querySelector('#pull10').onclick = () => doSummon(10, 45);
  },
};

/* ---------------- 成長邏輯 ---------------- */
function addExp(id, amount) {
  const o = SAVE.owned[id];
  if (!o) return;
  const c = CARDS[id];
  o.exp += amount;
  while (o.lv < c.maxLv && o.exp >= expToNext(o.lv)) { o.exp -= expToNext(o.lv); o.lv++; }
  if (o.lv >= c.maxLv) o.exp = 0;
}

function evolve(id) {
  const c = CARDS[id];
  const nid = c.evo;
  delete SAVE.owned[id];
  if (!SAVE.owned[nid]) SAVE.owned[nid] = { lv: 1, exp: 0 };
  SAVE.team = SAVE.team.map(t => (t === id ? nid : t));
  // 去除重複
  SAVE.team = SAVE.team.map((t, i) => (t && SAVE.team.indexOf(t) !== i ? null : t));
  return nid;
}

function gainCard(id) {
  if (SAVE.owned[id]) { addExp(id, CARDS[id].rarity * 120); return false; }
  SAVE.owned[id] = { lv: 1, exp: 0 };
  return true;
}

function doSummon(n, cost) {
  if (SAVE.gems < cost) return;
  SAVE.gems -= cost;
  const total = SUMMON_POOL.reduce((s, p) => s + p.w, 0);
  const res = [];
  for (let i = 0; i < n; i++) {
    let r = Math.random() * total;
    let pick = SUMMON_POOL[0];
    for (const p of SUMMON_POOL) { r -= p.w; if (r <= 0) { pick = p; break; } }
    res.push({ id: pick.id, isNew: gainCard(pick.id) });
  }
  persist();
  Sound.pull();
  UI.modal(`
    <h3>召喚結果</h3>
    <div class="pull-grid ${n === 1 ? 'single' : ''}">
      ${res.map((r, i) => `<div class="pull" style="--d:${i * 0.12}s">
        ${n === 1 ? `<img class="pull-art" src="${cardImg(r.id)}" alt="">` : cardTile(r.id)}
        ${r.isNew ? '<span class="new">NEW</span>' : '<span class="dup">EXP↑</span>'}
        <div class="pull-name">${CARDS[r.id].name}</div>
      </div>`).join('')}
    </div>
    <button class="btn" data-close>確定</button>`, box => {
    box.querySelectorAll('.pull').forEach((p, i) => (p.onclick = () => Screens.cardDetail(res[i].id)));
  }, 'wide');
  App.render();
}

/* ---------------- 戰鬥流程 ---------------- */
let currentBattle = null;
function startBattle(stage) {
  if (!SAVE.team[0]) { UI.toast('請先設定隊長'); return; }
  const root = document.getElementById('screen');
  root.className = 'screen-battle';
  currentBattle = new Battle(stage, SAVE.team, SAVE, (res) => endBattle(stage, res));
  currentBattle.mount(root);
}

function endBattle(stage, res) {
  if (res.quit) { currentBattle = null; App.go('stages'); return; }
  if (!res.win) {
    UI.modal(`
      <div class="result lose"><h2>戰鬥失敗</h2><p>強化卡片或調整隊伍再挑戰吧！</p></div>
      <div class="row"><button class="btn ghost" id="back">返回</button><button class="btn gold" id="retry">重試</button></div>`, box => {
      box.querySelector('#back').onclick = () => { UI.closeModal(); App.go('stages'); };
      box.querySelector('#retry').onclick = () => { UI.closeModal(); startBattle(stage); };
    });
    return;
  }
  const first = !SAVE.cleared[stage.id];
  SAVE.cleared[stage.id] = true;
  SAVE.coins += stage.coins;
  if (first) SAVE.gems += stage.gems;
  const ups = [];
  for (const id of new Set(SAVE.team.filter(Boolean))) {
    const before = SAVE.owned[id].lv;
    addExp(id, stage.exp);
    if (SAVE.owned[id].lv > before) ups.push(id);
  }
  const drops = res.drops.map(id => ({ id, isNew: gainCard(id) }));
  persist();
  const next = STAGES[stage.id + 1];
  UI.modal(`
    <div class="result win"><h2>戰鬥勝利</h2><p>${res.turns} 回合通關</p></div>
    <div class="reward big">● ${stage.coins}　EXP ${stage.exp}${first ? `　◆ ${stage.gems}` : ''}</div>
    <div class="pv-team">${SAVE.team.map(id => id ? `<div class="mini attr-${CARDS[id].attr}"><img src="${cardIcon(id)}" alt="">${ups.includes(id) ? '<span class="lvup">LV UP</span>' : ''}</div>` : '<i></i>').join('')}</div>
    ${drops.length ? `<h4>掉落卡片</h4><div class="pull-grid">${drops.map(d => `<div class="pull">${cardTile(d.id)}${d.isNew ? '<span class="new">NEW</span>' : '<span class="dup">EXP↑</span>'}</div>`).join('')}</div>` : ''}
    <div class="row">
      <button class="btn ghost" id="back">返回關卡</button>
      <button class="btn" id="again">再戰</button>
      ${next ? '<button class="btn gold" id="next">下一關</button>' : ''}
    </div>`, box => {
    box.querySelector('#back').onclick = () => { UI.closeModal(); App.go('stages'); };
    box.querySelector('#again').onclick = () => { UI.closeModal(); startBattle(stage); };
    const nb = box.querySelector('#next');
    if (nb) nb.onclick = () => { UI.closeModal(); startBattle(next); };
  });
}

/* ---------------- 啟動 ---------------- */
loadSave();
App.render();
