/* ============================================================
 *  卡片、技能、關卡資料
 * ============================================================ */

const ATTRS = {
  w: { name: '水', color: '#38a4ff', dark: '#0b4f99' },
  f: { name: '火', color: '#ff5a3a', dark: '#9b1d0b' },
  g: { name: '木', color: '#4fd35a', dark: '#1d7a26' },
  l: { name: '光', color: '#ffd23a', dark: '#9a7300' },
  d: { name: '暗', color: '#b65cff', dark: '#5a1999' },
  h: { name: '心', color: '#ff7cc8', dark: '#a32a72' },
};
const ELEMENTS = ['w', 'f', 'g', 'l', 'd'];
const ORB_TYPES = ['w', 'f', 'g', 'l', 'd', 'h'];

// 屬性相剋：key 剋 value
const STRONG = { w: 'f', f: 'g', g: 'w', l: 'd', d: 'l' };
// 主角轉珠用：被自己剋的屬性
const PREY = STRONG;
function attrEffect(atk, def) {
  if (STRONG[atk] === def) return 2;
  if (STRONG[def] === atk && atk !== 'l' && atk !== 'd') return 0.5;
  return 1;
}

const RARITY_FACTOR = { 1: 1, 2: 1.5, 3: 2.2, 4: 3.2, 5: 4.6, 6: 6.5 };
const MAX_LV = { 1: 15, 2: 20, 3: 30, 4: 45, 5: 60, 6: 80 };

/* ---------------- 家族定義 ---------------- */
// 圖片編號 = 卡片編號
const FAMILIES = [
  {
    key: 'hero', race: '人類', rar: [3, 4, 5, 6], prof: { hp: 1, atk: 1, rcv: 1 },
    imgs: { w: [1, 2, 3, 4], f: [5, 6, 7, 8], g: [9, 10, 11, 12], l: [13, 14, 15, 16], d: [17, 18, 19, 20] },
    names: {
      w: ['見習槍兵 汐音', '潮槍 汐音', '浪舞槍姬 汐音', '蒼海神槍 汐音'],
      f: ['少年劍士 烈牙', '赤鎧 烈牙', '焰刃 烈牙', '煉獄劍聖 烈牙'],
      g: ['林中獵人 森羽', '綠野 森羽', '雙槍 森羽', '翠風槍神 森羽'],
      l: ['流浪貴族 輝雅', '披風騎士 輝雅', '聖劍 輝雅', '曙光聖者 輝雅'],
      d: ['骷髏少女 夜瑟', '冥咒 夜瑟', '魂縛 夜瑟', '深淵魔女 夜瑟'],
    },
    leader(A, s) {
      if (s === 0) return [{ t: 'atk', attr: A, mult: 1.5 }];
      if (s === 1) return [{ t: 'atk', attr: A, mult: 2 }];
      if (s === 2) return [{ t: 'atk', attr: A, mult: 2.5 }, { t: 'hp', attr: A, mult: 1.2 }];
      return {
        w: [{ t: 'atk', attr: A, mult: 3 }, { t: 'hp', attr: A, mult: 1.3 }, { t: 'rcv', mult: 1.5 }],
        f: [{ t: 'atk', attr: A, mult: 3 }, { t: 'combo', min: 5, mult: 1.5 }],
        g: [{ t: 'atk', attr: A, mult: 2.5 }, { t: 'hp', attr: A, mult: 1.6 }, { t: 'regen', pct: 5 }],
        l: [{ t: 'atk', attr: A, mult: 3 }, { t: 'time', sec: 2 }],
        d: [{ t: 'atk', attr: A, mult: 2.5 }, { t: 'hpAbove', pct: 50, mult: 1.6 }],
      }[A];
    },
    active(A, s) {
      const conv = { t: 'convert', from: [PREY[A]], to: A };
      if (s === 0) return { cd: 8, fx: [conv] };
      if (s === 1) return { cd: 7, fx: [conv] };
      if (s === 2) return { cd: 7, fx: [conv, { t: 'enhance', attr: A }] };
      return { cd: 8, fx: [conv, { t: 'enhance', attr: A }, { t: 'buff', attr: A, mult: 1.5, turns: 1 }] };
    },
  },
  {
    key: 'beast', race: '神獸', rar: [3, 4, 5, 6], prof: { hp: 1.3, atk: 0.95, rcv: 0.9 },
    imgs: { w: [21, 22, 23, 24], f: [25, 26, 27, 28], g: [29, 30, 31, 32], l: [33, 34, 35, 36], d: [37, 38, 39, 40] },
    names: (() => {
      const n = { w: '青龍', f: '朱雀', g: '玄武', l: '白虎', d: '窮奇' };
      const o = {};
      for (const k in n) o[k] = [n[k] + '之子', n[k] + '使者', n[k] + '戰將', n[k] + '神君'];
      return o;
    })(),
    leader(A, s) {
      const hp = [1.3, 1.5, 1.8, 2][s], atk = [1.3, 1.7, 2.2, 2.8][s];
      const r = [{ t: 'hp', attr: A, mult: hp }, { t: 'atk', attr: A, mult: atk }];
      if (s >= 2) r.push({ t: 'reduce', pct: s === 2 ? 15 : 25 });
      return r;
    },
    active(A, s) {
      return {
        w: [
          { cd: 6, fx: [{ t: 'spawn', attr: 'w', n: 4 }] },
          { cd: 6, fx: [{ t: 'spawn', attr: 'w', n: 6 }] },
          { cd: 10, fx: [{ t: 'board', attrs: ['w', 'h'] }] },
          { cd: 10, fx: [{ t: 'board', attrs: ['w', 'h'] }, { t: 'buff', attr: 'w', mult: 1.3, turns: 1 }] },
        ],
        f: [
          { cd: 8, fx: [{ t: 'buff', attr: 'f', mult: 1.5, turns: 1 }] },
          { cd: 8, fx: [{ t: 'buff', attr: 'f', mult: 1.8, turns: 1 }] },
          { cd: 9, fx: [{ t: 'buff', attr: 'f', mult: 2, turns: 1 }, { t: 'heal', pct: 15 }] },
          { cd: 10, fx: [{ t: 'buff', attr: 'f', mult: 2, turns: 2 }, { t: 'heal', pct: 25 }] },
        ],
        g: [
          { cd: 9, fx: [{ t: 'shield', pct: 30, turns: 2 }] },
          { cd: 10, fx: [{ t: 'shield', pct: 40, turns: 3 }] },
          { cd: 11, fx: [{ t: 'shield', pct: 50, turns: 3 }, { t: 'heal', pct: 20 }] },
          { cd: 12, fx: [{ t: 'shield', pct: 70, turns: 3 }, { t: 'heal', pct: 40 }] },
        ],
        l: [
          { cd: 10, fx: [{ t: 'gravity', pct: 10 }] },
          { cd: 10, fx: [{ t: 'gravity', pct: 15 }] },
          { cd: 10, fx: [{ t: 'gravity', pct: 20 }] },
          { cd: 11, fx: [{ t: 'gravity', pct: 30 }, { t: 'defbreak', turns: 1 }] },
        ],
        d: [
          { cd: 7, fx: [{ t: 'delay', turns: 1 }] },
          { cd: 8, fx: [{ t: 'delay', turns: 2 }] },
          { cd: 9, fx: [{ t: 'delay', turns: 2 }, { t: 'convert', from: ['h'], to: 'd' }] },
          { cd: 10, fx: [{ t: 'delay', turns: 3 }, { t: 'convert', from: ['h', 'l'], to: 'd' }] },
        ],
      }[A][s];
    },
  },
  {
    key: 'pet', race: '幻獸', rar: [3, 4, 5], prof: { hp: 0.9, atk: 1.15, rcv: 0.8 },
    imgs: { w: [41, 42, 43], f: [44, 45, 46], g: [47, 48, 49], l: [50, 51, 52], d: [53, 54, 55] },
    names: {
      w: ['小鯊鯊', '浪鰭鯊', '冰晶鯊皇'],
      f: ['火角龍寶寶', '焰角龍', '熔岩角龍'],
      g: ['岩甲獸', '翠甲獸', '晶甲巨獸'],
      l: ['翼羊', '鈴光翼羊', '雷光天羊'],
      d: ['影幼龍', '鎖鏈魔龍', '深淵魔龍'],
    },
    leader(A, s) {
      if (s === 0) return [{ t: 'combo', min: 4, mult: 1.5 }];
      if (s === 1) return [{ t: 'combo', min: 4, mult: 2, step: 0.25, max: 2.5 }];
      return [{ t: 'combo', min: 4, mult: 2.5, step: 0.5, max: 4 }, { t: 'atk', attr: A, mult: 1.3 }];
    },
    active(A, s) {
      return { cd: [6, 7, 8][s], fx: [{ t: 'nuke', attr: A, mult: [8, 15, 30][s] }] };
    },
  },
  {
    key: 'goblin', race: '妖魔', rar: [2, 3], prof: { hp: 1.1, atk: 1.05, rcv: 0.6 },
    imgs: { w: [56, 57], f: [58, 59], g: [60, 61], l: [62, 63], d: [64, 65] },
    names: (() => {
      const n = { w: '冰盔', f: '赤盔', g: '苔盔', l: '金盔', d: '籠盔' };
      const o = {};
      for (const k in n) o[k] = [n[k] + '哥布林', n[k] + '哥布林隊長'];
      return o;
    })(),
    leader(A, s) {
      if (s === 0) return [{ t: 'atk', race: '妖魔', mult: 1.5 }, { t: 'atk', attr: A, mult: 1.2 }];
      return [{ t: 'atk', race: '妖魔', mult: 2 }, { t: 'hp', race: '妖魔', mult: 1.5 }];
    },
    active(A, s) {
      if (s === 0) return { cd: 6, fx: [{ t: 'defbreak', turns: 2 }] };
      return { cd: 7, fx: [{ t: 'defbreak', turns: 3 }, { t: 'nuke', attr: A, mult: 5 }] };
    },
  },
  {
    key: 'spirit', race: '精靈', rar: [3, 4], prof: { hp: 1, atk: 0.7, rcv: 1.8 },
    imgs: { w: [66, 67], f: [68, 69], g: [70, 71], l: [72, 73], d: [74, 75] },
    names: {
      w: ['水精 漣漪', '潮汐之靈 漣漪'],
      f: ['火精 焰羽', '鳳火之靈 焰羽'],
      g: ['花精 薇拉', '薔薇之靈 薇拉'],
      l: ['光精 金鈴', '輝月之靈 金鈴'],
      d: ['骨精 冥鴉', '骸鳥之靈 冥鴉'],
    },
    leader(A, s) {
      if (s === 0) return [{ t: 'hp', attr: A, mult: 1.5 }, { t: 'rcv', mult: 1.3 }];
      return [{ t: 'hp', mult: 1.5 }, { t: 'rcv', mult: 1.8 }, { t: 'regen', pct: 8 }];
    },
    active(A, s) {
      if (s === 0) return { cd: 6, fx: [{ t: 'heal', pct: 30 }] };
      return { cd: 8, fx: [{ t: 'heal', pct: 50 }, { t: 'timebuff', sec: 2, turns: 2 }] };
    },
  },
  {
    key: 'lizard', race: '龍族', rar: [3, 4], prof: { hp: 0.95, atk: 1.2, rcv: 0.7 },
    imgs: { w: [76, 77], f: [78, 79], g: [80, 81], l: [82, 83], d: [84, 85] },
    names: (() => {
      const n = { w: '蒼鱗', f: '赤鱗', g: '翠鱗', l: '金鱗', d: '紫鱗' };
      const o = {};
      for (const k in n) o[k] = [n[k] + '槍兵', n[k] + '槍將'];
      return o;
    })(),
    leader(A, s) {
      if (s === 0) return [{ t: 'atk', race: '龍族', mult: 1.5 }];
      return [{ t: 'atk', race: '龍族', mult: 2 }, { t: 'hp', race: '龍族', mult: 1.3 }, { t: 'atk', attr: A, mult: 1.3 }];
    },
    active(A, s) {
      if (s === 0) return { cd: 5, fx: [{ t: 'enhance', attr: A }] };
      return { cd: 7, fx: [{ t: 'enhance', attr: A }, { t: 'buff', attr: A, mult: 1.5, turns: 1 }] };
    },
  },
  {
    key: 'witch', race: '人類', rar: [4, 5], prof: { hp: 0.85, atk: 1, rcv: 1.2 },
    imgs: { w: [86, 87], f: [88, 89], g: [90, 91], l: [92, 93], d: [94, 95] },
    names: {
      w: ['見習魔女 澪', '泡沫魔女 澪'],
      f: ['見習魔女 楓', '紅牌魔女 楓'],
      g: ['見習魔女 鈴', '風弦魔女 鈴'],
      l: ['見習魔女 艾莉', '聖杖魔女 艾莉'],
      d: ['見習魔女 紫苑', '夜咒魔女 紫苑'],
    },
    leader(A, s) {
      if (s === 0) return [{ t: 'colors', min: 3, mult: 2, step: 0.5, max: 3 }];
      return [{ t: 'colors', min: 3, mult: 2.5, step: 0.75, max: 4 }, { t: 'time', sec: 1 }];
    },
    active(A, s) {
      if (s === 0) return { cd: 4, fx: [{ t: 'refresh' }] };
      return { cd: 8, fx: [{ t: 'board', attrs: ['w', 'f', 'g', 'l', 'd', 'h'] }, { t: 'buff', attr: A, mult: 1.3, turns: 1 }] };
    },
  },
  {
    key: 'slime', race: '元素', rar: [1, 2], prof: { hp: 1.2, atk: 0.8, rcv: 1 },
    imgs: { w: [96, 97], f: [98, 99], g: [100, 101], l: [102, 103], d: [104, 105] },
    names: {
      w: ['水滴史萊姆', '浪花史萊姆'],
      f: ['火苗史萊姆', '烈焰史萊姆'],
      g: ['葉芽史萊姆', '幸運草史萊姆'],
      l: ['光環史萊姆', '天使史萊姆'],
      d: ['小惡魔史萊姆', '魔王史萊姆'],
    },
    leader(A, s) {
      if (s === 0) return [{ t: 'hp', attr: A, mult: 1.3 }];
      return [{ t: 'hp', attr: A, mult: 1.5 }, { t: 'atk', attr: A, mult: 1.5 }];
    },
    active(A, s) {
      return { cd: [4, 5][s], fx: [{ t: 'spawn', attr: A, n: [3, 5][s] }] };
    },
  },
  {
    key: 'wolf', race: '獸類', rar: [3, 4], prof: { hp: 0.85, atk: 1.3, rcv: 0.6 },
    imgs: { w: [106, 107], f: [108, 109], g: [110, 111], l: [112, 113], d: [114] },
    names: {
      w: ['冰原狼', '冰牙狼人'],
      f: ['赤焰狼', '赤焰狼人'],
      g: ['森林狼', '翠爪狼人'],
      l: ['金鬃狼', '金爪狼人'],
      d: ['暗影狼'],
    },
    leader(A, s) {
      if (s === 0) return [{ t: 'hpAbove', pct: 80, mult: 2 }];
      return [{ t: 'hpAbove', pct: 80, mult: 2.5 }, { t: 'atk', race: '獸類', mult: 1.5 }];
    },
    active(A, s) {
      if (s === 0) return { cd: 6, fx: [{ t: 'selfdmg', pct: 15 }, { t: 'buff', attr: A, mult: 2, turns: 1 }] };
      return { cd: 8, fx: [{ t: 'selfdmg', pct: 20 }, { t: 'buff', attr: A, mult: 2.5, turns: 2 }] };
    },
  },
];

/* ---------------- 產生卡片表 ---------------- */
const CARDS = {};
for (const fam of FAMILIES) {
  for (const A of ELEMENTS) {
    const ids = fam.imgs[A];
    ids.forEach((id, s) => {
      const r = fam.rar[s];
      const f = RARITY_FACTOR[r];
      CARDS[id] = {
        id, fam: fam.key, race: fam.race, attr: A, stage: s, rarity: r,
        name: fam.names[A][s],
        maxLv: MAX_LV[r],
        hp: Math.round(300 * f * fam.prof.hp),
        atk: Math.round(120 * f * fam.prof.atk),
        rcv: Math.round(30 * f * fam.prof.rcv),
        leader: fam.leader(A, s),
        active: fam.active(A, s),
        evo: ids[s + 1] || null,
        prev: ids[s - 1] || null,
        chain: ids,
      };
    });
  }
}
const CARD_IDS = Object.keys(CARDS).map(Number).sort((a, b) => a - b);

function pad4(n) { return String(n).padStart(4, '0'); }
function cardImg(id) { return `assets/cards/full/${pad4(id)}.webp`; }
function cardIcon(id) { return `assets/cards/icon/${pad4(id)}.webp`; }

// 等級對應數值：Lv1 = 35%，滿級 = 100%
function statAt(card, lv) {
  const t = card.maxLv <= 1 ? 1 : (lv - 1) / (card.maxLv - 1);
  const k = 0.35 + 0.65 * t;
  return {
    hp: Math.round(card.hp * k),
    atk: Math.round(card.atk * k),
    rcv: Math.round(card.rcv * k),
  };
}
function expToNext(lv) { return 10 * lv + 10; }
function evoCost(card) { return 150 * card.rarity * card.rarity; }

/* ---------------- 技能說明文字 ---------------- */
function fmtMult(m) { return '×' + (Math.round(m * 100) / 100); }
function targetText(c) {
  let s = '';
  if (c.attr) s += ATTRS[c.attr].name + '屬性';
  if (c.race) s += c.race;
  return s ? s + '成員' : '全隊';
}
function describeLeaderPart(c) {
  switch (c.t) {
    case 'atk': return `${targetText(c)}攻擊力 ${fmtMult(c.mult)}`;
    case 'hp': return `${targetText(c)}生命力 ${fmtMult(c.mult)}`;
    case 'rcv': return `${targetText(c)}回復力 ${fmtMult(c.mult)}`;
    case 'combo': {
      let s = `達成 ${c.min} Combo 以上時，全隊攻擊力 ${fmtMult(c.mult)}`;
      if (c.step) s += `，每多 1 Combo 再 +${c.step}，最高 ${fmtMult(c.max)}`;
      return s;
    }
    case 'colors': {
      let s = `同時消除 ${c.min} 種屬性符石時，全隊攻擊力 ${fmtMult(c.mult)}`;
      if (c.step) s += `，每多 1 種再 +${c.step}，最高 ${fmtMult(c.max)}`;
      return s;
    }
    case 'hpAbove': return `生命力 ${c.pct}% 以上時，全隊攻擊力 ${fmtMult(c.mult)}`;
    case 'time': return `移動符石時間延長 ${c.sec} 秒`;
    case 'reduce': return `受到的傷害減少 ${c.pct}%`;
    case 'regen': return `每回合回復 ${c.pct}% 生命力`;
  }
  return '';
}
function describeLeader(parts) { return parts.map(describeLeaderPart).join('；'); }

function attrList(arr) { return arr.map(a => ATTRS[a].name).join('、'); }
function describeActivePart(e) {
  switch (e.t) {
    case 'convert': return `將${attrList(e.from)}符石轉為${ATTRS[e.to].name}符石`;
    case 'board': return e.attrs.length >= 6 ? '將全版符石重新排列為六種符石各 5 粒' : `將全版符石轉為${attrList(e.attrs)}符石`;
    case 'spawn': return `隨機將 ${e.n} 粒符石轉為${ATTRS[e.attr].name}符石`;
    case 'enhance': return `將所有${ATTRS[e.attr].name}符石變為強化符石`;
    case 'heal': return `回復 ${e.pct}% 最大生命力`;
    case 'buff': return `${e.turns} 回合內，${targetText(e)}攻擊力 ${fmtMult(e.mult)}`;
    case 'shield': return `${e.turns} 回合內，受到的傷害減少 ${e.pct}%`;
    case 'gravity': return `敵方全體目前生命力減少 ${e.pct}%`;
    case 'nuke': return `對敵方全體造成自身攻擊力 ${e.mult} 倍的${ATTRS[e.attr].name}屬性傷害`;
    case 'delay': return `敵方全體行動延遲 ${e.turns} 回合`;
    case 'defbreak': return `${e.turns} 回合內，敵方防禦力歸零`;
    case 'timebuff': return `${e.turns} 回合內，移動符石時間延長 ${e.sec} 秒`;
    case 'selfdmg': return `我方生命力減少 ${e.pct}%`;
    case 'refresh': return '重新產生全版符石';
  }
  return '';
}
function describeActive(sk) { return sk.fx.map(describeActivePart).join('，'); }

/* ---------------- 關卡 ---------------- */
const CHAPTERS = [
  { name: '史萊姆草原', bg: ['#3f8f4a', '#173b20'], pool: ['slime'], boss: 'slime',
    stages: ['草原入口', '水窪小徑', '烈陽坡地', '四葉草叢', '史萊姆之王'] },
  { name: '哥布林礦坑', bg: ['#5b4632', '#1f150c'], pool: ['goblin', 'slime'], boss: 'goblin',
    stages: ['廢棄礦道', '火把通道', '苔蘚洞窟', '黃金礦脈', '哥布林首領'] },
  { name: '蜥蜴沼澤', bg: ['#356059', '#0e2522'], pool: ['lizard', 'goblin'], boss: 'lizard',
    stages: ['濕地邊緣', '毒霧沼地', '蘆葦迷宮', '鱗之祭壇', '蜥蜴槍將'] },
  { name: '魔女森林', bg: ['#4a3a72', '#150e2a'], pool: ['witch', 'spirit'], boss: 'witch',
    stages: ['迷霧森林', '精靈之泉', '魔藥小屋', '月光花園', '魔女之夜'] },
  { name: '月夜狼谷', bg: ['#2d3a5e', '#090d1d'], pool: ['wolf', 'lizard'], boss: 'wolf',
    stages: ['狼嚎山道', '冰封峽谷', '赤月岩壁', '暗影森林', '狼人之王'] },
  { name: '幻獸巢穴', bg: ['#6a3b3b', '#200b0b'], pool: ['pet', 'wolf', 'spirit'], boss: 'pet',
    stages: ['巢穴外圍', '熔岩洞', '水晶洞', '雷鳴之巔', '幻獸之母'] },
  { name: '神獸祭壇', bg: ['#6b5a2a', '#1d1606'], pool: ['beast', 'pet', 'witch'], boss: 'beast',
    stages: ['青龍之淵', '朱雀之巢', '玄武之殼', '白虎之嶺', '窮奇之境'] },
  { name: '英雄試煉', bg: ['#5a2a4a', '#140611'], pool: ['hero', 'beast', 'witch'], boss: 'hero',
    stages: ['汐音的試煉', '烈牙的試煉', '森羽的試煉', '輝雅的試煉', '夜瑟的試煉'] },
];

// 決定性亂數
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function famByKey(k) { return FAMILIES.find(f => f.key === k); }

function makeEnemy(cardId, idx, boss, traits, rnd) {
  const c = CARDS[cardId];
  const P = Math.pow(1.17, idx);
  const AP = Math.pow(1.115, idx);
  const roleHp = { hero: 1.3, beast: 1.6, pet: 1.2, goblin: 1.2, spirit: 1, lizard: 1.1, witch: 1, slime: 1, wolf: 1 }[c.fam];
  let hp = 200 * P * (0.75 + 0.15 * c.rarity) * roleHp;
  let atk = 45 * AP * (0.8 + 0.1 * c.rarity);
  let def = c.fam === 'goblin' ? Math.round(10 * P) : (c.fam === 'beast' || c.fam === 'pet' ? Math.round(4 * P) : 0);
  let cd = 1 + Math.floor(rnd() * 3);
  if (boss) { hp *= 4.5; atk *= 1.6; cd = 2 + Math.floor(rnd() * 2); def = Math.round(def * 1.5); }
  return { card: cardId, hp: Math.round(hp), atk: Math.round(atk), def, cd, boss: !!boss, traits: traits || [] };
}

const STAGES = [];
CHAPTERS.forEach((ch, ci) => {
  ch.stages.forEach((sname, k) => {
    const idx = ci * 5 + k;
    const rnd = seeded(idx * 7919 + 17);
    const focus = k < 5 ? ELEMENTS[k] : null;
    const pickAttr = () => (rnd() < 0.6 ? focus : ELEMENTS[Math.floor(rnd() * 5)]);
    const pickCard = (famKey, attr, maxStage) => {
      const fam = famByKey(famKey);
      const ids = fam.imgs[attr];
      const st = Math.min(ids.length - 1, Math.floor(rnd() * (maxStage + 1)));
      return ids[st];
    };
    const waves = [];
    const nWaves = k === 4 ? 4 : 3;
    for (let w = 0; w < nWaves - 1; w++) {
      const n = Math.min(3, 1 + Math.floor(rnd() * 2) + (ci >= 2 ? 1 : 0));
      const wave = [];
      for (let i = 0; i < n; i++) {
        const fk = ch.pool[Math.floor(rnd() * ch.pool.length)];
        wave.push(makeEnemy(pickCard(fk, pickAttr(), ci >= 4 ? 1 : 0), idx, false, [], rnd));
      }
      waves.push(wave);
    }
    // Boss
    const bfam = famByKey(ch.boss);
    const battr = k === 4 ? ELEMENTS[ci % 5] : focus;
    const bids = bfam.imgs[battr];
    const bst = Math.min(bids.length - 1, k === 4 ? bids.length - 1 : Math.floor(k / 2));
    const traits = [];
    if (ci >= 1 && k >= 2) traits.push({ t: 'enrage', below: 50, mult: 2 });
    if (ci >= 2 && (k === 4 || k === 3)) traits.push({ t: 'absorb', attrs: [Object.keys(STRONG).find(a => STRONG[a] === battr)] });
    if (ci >= 3 && k >= 1) traits.push({ t: 'comboShield', n: ci >= 6 ? 6 : ci >= 5 ? 5 : 4 });
    const bossWave = [makeEnemy(bids[bst], idx, true, traits, rnd)];
    if (ci >= 3 && k === 4) {
      const fk = ch.pool[1] || ch.pool[0];
      bossWave.unshift(makeEnemy(pickCard(fk, battr, 0), idx, false, [], rnd));
      bossWave.push(makeEnemy(pickCard(fk, battr, 0), idx, false, [], rnd));
    }
    waves.push(bossWave);
    STAGES.push({
      id: idx, chapter: ci, num: k + 1, name: sname, focus, waves,
      exp: Math.round(30 + idx * 18), coins: Math.round(40 + idx * 25), gems: k === 4 ? 10 : 5,
    });
  });
});

function describeTrait(t) {
  switch (t.t) {
    case 'enrage': return `生命力低於 ${t.below}% 時攻擊力 ×${t.mult}`;
    case 'absorb': return `吸收${attrList(t.attrs)}屬性傷害`;
    case 'comboShield': return `未達 ${t.n} Combo 時不受傷害`;
  }
  return '';
}

/* ---------------- 召喚池 ---------------- */
const SUMMON_POOL = (() => {
  const w = { slime: 30, goblin: 18, lizard: 10, wolf: 10, spirit: 10, pet: 8, witch: 5, hero: 4, beast: 2 };
  const pool = [];
  for (const fam of FAMILIES) for (const A of ELEMENTS) pool.push({ id: fam.imgs[A][0], w: w[fam.key] });
  return pool;
})();
