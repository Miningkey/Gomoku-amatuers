// 화면·Firebase와 무관한 순수 규칙. 판은 { 칸: "b" | "w" | "x"(벽) }, 칸 이름은 행 대문자 + 열 소문자
export const N = 15;
export const cell = (r, c) => String.fromCharCode(65 + r) + String.fromCharCode(97 + c);
export const ALL = Array.from({ length: N * N }, (_, i) => cell(Math.floor(i / N), i % N));
const IN = new Set(ALL);
const rc = k => [k.charCodeAt(0) - 65, k.charCodeAt(1) - 97];
export const other = c => c === "b" ? "w" : "b";

const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
const shift = (k, [dr, dc], n) => cell(k.charCodeAt(0) - 65 + dr * n, k.charCodeAt(1) - 97 + dc * n);

// k를 지나 같은 색으로 이어진 돌들 (줄 순서대로)
function runOf(s, k, dir) {
  const line = [k];
  for (let i = 1; s[shift(k, dir, i)] === s[k]; i++) line.push(shift(k, dir, i));
  for (let i = -1; s[shift(k, dir, i)] === s[k]; i--) line.unshift(shift(k, dir, i));
  return line;
}

// ───────── 렌주룰 ─────────

export function stonesOf(moves) {
  const s = {};
  for (let i = 0; i < moves.length; i += 2) s[moves.slice(i, i + 2)] = i % 4 ? "w" : "b";
  return s;
}

// 흑은 정확히 5목만, 백은 6목 이상도 승리
const isWin = (color, line) => color === "b" ? line.length === 5 : line.length >= 5;

// 이긴 돌들의 목록, 없으면 null
export function winLine(moves) {
  const s = stonesOf(moves), last = moves.slice(-2);
  return last ? DIRS.map(d => runOf(s, last, d)).find(l => isWin(s[last], l)) ?? null : null;
}

const withBlack = (s, k) => ({ ...s, [k]: "b" });
// k가 놓인 줄에서 k로부터 4칸 안의 빈칸들
const gaps = (s, k, dir) => [-4, -3, -2, -1, 1, 2, 3, 4].map(n => shift(k, dir, n)).filter(e => IN.has(e) && !s[e]);

// k를 포함하는 서로 다른 4의 개수. 열린 4는 완성할 곳이 둘이어도 돌 네 개가 같으므로 하나로 셈
function foursOf(s, k, dir) {
  const fours = new Set();
  for (const e of gaps(s, k, dir)) {
    const line = runOf(withBlack(s, e), e, dir);
    if (line.length === 5 && line.includes(k)) fours.add(line.filter(x => x !== e).join());
  }
  return fours.size;
}

// 한 수를 더해 열린 4가 되면 열린 3. 그 한 수가 금수이면 3으로 치지 않음
function isOpenThree(s, k, dir) {
  return gaps(s, k, dir).some(e => {
    const t = withBlack(s, e), line = runOf(t, e, dir);
    if (line.length !== 4 || !line.includes(k)) return false;
    const ends = [shift(line[0], dir, -1), shift(line[3], dir, 1)];
    return ends.every(x => IN.has(x) && !t[x] && runOf(withBlack(t, x), x, dir).length === 5)
      && !DIRS.some(d => runOf(t, e, d).length === 5) && !banOf(s, e);
  });
}

// 흑이 빈칸 k에 둘 수 없는 이유, 둘 수 있으면 null
export function banOf(stones, k) {
  const s = withBlack(stones, k), lengths = DIRS.map(d => runOf(s, k, d).length);
  if (lengths.includes(5)) return null;
  if (lengths.some(n => n > 5)) return "장목(6목)";
  if (DIRS.reduce((n, d) => n + foursOf(s, k, d), 0) >= 2) return "4-4";
  return DIRS.filter(d => isOpenThree(s, k, d)).length >= 2 ? "3-3" : null;
}

function renjuGame(moves) {
  const s = stonesOf(moves), line = winLine(moves), turn = moves.length % 4 ? "w" : "b", bans = {};
  if (turn === "b" && !line) for (const k of ALL) {
    const why = !s[k] && banOf(s, k);
    if (why) bans[k] = `${why} 금수 자리예요.`;
  }
  return { s, line, turn, bans, turns: moves.length / 2, changed: moves ? [moves.slice(-2)] : [] };
}

// ───────── 증강 ─────────

export const ROUND_TURNS = 16; // 서로 8수
export const TIERS = { silver: "실버", gold: "골드", prism: "프리즘" };
const tierOf = round => ["silver", "gold"][round - 1] ?? "prism";

const gap = (a, b) => { const [r, c] = rc(a), [q, d] = rc(b); return Math.max(Math.abs(r - q), Math.abs(c - d)); };
const square = k => ALL.filter(x => gap(x, k) <= 1);
const cross = k => { const [r, c] = rc(k); return [k, cell(r - 1, c), cell(r + 1, c), cell(r, c - 1), cell(r, c + 1)]; };
const inner = k => square(k).length === 9;

// 고를 대상 한 단계: ok(판, 칸, 상황)이면 run(판, 칸, 상황)으로 판을 바꿈. 상황 = { me, foe, fresh, bans, t: 앞서 고른 칸들 }
// lock: 없앤 자리에 상대가 바로 다음 차례에 다시 둘 수 없음 (다시 두면 증강이 없던 일이 되므로)
const put = (say, ok = () => true) => ({ say, ok: (s, k, x) => !s[k] && !x.bans[k] && ok(s, k, x), run: (s, k, x) => { s[k] = x.me; } });
const wall = { say: "벽을 세울 빈칸", ok: (s, k) => !s[k], run: (s, k) => { s[k] = "x"; } };
const erase = { say: "없앨 상대 돌", ok: (s, k, x) => s[k] === x.foe, run: (s, k) => { delete s[k]; } };
const lift = { say: "옮길 내 돌", ok: (s, k, x) => s[k] === x.me, run: (s, k) => { delete s[k]; } };
const drop = put("옮겨 놓을 빈칸", (s, k, x) => k !== x.t.at(-1));
const lonely = (s, k, x) => !square(k).some(n => s[n] === x.me);

export const AUGS = {
  eraser: { tier: "silver", name: "지우개", desc: "상대 돌 1개를 없앤다. 상대는 다음 차례에 그 자리에 둘 수 없다.", lock: true, steps: [erase] },
  rewind: { tier: "silver", name: "되감기", desc: "상대가 방금 둔 돌을 없애고 그 자리를 벽으로 막는다.",
    steps: [{ say: "상대가 방금 둔 돌", ok: (s, k, x) => s[k] === x.foe && x.fresh.includes(k), run: (s, k) => { s[k] = "x"; } }] },
  stakes: { tier: "silver", name: "말뚝", desc: "내 돌 1개를 두고, 빈칸 1곳에 벽을 세운다. 벽에는 아무도 둘 수 없다.", steps: [put("내 돌을 둘 빈칸"), wall] },
  nudge: { tier: "silver", name: "밀치기", desc: "상대 돌 1개를 바로 옆 빈칸으로 밀고, 그 자리에 내 돌을 둔다.",
    steps: [{ say: "밀 상대 돌", ok: erase.ok, run() {} },
      { say: "밀려날 옆 빈칸", near: true, ok: (s, k, x) => !s[k] && gap(k, x.t[0]) === 1, run: (s, k, x) => { s[k] = x.foe; s[x.t[0]] = x.me; } }] },
  step: { tier: "silver", name: "한 걸음", desc: "내 돌 1개를 바로 옆 빈칸으로 옮기고, 내 돌 1개를 더 둔다.",
    steps: [lift, { ...drop, say: "옮길 옆 빈칸", near: true, ok: (s, k, x) => drop.ok(s, k, x) && gap(k, x.t[0]) === 1 }, put("내 돌을 둘 빈칸")] },
  twin: { tier: "silver", name: "쌍둥이 돌", desc: "내 돌 2개를 둔다. 내 다른 돌과 붙을 수 없고, 둘은 5칸 이상 떨어져야 한다.",
    steps: [put("내 돌과 떨어진 빈칸", lonely), put("첫 돌과 5칸 이상 떨어진 빈칸", (s, k, x) => lonely(s, k, x) && gap(k, x.t[0]) >= 5)] },

  bomb: { tier: "gold", name: "폭탄", desc: "빈칸 하나를 골라 상하좌우에 붙은 돌과 벽을 모두 없앤다. 내 돌도 사라진다.",
    steps: [{ say: "폭발 중심", ok: (s, k) => !s[k], run: (s, k) => { for (const x of cross(k)) delete s[x]; } }] },
  wall3: { tier: "gold", name: "장벽", desc: "빈칸 3곳에 벽을 세운다.", steps: [wall, wall, wall] },
  spin: { tier: "gold", name: "회오리", desc: "3×3 안을 시계 방향으로 90도 돌리고, 내 돌 1개를 둔다.",
    steps: [{ say: "회전 중심", ok: (s, k) => inner(k), run: (s, k) => {
      const [r, c] = rc(k), old = { ...s };
      for (const x of square(k)) {
        const [q, d] = rc(x), from = old[cell(r - (d - c), c + (q - r))];
        if (from) s[x] = from; else delete s[x];
      }
    } }, put("내 돌을 둘 빈칸")] },
  trade: { tier: "gold", name: "희생", desc: "내 돌 1개를 버리고 상대 돌 2개를 없앤다. 상대는 다음 차례에 그 자리에 둘 수 없다.", lock: true,
    steps: [{ ...lift, say: "버릴 내 돌" }, erase, erase] },
  move2: { tier: "gold", name: "이사", desc: "내 돌 1개를 원하는 빈칸으로 옮기고, 내 돌 1개를 더 둔다.", steps: [lift, drop, put("내 돌을 둘 빈칸")] },
  dye: { tier: "gold", name: "물들이기", desc: "내 돌 1개를 버리고 상대 돌 1개를 내 돌로 바꾼다.",
    steps: [{ ...lift, say: "버릴 내 돌" }, { say: "물들일 상대 돌", ok: erase.ok, run: (s, k, x) => { s[k] = x.me; } }] },

  double: { tier: "prism", name: "연속 두기", desc: "내 돌 2개를 원하는 곳에 둔다.", steps: [put("첫 번째 돌"), put("두 번째 돌")] },
  snatch: { tier: "prism", name: "가로채기", desc: "상대 돌 1개를 없애고 내 돌 1개를 원하는 곳에 둔다.", steps: [erase, put("내 돌을 둘 빈칸")] },
  strike: { tier: "prism", name: "정밀 타격", desc: "십자 5칸 안의 상대 돌만 모두 없앤다.",
    steps: [{ say: "타격 중심", ok: () => true, run: (s, k, x) => {
      for (const n of cross(k)) if (s[n] === x.foe) delete s[n];
    } }] },
  guard: { tier: "prism", name: "구사일생", desc: "상대가 오목을 완성하면 마지막 돌이 사라져 한 번 버틴다. (자동)", passive: true },
  move3: { tier: "prism", name: "대이동", desc: "내 돌 2개를 원하는 빈칸으로 옮기고, 내 돌 1개를 더 둔다.", steps: [lift, drop, lift, drop, put("내 돌을 둘 빈칸")] },
};

// 고른 칸까지 적용한 판과 상황. 고를 수 없는 칸이 섞여 있으면 null
export function runSteps(g, id, targets) {
  const me = g.turn, foe = other(me), s = { ...g.s }, t = [];
  for (const k of targets) {
    const step = AUGS[id].steps[t.length], x = { me, foe, fresh: g.fresh[foe], bans: g.bans, t };
    if (!step || !IN.has(k) || !step.ok(s, k, x)) return null;
    step.run(s, k, x);
    t.push(k);
  }
  return { s, x: { me, foe, fresh: g.fresh[foe], bans: g.bans, t } };
}

const fiveAt = (s, k) => DIRS.map(d => runOf(s, k, d)).find(l => l.length >= 5) ?? null;
function winningCells(board, c) {
  const s = { ...board };
  return ALL.filter(k => {
    if (s[k]) return false;
    s[k] = c;
    const five = fiveAt(s, k);
    delete s[k];
    return five;
  });
}
export const lockedBy = (before, after, foe) => ALL.filter(k => before[k] === foe && !after[k]);
const diff = (a, b) => ALL.filter(k => a[k] !== b[k]);

// 대상을 다 고른 증강을 쓸 수 없는 이유, 쓸 수 있으면 null
export function whyNot(g, s) {
  if (!diff(g.s, s).length) return "아무 일도 일어나지 않아요.";
  if (ALL.some(k => (s[k] === "b" || s[k] === "w") && fiveAt(s, k))) return "증강으로 오목을 만들 수는 없어요.";
  const before = winningCells(g.s, g.turn);
  if (winningCells(s, g.turn).some(k => !before.includes(k))) return "증강으로 내 4를 만들 수는 없어요.";
  return null;
}

function random(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// 두 사람 화면이 같은 후보를 계산하도록 방의 seed로만 뽑음
function offersOf(seed, round, c, owned) {
  const next = random(seed + round * 7919 + (c === "b" ? 0 : 104729));
  const pool = Object.keys(AUGS).filter(id => AUGS[id].tier === tierOf(round) && !owned.some(a => a.id === id));
  return pool.map(id => [next(), id]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(x => x[1]);
}

function act(g, text) {
  const [c, a, b] = text.split(":"), foe = other(c);
  if (c !== g.turn) return;
  let s, bans = {}, note = null, line = null, put = [];
  if (b === undefined) {
    if (!IN.has(a) || g.s[a] || g.bans[a]) return;
    put = [a];
    s = { ...g.s, [a]: c };
    line = fiveAt(s, a);
    const guard = line && g.owned[foe].find(x => x.id === "guard" && !x.used);
    if (guard) { guard.used = true; delete s[a]; line = null; note = { who: foe, id: "guard" }; }
  } else {
    const mine = g.owned[c].find(x => x.id === a && !x.used);
    if (!mine || AUGS[a].passive) return;
    const done = runSteps(g, a, b.match(/../g) ?? []);
    if (done?.x.t.length !== AUGS[a].steps.length || whyNot(g, done.s)) return;
    mine.used = true;
    s = done.s;
    if (AUGS[a].lock) for (const k of lockedBy(g.s, s, foe)) bans[k] = "방금 지워진 자리라 이번 차례에는 둘 수 없어요.";
    note = { who: c, id: a };
  }
  const changed = [...new Set([...put, ...diff(g.s, s)])];
  g.fresh[c] = changed.filter(k => s[k] === c);
  Object.assign(g, { s, bans, note, line, changed, turn: foe, turns: g.turns + 1 });
}

// 기록을 처음부터 다시 두어 현재 판을 만듦. 규칙에 어긋난 기록은 무시되므로 조작해도 효과가 없음
function augGame({ seed, acts = {}, picks = {} }) {
  const g = { s: {}, line: null, turn: "b", bans: {}, turns: 0, changed: [], note: null, draft: null, owned: { b: [], w: [] }, fresh: { b: [], w: [] } };
  let round = 0;
  for (let i = 0; !g.line; i++) {
    while (g.turns === round * ROUND_TURNS) {
      round++;
      const draft = { round, tier: tierOf(round) };
      for (const c of ["b", "w"]) {
        const offers = offersOf(seed, round, c, g.owned[c]), id = picks[round + c];
        if (id) g.owned[c].push({ id: offers.includes(id) ? id : offers[0], used: false });
        else if (offers.length) draft[c] = offers;
      }
      if (draft.b || draft.w) { g.draft = draft; return g; }
    }
    const text = acts[actKey(i)];
    if (!text) break;
    act(g, text);
  }
  return g;
}

export const actKey = i => "a" + String(i).padStart(4, "0");

export function gameOf(room) {
  const g = room.mode === "aug" ? augGame(room) : renjuGame(room.moves);
  // 둘 곳이 없으면(금수·지워진 자리만 남은 경우 포함) 무승부
  g.full = ALL.every(k => g.s[k] || g.bans[k]);
  return g;
}
