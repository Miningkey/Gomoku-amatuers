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
  return { s, line, turn, bans, news: [], turns: moves.length / 2, changed: moves ? [moves.slice(-2)] : [] };
}

// ───────── 증강 ─────────

export const ROUND_TURNS = 16; // 서로 8수
export const TIERS = { silver: "실버", gold: "골드", prism: "프리즘" };
export const PIECES = { N: "♞", K: "♚", B: "♝", R: "♜", Q: "♛" };

// 돌에 딸린 정보는 판에 "기호+칸"으로 함께 저장해 복사·되돌리기가 저절로 되게 함
// 돌을 따라다님: @ 체스 기물, ? 투명이 풀리는 수, * 폭탄이 터지는 수, z 좀비가 무는 수, i 임포스터 "주인+드러나는 수", c 고양이가 떠나는 수, ~ 가짜 돌 "주인+사라지는 수", # 큰 돌의 왼쪽 위 칸(네 칸 모두에 저장), n 돌의 고유 번호(화면이 이동을 따라가는 데 씀)
// 칸에 남음: ! 지뢰, & 핵이 떨어지는 수
const TAGS = ["@", "?", "*", "z", "i", "c", "~", "#", "n"];
const del = (s, k) => { delete s[k]; for (const t of TAGS) delete s[t + k]; };
const set = (s, k, v) => { del(s, k); s[k] = v; };
const copy = (from, a, s, b) => { del(s, b); for (const t of ["", ...TAGS]) if (from[t + a]) s[t + b] = from[t + a]; };
const move = (s, a, b) => { const old = { ...s }; del(s, a); copy(old, a, s, b); };

const gap = (a, b) => { const [r, c] = rc(a), [q, d] = rc(b); return Math.max(Math.abs(r - q), Math.abs(c - d)); };
const within = (k, n) => ALL.filter(x => gap(x, k) <= n);
const square = k => within(k, 1);
const cross = k => { const [r, c] = rc(k); return [k, cell(r - 1, c), cell(r + 1, c), cell(r, c - 1), cell(r, c + 1)]; };
const inner = k => square(k).length === 9;
export const block = k => { const [r, c] = rc(k); return [k, cell(r, c + 1), cell(r + 1, c), cell(r + 1, c + 1)]; };
const unitOf = (s, k) => s["#" + k] ? block(s["#" + k]) : [k];
const recolor = (s, k, c) => { for (const n of unitOf(s, k)) s[n] = c; };
// 큰 돌은 돌 하나로 다룸: 통째로 옮겨졌으면 큰 돌을 유지하고, 한 칸만 옮겨졌으면 그 칸만 보통 돌로 남고, 한 칸이라도 없어졌으면 모두 사라짐
function settle(s) {
  const bigs = {};
  for (const k of ALL) if (s["#" + k]) (bigs[s["#" + k]] ??= []).push(k);
  for (const [home, cells] of Object.entries(bigs)) {
    if (cells.length === 4 && block(cells[0]).every(n => cells.includes(n))) { for (const n of cells) s["#" + n] = cells[0]; continue; }
    const keep = cells.find(n => !block(home).includes(n));
    for (const n of cells) if (n === keep) delete s["#" + n]; else del(s, n);
  }
}
const mirror = k => { const [r, c] = rc(k); return cell(N - 1 - r, N - 1 - c); };
const isStone = v => v === "b" || v === "w";
const DIRS8 = DIRS.flatMap(([a, b]) => [[a, b], [-a, -b]]);
// k에서 dir로 가다 처음 만나는 돌이나 벽
function ray(s, k, dir) {
  for (let n = 1; ; n++) {
    const x = shift(k, dir, n);
    if (!IN.has(x)) return null;
    if (s[x]) return x;
  }
}

// 고를 대상 한 단계: ok(판, 칸, 상황)이면 run(판, 칸, 상황)으로 판을 바꿈. near: 빈칸이라도 고를 수 있는 곳을 표시
// 상황 = { me, foe, fresh, bans, turns, t: 앞서 고른 칸들 }
const put = (say, ok = () => true) => ({ say, ok: (s, k, x) => !s[k] && !x.bans[k] && ok(s, k, x), run: (s, k, x) => set(s, k, x.me) });
const PUT = put("내 돌을 둘 빈칸");
const wall = { say: "벽을 세울 빈칸", ok: (s, k) => !s[k], run: (s, k) => set(s, k, "x") };
const erase = { say: "없앨 상대 돌", ok: (s, k, x) => s[k] === x.foe, run: del };
const lift = { say: "옮길 내 돌", ok: (s, k, x) => s[k] === x.me, run: (s, k) => { s.hand = ["@", "n"].map(t => [t, s[t + k]]); del(s, k); } };
const drop = { ...put("옮겨 놓을 빈칸", (s, k, x) => k !== x.t.at(-1)), run: (s, k, x) => { set(s, k, x.me); for (const [t, v] of s.hand) if (v) s[t + k] = v; delete s.hand; } };
const lonely = (s, k, x) => !square(k).some(n => s[n] === x.me);
const center = say => ({ say, ok: () => true, run() {} });

const SLIDES = { B: DIRS8.filter(([a, b]) => a && b), R: DIRS8.filter(([a, b]) => !a || !b), Q: DIRS8 };
function reach(s, k, x) {
  const piece = s["@" + k], [r, c] = rc(k), free = n => IN.has(n) && (s[n] ? s[n] === x.foe : !x.bans[n]);
  if (piece === "N") return [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].map(([a, b]) => cell(r + a, c + b)).filter(free);
  if (piece === "K") return square(k).filter(n => n !== k && free(n));
  return (SLIDES[piece] ?? []).flatMap(dir => {
    const stop = ray(s, k, dir), path = [];
    for (let n = 1; ; n++) {
      const to = shift(k, dir, n);
      if (!IN.has(to) || to === stop) break;
      path.push(to);
    }
    return stop ? [...path, stop] : path;
  }).filter(free);
}
const summon = piece => [{ ...PUT, say: "소환할 빈칸", run: (s, k, x) => { set(s, k, x.me); s["@" + k] = piece; } }];

// 알까기: 맞은 돌이 다음 돌을 밀어내며 이어지고, 맨 끝 돌은 판 밖으로 떨어짐. 벽이 있으면 그 앞에서 멈춤
const hits = (s, k) => DIRS8.map(d => [d, ray(s, k, d)]).filter(([, n]) => n && isStone(s[n]));
// 튕긴 돌부터 차례로 [{ from, to }], to가 null이면 판 밖
export function flickMoves(s, from, k) {
  const dir = hits(s, from).find(h => h[1] === k)[0], back = [-dir[0], -dir[1]], chain = [from], moves = [];
  let end = ray(s, from, dir);
  while (end && isStone(s[end])) { chain.push(end); end = ray(s, end, dir); }
  for (const stone of chain.reverse()) {
    const to = end && shift(end, back, 1);
    moves.unshift({ from: stone, to, dir });
    // 앞 돌이 비켜난 자리까지 따라 들어가고, 앞 돌이 못 움직였으면 그 앞에서 멈춤
    end = to === stone ? stone : shift(stone, dir, 1);
  }
  return moves;
}
const flick = [
  { say: "튕길 내 돌", ok: (s, k, x) => s[k] === x.me && hits(s, k).length > 0, run() {} },
  { say: "맞힐 돌", ok: (s, k, x) => hits(s, x.t.at(-1)).some(h => h[1] === k), run: (s, k, x) => {
    for (const { from, to } of flickMoves(s, x.t.at(-1), k).reverse()) if (!to) del(s, from); else if (to !== from) move(s, from, to);
  } },
];

const prank = (type, turns) => (g, c) => { g.fx[other(c)] = { type, until: g.turns + turns * 2 }; };
const UNDO = 6;
const FAKE = { say: "가짜 돌을 놓을 빈칸", ok: wall.ok, run: (s, k, x) => { set(s, k, "x"); s["~" + k] = x.me + (x.turns + 9); } };
const pulls = (s, k, x) => DIRS8.map(d => [d, ray(s, k, d)]).filter(([, n]) => n && s[n] === x.foe && gap(n, k) > 1);
const isEdge = k => rc(k).filter(v => v === 0 || v === N - 1).length === 1;
const inward = k => { const [r, c] = rc(k); return r === 0 ? [1, 0] : r === N - 1 ? [-1, 0] : c === 0 ? [0, 1] : [0, -1]; };
const lineFrom = k => Array.from({ length: N }, (_, i) => shift(k, inward(k), i));
const shuffled = (list, next) => list.map(v => [next(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);

export const AUGS = {
  // ── 실버
  eraser: { tier: "silver", name: "지우개", desc: "상대 돌 1개를 없앤다. 상대는 다음 차례에 그 자리에 둘 수 없다.", lock: true, steps: [erase] },
  rewind: { tier: "silver", name: "되감기", desc: "상대가 방금 둔 돌을 없애고 그 자리를 벽으로 막는다.",
    steps: [{ say: "상대가 방금 둔 돌", ok: (s, k, x) => s[k] === x.foe && x.fresh.includes(k), run: wall.run }] },
  stakes: { tier: "silver", name: "말뚝", desc: "내 돌 1개를 두고, 빈칸 1곳에 벽을 세운다. 벽에는 아무도 둘 수 없다.", steps: [PUT, wall] },
  nudge: { tier: "silver", name: "밀치기", desc: "상대 돌 1개를 바로 옆 빈칸으로 밀고, 그 자리에 내 돌을 둔다.",
    steps: [{ say: "밀 상대 돌", ok: erase.ok, run() {} },
      { say: "밀려날 옆 빈칸", near: true, ok: (s, k, x) => !s[k] && gap(k, x.t[0]) === 1, run: (s, k, x) => { move(s, x.t[0], k); set(s, x.t[0], x.me); } }] },
  move2: { tier: "silver", name: "이사", desc: "내 돌 1개를 원하는 빈칸으로 옮기고, 내 돌 1개를 더 둔다.", steps: [lift, drop, PUT] },
  dye: { tier: "silver", name: "물들이기", desc: "내 돌 1개를 버리고 상대 돌 1개를 내 돌로 바꾼다.",
    steps: [{ ...lift, say: "버릴 내 돌", run: del }, { say: "물들일 상대 돌", ok: erase.ok, run: (s, k, x) => recolor(s, k, x.me) }] },
  quake: { tier: "silver", name: "지진", desc: "내 돌 1개를 둔 뒤, 그 주변 5×5 안의 돌이 모두 무작위로 뒤섞인다.", steps: [{ ...PUT, say: "진원지로 삼을 빈칸" }],
    finish: (s, x, next) => {
      const area = within(x.t[0], 2), old = { ...s }, to = area.map(k => [next(), k]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
      area.forEach((k, i) => copy(old, k, s, to[i]));
    } },
  coin: { tier: "silver", name: "동전 던지기", desc: "내 돌 2개를 둔다. 절반의 확률로 두 번째 돌이 사라진다.",
    steps: [put("첫 번째 돌 (안전)"), put("두 번째 돌 (절반 확률)")], finish: (s, x, next) => { if (next() < .5) del(s, x.t[1]); } },
  come: { tier: "silver", name: "이리 와", desc: "내 돌 1개를 둔다. 상대는 다음 차례에 그 돌을 중심으로 한 5×5 안에만 돌을 둘 수 있다.", steps: [PUT], leash: true },
  knight: { tier: "silver", name: "나이트 소환", desc: "내 돌로 치는 나이트를 둔다. 내 차례에 돌을 두는 대신 체스처럼 뛸 수 있고, 상대 돌을 잡을 수 있다.", steps: summon("N") },
  bishop: { tier: "silver", name: "비숍 소환", desc: "내 돌로 치는 비숍을 둔다. 내 차례에 돌을 두는 대신 대각선으로 움직일 수 있고, 상대 돌을 잡을 수 있다.", steps: summon("B") },
  dizzy: { tier: "silver", name: "어지러움", desc: "내 돌 1개를 둔다. 상대 화면의 판이 3수 동안 거꾸로 뒤집힌다.", steps: [PUT], after: prank("dizzy", 3) },
  gray: { tier: "silver", name: "흑백 논란", desc: "내 돌 1개를 둔다. 상대 화면에서 2수 동안 모든 돌이 같은 회색으로 보인다.", steps: [PUT], after: prank("gray", 2) },
  cat: { tier: "silver", name: "고양이 난입", desc: "내 돌 1개를 두고 고양이를 푼다. 고양이는 한 수마다 무작위로 한 칸 걸으며 밟은 돌을 떨어뜨리고, 서로 5수 뒤에 떠난다.",
    steps: [PUT, { say: "고양이를 놓을 빈칸", ok: wall.ok, run: (s, k, x) => { set(s, k, "x"); s["c" + k] = x.turns + 11; } }] },
  spam: { tier: "silver", name: "이모티콘 폭탄", desc: "내 돌 1개를 둔다. 상대 화면에 이모티콘이 쏟아져 판을 가린다.", steps: [PUT] },
  mines: { tier: "silver", name: "지뢰찾기", desc: "내 돌 1개를 두고, 무작위 빈칸 20곳에 아무도 모르는 지뢰를 묻는다. 누구든 밟으면 그 돌이 사라진다.", steps: [PUT],
    finish: (s, x, next) => { for (const k of shuffled(ALL.filter(n => !s[n]), next).slice(0, 20)) s["!" + k] = true; } },
  rush: { tier: "silver", name: "무궁화 꽃", desc: "내 돌 1개를 둔다. 상대는 다음 3수를 각각 8초 안에 둬야 하고, 늦으면 아무 데나 놓인다.", steps: [PUT], after: prank("rush", 3) },
  cheat: { tier: "silver", name: "쇼 미 더 머니", desc: "내 돌 1개를 둔다. 나는 다음 증강을 프리즘에서 뽑는다.", steps: [PUT], after: (g, c) => { g.cheat[c] = true; } },
  hook: { tier: "silver", name: "로켓 손", desc: "내 돌과 같은 줄에 떨어져 있는 상대 돌을 내 돌 바로 옆으로 끌어오고, 내 돌 1개를 둔다.",
    steps: [{ say: "손을 뻗을 내 돌", ok: (s, k, x) => s[k] === x.me && pulls(s, k, x).length > 0, run() {} },
      { say: "끌어올 상대 돌", ok: (s, k, x) => pulls(s, x.t[0], x).some(p => p[1] === k), run: (s, k, x) => move(s, k, shift(x.t[0], pulls(s, x.t[0], x).find(p => p[1] === k)[0], 1)) }, PUT] },
  disco: { tier: "silver", name: "디스코 타임", desc: "내 돌 1개를 둔다. 상대 화면의 판이 3수 동안 번쩍이고 돌이 춤춘다.", steps: [PUT], after: prank("disco", 3) },
  blur: { tier: "silver", name: "안경 도둑", desc: "내 돌 1개를 둔다. 상대 화면의 판이 2수 동안 흐릿하게 보인다.", steps: [PUT], after: prank("blur", 2) },

  // ── 골드
  bomb: { tier: "gold", name: "폭탄", desc: "빈칸 하나를 골라 상하좌우에 붙은 돌과 벽을 모두 없앤다. 내 돌도 사라진다.",
    steps: [{ say: "폭발 중심", ok: (s, k) => !s[k], run: (s, k) => cross(k).forEach(x => del(s, x)) }] },
  wall3: { tier: "gold", name: "장벽", desc: "빈칸 3곳에 벽을 세운다.", steps: [wall, wall, wall] },
  spin: { tier: "gold", name: "회오리", desc: "3×3 안을 시계 방향으로 90도 돌리고, 내 돌 1개를 둔다.",
    steps: [{ say: "회전 중심", ok: (s, k) => inner(k), run: (s, k) => {
      const [r, c] = rc(k), old = { ...s };
      for (const x of square(k)) { const [q, d] = rc(x); copy(old, cell(r - (d - c), c + (q - r)), s, x); }
    } }, PUT] },
  trade: { tier: "gold", name: "희생", desc: "내 돌 1개를 버리고 상대 돌 2개를 없앤다. 상대는 다음 차례에 그 자리에 둘 수 없다.", lock: true,
    steps: [{ ...lift, say: "버릴 내 돌", run: del }, erase, erase] },
  twin: { tier: "gold", name: "쌍둥이 돌", desc: "내 돌 2개를 둔다. 내 다른 돌과 붙을 수 없고, 둘은 5칸 이상 떨어져야 한다.",
    steps: [put("내 돌과 떨어진 빈칸", lonely), put("첫 돌과 5칸 이상 떨어진 빈칸", (s, k, x) => lonely(s, k, x) && gap(k, x.t[0]) >= 5)] },
  mirror: { tier: "gold", name: "거울 돌", desc: "내 돌 1개를 두면, 판 중심을 기준으로 정반대 자리에도 내 돌이 생긴다.",
    steps: [{ ...put("정반대 자리도 비어 있는 빈칸", (s, k, x) => k !== mirror(k) && !s[mirror(k)] && !x.bans[mirror(k)]), run: (s, k, x) => { set(s, k, x.me); set(s, mirror(k), x.me); } }] },
  flick: { tier: "gold", name: "알까기", desc: "내 돌을 튕겨 같은 줄의 돌을 맞히고 그 자리를 차지한다. 맞은 돌은 뒤의 돌을 밀어내고, 맨 끝 돌은 판 밖으로 떨어진다.", steps: flick },
  king: { tier: "gold", name: "킹 소환", desc: "내 돌로 치는 킹을 둔다. 내 차례에 돌을 두는 대신 옆으로 1칸 움직일 수 있고, 상대 돌을 잡을 수 있다.", steps: summon("K") },
  rook: { tier: "gold", name: "룩 소환", desc: "내 돌로 치는 룩을 둔다. 내 차례에 돌을 두는 대신 가로세로로 움직일 수 있고, 상대 돌을 잡을 수 있다.", steps: summon("R") },
  gravity: { tier: "gold", name: "중력", desc: "고른 가장자리 쪽으로 판을 기울여 모든 돌을 끝까지 떨어뜨리고, 내 돌 1개를 둔다.",
    steps: [{ say: "기울일 쪽 가장자리", near: true, ok: (s, k) => isEdge(k), run: (s, k) => {
      const dir = inward(k).map(v => -v);
      const depth = x => { const [q, d] = rc(x); return q * dir[0] + d * dir[1]; };
      for (const x of ALL.filter(x => s[x]).sort((a, b) => depth(b) - depth(a))) {
        let to = x;
        while (IN.has(shift(to, dir, 1)) && !s[shift(to, dir, 1)]) to = shift(to, dir, 1);
        if (to !== x) move(s, x, to);
      }
    } }, PUT] },
  hole: { tier: "gold", name: "블랙홀", desc: "내 돌 1개를 두면, 8방향에서 가장 가까운 돌이 하나씩 그 옆으로 끌려온다.",
    steps: [{ ...PUT, say: "블랙홀을 둘 빈칸", run: (s, k, x) => {
      set(s, k, x.me);
      for (const d of DIRS8) { const n = ray(s, k, d), to = shift(k, d, 1); if (n && n !== to && isStone(s[n])) move(s, n, to); }
    } }] },
  timebomb: { tier: "gold", name: "시한폭탄", desc: "내 돌 1개를 두고, 빈칸에 폭탄을 놓는다. 서로 3수를 두면 터져 3×3 안의 모든 돌이 사라진다.",
    steps: [PUT, { say: "폭탄을 놓을 빈칸", ok: wall.ok, run: (s, k, x) => { set(s, k, "x"); s["*" + k] = x.turns + 7; } }] },
  undo: { tier: "gold", name: "시간 역행", desc: "판을 서로 3수 전으로 되돌리고, 내 돌 1개를 둔다.", steps: [PUT],
    before: g => g.history.at(-UNDO), cannot: g => g.history.length < UNDO && "서로 3수를 둔 뒤부터 쓸 수 있어요." },
  ghost: { tier: "gold", name: "투명 돌", desc: "내 돌 1개를 둔다. 상대 화면에는 3수 동안 보이지 않는다.",
    steps: [{ ...PUT, run: (s, k, x) => { set(s, k, x.me); s["?" + k] = x.turns + 6; } }] },
  renju: { tier: "gold", name: "너만 렌주룰", desc: "남은 게임 동안 상대만 3-3, 4-4, 6목 금수를 지켜야 한다. (자동)", passive: true },
  clone: { tier: "gold", name: "그림자 분신술", desc: "내 돌 1개를 두고, 상대에게는 진짜처럼 보이는 가짜 돌 2개를 놓는다. 가짜는 서로 4수 뒤에 사라진다.", steps: [PUT, FAKE, FAKE] },
  gacha: { tier: "gold", name: "가챠", desc: "내 돌 1개를 두고, 모든 등급에서 무작위 증강 1개를 뽑는다.", steps: [PUT],
    after: (g, c, next) => {
      const id = shuffled(Object.keys(AUGS).filter(a => AUGS[a].tier && !g.owned[c].some(o => o.id === a)), next)[0];
      if (!id) return;
      g.owned[c].push({ id, used: false });
      g.news.push(`가챠 결과: ${TIERS[AUGS[id].tier]} ${AUGS[id].name}!`);
    } },
  ball: { tier: "gold", name: "포획 볼", desc: "내 돌 1개를 두고, 상대 돌 1개에 볼을 던진다. 절반의 확률로 잡혀서 내 돌이 된다.", steps: [PUT, { ...erase, say: "볼을 던질 상대 돌", run() {} }],
    finish: (s, x, next) => { if (next() < .5) recolor(s, x.t[1], x.me); } },
  nuke: { tier: "gold", name: "핵 발사 감지", desc: "내 돌 1개를 두고 좌표를 찍는다. 서로 1수를 두면 핵이 떨어져 5×5 안의 모든 것이 사라진다.",
    steps: [PUT, { say: "핵을 떨어뜨릴 중심", ok: () => true, run: (s, k, x) => { s["&" + k] = x.turns + 3; } }] },
  zombie: { tier: "gold", name: "좀비", desc: "내 돌로 치는 좀비를 둔다. 서로 2수 뒤부터, 붙어 있는 상대 돌이 있으면 1개를 물어 내 돌로 만들고 좀비는 사라진다.",
    steps: [{ ...PUT, run: (s, k, x) => { set(s, k, x.me); s["z" + k] = x.turns + 5; } }] },
  loan: { tier: "gold", name: "사채", desc: "내 돌 2개를 둔다. 대신 서로 4수 뒤에 이자로 무작위 빈칸 1곳에 상대 돌이 놓인다.", steps: [put("첫 번째 돌"), put("두 번째 돌")],
    after: (g, c) => { g.debts.push({ c, at: g.turns + 8 }); } },
  pacman: { tier: "gold", name: "팩맨", desc: "고른 가장자리에서 출발해 맞은편까지 직진하며 상대 돌을 최대 2개 먹는다.",
    steps: [{ say: "출발할 가장자리", near: true, ok: (s, k, x) => isEdge(k) && lineFrom(k).some(n => s[n] === x.foe), run: (s, k, x) => lineFrom(k).filter(n => s[n] === x.foe).slice(0, 2).forEach(n => del(s, n)) }] },

  // ── 프리즘
  double: { tier: "prism", name: "연속 두기", desc: "내 돌 2개를 원하는 곳에 둔다.", steps: [put("첫 번째 돌"), put("두 번째 돌")] },
  snatch: { tier: "prism", name: "가로채기", desc: "상대 돌 1개를 없애고 내 돌 1개를 원하는 곳에 둔다.", steps: [erase, PUT] },
  strike: { tier: "prism", name: "정밀 타격", desc: "십자 5칸 안의 상대 돌만 모두 없앤다.",
    steps: [{ say: "타격 중심", ok: () => true, run: (s, k, x) => cross(k).forEach(n => { if (s[n] === x.foe) del(s, n); }) }] },
  guard: { tier: "prism", name: "구사일생", desc: "상대가 오목을 완성하면 마지막 돌이 사라져 한 번 버틴다. (자동)", passive: true },
  big: { tier: "prism", name: "큰 돌", desc: "2×2칸짜리 큰 돌을 둔다. 4칸을 차지하지만 오목을 셀 때는 돌 1개로 친다. 한 칸이라도 없어지면 통째로 사라진다.",
    steps: [{ say: "큰 돌의 왼쪽 위 칸", ok: (s, k, x) => block(k).every(n => IN.has(n) && !s[n] && !x.bans[n]), run: (s, k, x) => { for (const n of block(k)) { set(s, n, x.me); s["#" + n] = k; } } }] },
  flick2: { tier: "prism", name: "연속 알까기", desc: "알까기를 두 번 한다.", steps: [...flick, ...flick] },
  rain: { tier: "prism", name: "돌벼락", desc: "고른 5×5 안의 무작위 빈칸 3곳에 내 돌이 떨어진다.", steps: [{ ...center("떨어질 곳의 중심"), ok: (s, k) => within(k, 2).filter(n => !s[n]).length >= 3 }],
    finish: (s, x, next) => {
      for (const [, k] of within(x.t[0], 2).filter(n => !s[n]).map(n => [next(), n]).sort((a, b) => a[0] - b[0]).slice(0, 3)) set(s, k, x.me);
    } },
  thunder: { tier: "prism", name: "번개", desc: "내 돌 1개를 두고, 번개가 쳐서 무작위 상대 돌 2개와 내 돌 1개가 사라진다.", steps: [PUT],
    finish: (s, x, next) => {
      for (const [, k] of ALL.filter(n => s[n] === x.foe).map(n => [next(), n]).sort((a, b) => a[0] - b[0]).slice(0, 2)) del(s, k);
      const mine = ALL.filter(n => s[n] === x.me && n !== x.t[0]);
      if (mine.length) del(s, mine[Math.floor(next() * mine.length)]);
    } },
  stamp: { tier: "prism", name: "복사 붙여넣기", desc: "3×3 안의 내 돌 모양을 겹치지 않는 다른 3×3의 빈칸에 그대로 찍는다.",
    steps: [{ say: "복사할 곳의 중심", ok: (s, k, x) => inner(k) && square(k).some(n => s[n] === x.me), run() {} },
      { say: "붙여넣을 곳의 중심", ok: (s, k, x) => inner(k) && gap(k, x.t[0]) >= 3, run: (s, k, x) => {
        const [r, c] = rc(x.t[0]), [q, d] = rc(k);
        for (const n of square(x.t[0])) {
          const [a, b] = rc(n), to = cell(a - r + q, b - c + d);
          if (s[n] === x.me && (s["#" + n] ?? n) === n && !s[to] && !x.bans[to]) set(s, to, x.me);
        }
      } }] },
  shaky: { tier: "prism", name: "수전증", desc: "내 돌 1개를 둔다. 상대가 다음에 두는 돌은 고른 칸이나 그 옆 8칸 중 무작위 빈칸에 떨어진다.", steps: [PUT],
    after: (g, c) => { g.shaky[other(c)] = true; } },
  queen: { tier: "prism", name: "퀸 소환", desc: "상대 돌 1개를 잡으며 그 자리에 퀸이 등장한다. 내 돌로 치고, 돌을 두는 대신 8방향으로 움직이며 상대 돌을 잡을 수 있다.",
    steps: [{ say: "퀸이 잡을 상대 돌", ok: erase.ok, run: summon("Q")[0].run }] },
  tetris: { tier: "prism", name: "테트리스", desc: "가로줄 하나를 통째로 지우고 위의 돌을 모두 한 칸씩 내린 뒤, 내 돌 1개를 둔다.",
    steps: [{ say: "지울 가로줄의 아무 칸", ok: () => true, run: (s, k) => {
      const old = { ...s };
      for (const n of ALL) { const [r, c] = rc(n); if (r <= rc(k)[0]) { if (r) copy(old, cell(r - 1, c), s, n); else del(s, n); } }
    } }, PUT] },
  snap: { tier: "prism", name: "핑거 스냅", desc: "내 돌 1개를 두고 손가락을 튕긴다. 판 위의 돌이 양쪽 모두 무작위로 절반씩 사라진다.", steps: [PUT],
    finish: (s, x, next) => {
      for (const c of [x.me, x.foe]) { const all = ALL.filter(k => s[k] === c && k !== x.t[0]); for (const k of shuffled(all, next).slice(0, Math.ceil(all.length / 2))) del(s, k); }
    } },
  imposter: { tier: "prism", name: "임포스터", desc: "내 돌 1개를 두고, 상대 돌 1개를 몰래 임포스터로 만든다. 서로 3수 뒤 정체를 드러내고 내 돌이 된다.",
    steps: [PUT, { ...erase, say: "임포스터로 만들 상대 돌", run: (s, k, x) => { s["i" + k] = x.me + (x.turns + 7); } }] },
  steal: { tier: "prism", name: "소매치기", desc: "내 돌 1개를 두고, 상대가 아직 안 쓴 증강 1개를 무작위로 훔친다.", steps: [PUT],
    cannot: g => !g.owned[other(g.turn)].some(a => !a.used) && "상대에게 훔칠 증강이 없어요.",
    after: (g, c, next) => {
      const loot = shuffled(g.owned[other(c)].filter(a => !a.used), next)[0];
      g.owned[other(c)].splice(g.owned[other(c)].indexOf(loot), 1);
      g.owned[c].push(loot);
      g.news.push(`${AUGS[loot.id].name}, 훔쳤다!`);
    } },
  refill: { tier: "prism", name: "재장전", desc: "내 돌 1개를 두고, 이미 쓴 내 증강을 모두 다시 쓸 수 있게 한다.", steps: [PUT],
    cannot: g => !g.owned[g.turn].some(a => a.used) && "아직 쓴 증강이 없어요.",
    after: (g, c) => { for (const a of g.owned[c]) if (a.id !== "refill") a.used = false; } },

  // 뽑는 증강이 아니라 소환한 기물을 움직이는 행동
  go: { name: "기물 이동", desc: "돌을 두는 대신 기물을 움직인다.",
    steps: [{ say: "움직일 기물", ok: (s, k, x) => s[k] === x.me && !!s["@" + k], run() {} },
      { say: "갈 곳", near: true, ok: (s, k, x) => reach(s, x.t[0], x).includes(k), run: (s, k, x) => move(s, x.t[0], k) }] },
};

// 고른 칸까지 적용한 판과 상황. 고를 수 없는 칸이 섞여 있으면 null
export function runSteps(g, id, targets) {
  const me = g.turn, foe = other(me), s = { ...AUGS[id].before?.(g) ?? g.s }, t = [];
  const x = () => ({ me, foe, fresh: g.fresh[foe], bans: g.bans, turns: g.turns, t: [...t] });
  for (const k of targets) {
    const step = AUGS[id].steps[t.length];
    if (!step || !IN.has(k) || !step.ok(s, k, x())) return null;
    step.run(s, k, x());
    settle(s);
    t.push(k);
  }
  return { s, x: x() };
}

// 큰 돌이 차지한 칸들은 한 줄에서 1개로 셈
const countOf = (s, line) => new Set(line.map(k => s["#" + k] ?? k)).size;
const fiveAt = (s, k) => DIRS.map(d => runOf(s, k, d)).find(l => countOf(s, l) >= 5) ?? null;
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
const lockedBy = (before, after, foe) => ALL.filter(k => before[k] === foe && !after[k]);
const diff = (a, b) => ALL.filter(k => a[k] !== b[k]);

function whyNot(g, s) {
  if (!diff(g.s, s).length) return "아무 일도 일어나지 않아요.";
  if (ALL.some(k => isStone(s[k]) && fiveAt(s, k))) return "증강이나 기물로 오목을 만들 수는 없어요.";
  const before = winningCells(g.s, g.turn);
  if (winningCells(s, g.turn).some(k => !before.includes(k))) return "증강이나 기물로 내 4를 만들 수는 없어요.";
  return null;
}

// 대상을 다 고른 증강의 결과 { s, why }. why가 있으면 쓸 수 없음. 무작위 효과는 쓸 수 있는 결과가 나올 때까지 다시 굴림
export function resolve(g, id, targets) {
  const { finish } = AUGS[id], next = random(g.seed + g.turns * 31337);
  for (let tries = 0; ; tries++) {
    const { s, x } = runSteps(g, id, targets);
    finish?.(s, x, next);
    settle(s);
    const why = whyNot(g, s);
    if (!why || !finish || tries === 30) return { s, why };
  }
}

function random(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// 등급은 회차마다 무작위, 두 사람은 같은 등급. 두 화면이 같은 결과를 계산하도록 방의 seed로만 뽑음
const tierOf = (seed, round) => Object.keys(TIERS)[Math.floor(random(seed + round * 15485863)() * 3)];
function offersOf(seed, round, c, owned, tier) {
  const next = random(seed + round * 7919 + (c === "b" ? 0 : 104729));
  const pool = Object.keys(AUGS).filter(id => AUGS[id].tier === tier && !owned.some(a => a.id === id));
  return pool.map(id => [next(), id]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(x => x[1]);
}

const hasRenju = (g, c) => g.owned[other(c)].some(a => a.id === "renju");
// 상대의 "너만 렌주룰" 때문에 c가 k에 둘 수 없는 이유
function renjuBan(g, c, k) {
  const real = { ...g.s, [k]: c }, five = fiveAt(real, k);
  if (five && countOf(real, five) === 5) return null;
  // shortcut: 3-3·4-4는 큰 돌을 두 칸으로 봄, 큰 돌과 너만 렌주룰이 함께 나온 판에서 금수가 어긋나면 banOf도 개수로 세게 바꾸기
  const s = {};
  for (const n of ALL) if (g.s[n]) s[n] = g.s[n] === c ? "b" : "x";
  const why = banOf(s, k);
  return why && `${why} 금수 자리예요.`;
}

export const newAugGame = seed => ({ seed, s: {}, line: null, turn: "b", bans: {}, turns: 0, changed: [], note: null, boom: false, draft: null,
  owned: { b: [], w: [] }, fresh: { b: [], w: [] }, fx: {}, shaky: {}, cheat: {}, debts: [], news: [], history: [], log: [], ids: 0 });

// 한 수가 끝날 때마다 일어나는 일. 무언가 터졌으면 true. 저절로 바뀌는 돌로는 오목이 되지 않음
function tick(g, s, turns, next, news) {
  let boom = false;
  const turnInto = (k, c) => { 
    const old = s[k];
    recolor(s, k, c);
    if (!unitOf(s, k).some(n => fiveAt(s, n))) return true;
    if (old) recolor(s, k, old); else delete s[k];
    return false;
  };
  for (const k of ALL) {
    if (s["*" + k] <= turns) { square(k).forEach(n => del(s, n)); boom = true; }
    if (s["&" + k] <= turns) { delete s["&" + k]; within(k, 2).forEach(n => del(s, n)); boom = true; news.push("핵이 떨어졌어요!"); }
    if (s["~" + k] && +s["~" + k].slice(1) <= turns) del(s, k);
    const imposter = s["i" + k];
    if (imposter && +imposter.slice(1) <= turns && (s[k] === imposter[0] || turnInto(k, imposter[0]))) { delete s["i" + k]; news.push("임포스터가 정체를 드러냈어요!"); }
    const bite = s["z" + k];
    if (bite <= turns) {
      const victim = shuffled(square(k).filter(n => s[n] === other(s[k])), next).find(n => turnInto(n, s[k]));
      if (victim) {
        news.push("좀비가 돌을 물었어요!");
        del(s, k);
      }
    }
  }
  for (const k of ALL.filter(n => s["c" + n])) {
    if (s["c" + k] <= turns) { del(s, k); news.push("고양이가 떠났어요."); continue; }
    const to = shuffled(square(k).filter(n => n !== k && s[n] !== "x"), next)[0];
    if (!to) continue;
    if (s[to]) news.push("고양이가 돌을 떨어뜨렸어요!");
    move(s, k, to);
  }
  for (const debt of g.debts.filter(d => d.at === turns)) {
    let due = 1;
    for (const k of shuffled(ALL.filter(n => !s[n]), next)) if (due && turnInto(k, other(debt.c))) due--;
    news.push("사채 이자가 나갔어요! 상대 돌 1개가 생겼어요.");
  }
  settle(s);
  return boom;
}

export function act(g, text) {
  const [c, a, b] = text.split(":"), foe = other(c), news = [];
  let boom = false;
  if (c !== g.turn) return;
  let s, landed = a, bans = {}, note = null, line = null, after;
  if (b === undefined) {
    if (!IN.has(a) || g.s[a] || g.bans[a] || hasRenju(g, c) && renjuBan(g, c, a)) return;
    if (g.shaky[c]) {
      const spots = square(a).filter(k => !g.s[k] && !g.bans[k]);
      landed = spots[Math.floor(random(g.seed + g.turns * 31337)() * spots.length)];
      g.shaky[c] = false;
    }
    s = { ...g.s };
    set(s, landed, c);
    if (s["!" + landed]) {
      del(s, landed);
      delete s["!" + landed];
      boom = true;
      news.push("지뢰를 밟았어요!");
    } else line = fiveAt(s, landed);
    const guard = line && g.owned[foe].find(x => x.id === "guard" && !x.used);
    if (guard) { guard.used = true; del(s, landed); line = null; note = { who: foe, id: "guard" }; }
  } else {
    const aug = Object.hasOwn(AUGS, a) && AUGS[a], mine = a === "go" ? {} : g.owned[c].find(x => x.id === a && !x.used);
    const targets = b.match(/../g) ?? [];
    if (!aug || !mine || aug.passive || aug.cannot?.(g) || targets.length !== aug.steps.length || !runSteps(g, a, targets)) return;
    const done = resolve(g, a, targets);
    if (done.why) return;
    mine.used = true;
    s = done.s;
    after = aug.after;
    if (aug.lock) for (const k of lockedBy(g.s, s, foe)) bans[k] = "방금 지워진 자리라 이번 차례에는 둘 수 없어요.";
    if (aug.leash) for (const k of ALL) if (!s[k] && gap(k, targets[0]) > 2) bans[k] = "이번 차례에는 5×5 안에만 둘 수 있어요.";
    if (a !== "go") note = { who: c, id: a, t: targets };
  }
  if (ALL.every(k => s[k] || bans[k])) bans = {}; // 둘 곳이 하나도 안 남으면 제한을 풂
  const turns = g.turns + 1;
  const next = random(g.seed + turns * 48611);
  if (!line) boom = tick(g, s, turns, next, news) || boom;
  for (const k of ALL) if (s[k]) s["n" + k] ??= ++g.ids;
  const changed = [...new Set([...b === undefined ? [landed] : [], ...diff(g.s, s)])];
  g.fresh[c] = changed.filter(k => s[k] === c);
  g.history.push(g.s);
  if (note) g.log.push({ ...note, turns });
  Object.assign(g, { s, bans, note, line, changed, boom, news, turn: foe, turns });
  after?.(g, c, next);
}

// 기록을 처음부터 다시 두어 현재 판을 만듦. 규칙에 어긋난 기록은 무시되므로 조작해도 효과가 없음
function augGame({ seed, acts = {}, picks = {} }) {
  const g = newAugGame(seed);
  let round = 0;
  for (let i = 0; !g.line; i++) {
    while (g.turns === round * ROUND_TURNS) {
      round++;
      const draft = { round, tiers: {} };
      for (const c of ["b", "w"]) {
        const tier = draft.tiers[c] = g.cheat[c] ? "prism" : tierOf(seed, round);
        const offers = offersOf(seed, round, c, g.owned[c], tier), id = picks[round + c];
        if (id) g.owned[c].push({ id: offers.includes(id) ? id : offers[0], used: false });
        else if (offers.length) draft[c] = offers;
      }
      g.cheat = {};
      if (draft.b || draft.w) { g.draft = draft; return g; }
    }
    const text = acts[actKey(i)];
    if (!text) break;
    act(g, text);
  }
  if (!g.line && hasRenju(g, g.turn)) for (const k of ALL) {
    const why = !g.s[k] && !g.bans[k] && renjuBan(g, g.turn, k);
    if (why) g.bans[k] = why;
  }
  return g;
}

export const actKey = i => "a" + String(i).padStart(4, "0");

export function gameOf(room) {
  const g = room.mode === "aug" ? augGame(room) : renjuGame(room.moves);
  // 둘 곳이 없으면(금수·막힌 자리만 남은 경우 포함) 무승부
  g.full = ALL.every(k => g.s[k] || g.bans[k]);
  return g;
}
