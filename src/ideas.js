import { PIECES, VALUE, startBoard, origins, attacked, play } from './core.js';
import { openingTwins, readTree } from './engine.js';

// ---------- The ideas ----------
// Each function finds one thing in your games, or returns null when there is nothing to say. No page code here, so tests can run it.
export const bare = m => m.replace(/[+#!?]+$/, ''), SLOW = /daily|correspondence/i;
export const most = (list, score) => list.reduce((a, b) => a === null || score(b) > score(a) ? b : a, null);

// The page's data, from its compact form.
export function unpack(D) {
  D.tree = readTree(D.tree, D.legends.length);
  D.ageTree = readTree(D.ageTree, D.ages.length);
  D.ghosts = readGhosts(D.ghosts);
  D.wins.forEach(list => list.forEach(w => { w.moves = w.moves.split(' '); }));
  return D;
}

// Material after every ply, seen from the side of s.
export function balances(moves, s) {
  const b = startBoard(), out = [];
  for (let i = 0, sum = 0; i < moves.length; i++) {
    const side = i % 2 ? -1 : 1, m = play(b, moves[i], side);
    if (!m) break;
    out.push(sum += side * s * (VALUE[m.cap] + (m.type === 1 ? VALUE[Math.abs(b[m.to])] - 1 : 0))); // the second part is a promotion
  }
  return out;
}

// 1. Ghost game: the longest start you share with a game between two of the 48.
// One line per game, sorted: white, black, White's result, year, moves shared with the line before, the other moves.
export function readGhosts(text) {
  let last = [];
  return text.split('\n').map(row => {
    const [w, b, res, year, shared, rest] = row.split(',');
    last = [...last.slice(0, shared), ...(rest ? rest.split(' ') : [])];
    return { w: +w, b: +b, res: +res, year: +year, moves: last, line: last.join(' ') + ' ' };
  });
}

export function ghost(games, D) {
  const G = D.ghosts, same = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };
  let best = null;
  for (const game of games) {
    const mine = game.moves.slice(0, 40).map(bare), line = mine.join(' ') + ' ';
    let lo = 0, hi = G.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (G[mid].line < line) lo = mid + 1; else hi = mid; }
    const plies = Math.max(...[lo - 1, lo].map(i => G[i] ? same(mine, G[i].moves) : 0)); // sorted, so the closest game is a neighbour
    if (plies < (best ? best.plies : 10)) continue;
    const start = mine.slice(0, plies).join(' ') + ' ', path = [];
    for (let i = lo; G[i]?.line.startsWith(start); i++) path.push(G[i]);
    for (let i = lo - 1; G[i]?.line.startsWith(start); i--) path.push(G[i]);
    const row = most(path, r => -(r.year || 9999)); // popular theory was new once: take the oldest
    if (!best || plies > best.plies || row.year < best.row.year) best = { plies, row, game };
  }
  return best;
}

// 2. Chess age: every decade is one more "player".
export const age = (games, D) => {
  const rank = openingTwins(games, { legends: D.ages, tree: D.ageTree });
  return rank[0].score > 0 ? rank : null;
};

// The year in numbers: plain facts about every game. `clock` is what is left after each move, so the time spent is what is gone plus the increments.
// `at` turns a game's time into a Date that reads as the clock on the player's wall: a server lives in another time zone.
export function stats(games, at = time => new Date(time * 1000)) {
  const list = [...games].sort((a, b) => a.time - b.time), quick = list.filter(g => !SLOW.test(g.speed));
  if (list.length < 10) return null;
  const score = l => l.length ? l.reduce((a, g) => a + g.res, 0) / l.length : null, group = (l, key) => Object.values(l.reduce((m, g) => { (m[key(g)] ||= []).push(g); return m; }, {}));
  const when = g => at(g.time), days = group(list, g => when(g).toDateString()), wins = list.filter(g => g.res === 1), length = g => Math.ceil(g.moves.length / 2);
  const run = res => { let now = 0, best = { n: 0 }; for (const g of list) { now = g.res === res ? now + 1 : 0; if (now > best.n) best = { n: now, end: g }; } return best; };
  const spent = quick.reduce((sum, g) => sum + [0, 1].reduce((a, side) => { const c = (g.clock || []).filter((_, i) => i % 2 === side); return a + (c.length > 1 ? Math.max(0, c[0] - c[c.length - 1] + (g.inc || 0) * (c.length - 1)) : 0); }, 0), 0);
  const main = most(group(quick.filter(g => g.rated && g.elo), g => g.speed), l => l.length), hours = group(quick, g => when(g).getHours()).filter(l => l.length >= Math.max(20, list.length * .04));
  const slot = l => ({ hour: when(l[0]).getHours(), score: score(l) }), by = how => wins.length ? wins.filter(g => g.how === how).length / wins.length : 0;
  const midnight = g => new Date(when(g).getFullYear(), when(g).getMonth(), when(g).getDate()), pauses = days.slice(1).map((l, i) => ({ from: days[i][0], days: Math.round((midnight(l[0]) - midnight(days[i][0])) / 864e5) - 1 }));
  return {
    games: list.length, days: days.length, calendar: days.map(l => ({ month: when(l[0]).getMonth(), day: when(l[0]).getDate(), games: l.length })), clock: Array.from({ length: 24 }, (_, h) => quick.filter(g => when(g).getHours() === h).length), pause: most(pauses, x => x.days), hours: spent / 3600, score: score(list), won: wins.length, lost: list.filter(g => g.res === 0).length,
    white: score(list.filter(g => g.s === 1)), black: score(list.filter(g => g.s === -1)),
    rating: main && { speed: main[0].speed, from: main[0].elo, to: main[main.length - 1].elo, peak: most(main, g => g.elo) },
    scalp: most(wins.filter(g => g.rated && g.vsRating), g => g.vsRating), winning: run(1), losing: run(0), busiest: most(days, l => l.length),
    best: hours.length > 1 ? slot(most(hours, score)) : null, worst: hours.length > 1 ? slot(most(hours, l => -score(l))) : null,
    longest: most(list, length), length: list.reduce((a, g) => a + length(g), 0) / list.length,
    ways: wins.length ? [['by checkmate', by('by checkmate')], ['on time', by('on time')], ['by resignation', by('by resignation')]].sort((a, b) => b[1] - a[1]) : null,
  };
}

// 3. Breaking point: after how many losses in a row do you start to lose more? Every number from 1 to 7 is tried and the clearest one wins.
// Trying seven finds something in pure luck too: simulated players without any tilt get past 2.2 standard errors about once in twenty. So below
// that it is only a slip, and the page says that luck could do it. Below 1 it is nothing. Some people play better after losing.
// Needs every game, also the very short ones: a loss in five moves is a loss.
export function breaking(games) {
  const by = {}, mean = l => l.reduce((a, g) => a + g.res, 0) / l.length;
  for (const g of games) if (g.rated && g.elo && !SLOW.test(g.speed)) (by[g.speed] ||= []).push(g);
  const list = most(Object.values(by), l => l.length)?.sort((a, b) => a.time - b.time);
  if (!list) return null;
  const rested = list.map((g, i) => i > 0 && g.time - list[i - 1].time > 3600), all = mean(list), spread = Math.sqrt(list.reduce((a, g) => a + (g.res - all) ** 2, 0) / list.length);
  let row = 0;
  const at = list.map((g, i) => { const now = rested[i] ? 0 : row; row = g.res === 0 ? now + 1 : 0; return now; }); // losses in a row before each game
  const places = [1, 2, 3, 4, 5, 6, 7].map(n => ({ n, over: list.filter((_, i) => at[i] >= n), under: list.filter((_, i) => at[i] < n) })).filter(x => x.over.length >= 20 && x.under.length >= 20)
    .map(({ n, over, under }) => ({ n, count: over.length, over: mean(over), under: mean(under), far: (mean(under) - mean(over)) / (spread * Math.sqrt(1 / over.length + 1 / under.length) || 1) }));
  if (!places.length) return null;
  const worst = most(places, x => x.far), best = worst.far > 2.2 ? worst : most(places, x => Math.abs(x.far));
  const bars = [];
  for (let n = 0, left = list.length; left; n++) { // the last bar takes the rest, once fewer than 10 games would be left for the next
    const rest = list.filter((_, i) => at[i] > n), last = rest.length < 10 || n === 7, here = list.filter((_, i) => at[i] === n || last && at[i] > n);
    bars.push({ n, last: last && rest.length > 0, score: mean(here), games: here.length });
    left = last ? 0 : rest.length;
  }
  return { ...best, kind: best.far > 2.2 ? 'break' : Math.abs(best.far) < 1 ? 'none' : best.far > 0 ? 'slip' : 'better', speed: list[0].speed, bars };
}

// 4. Robberies: five or more points behind for six plies in a row, and still won. A gift is the mirror image.
export function robberies(games) {
  const out = { stolen: [], given: [] };
  for (const game of games) {
    if (game.res === .5) continue;
    const sign = game.res ? -1 : 1, v = balances(game.moves, game.s).map(x => x * sign);
    let behind = 0, ply = 0;
    for (let i = 5; i < v.length; i++) { const held = Math.min(...v.slice(i - 5, i + 1)); if (held > behind) { behind = held; ply = i; } }
    if (behind >= 5) out[game.res ? 'stolen' : 'given'].push({ game, behind, plies: ply + 1 });
  }
  return out.stolen.length + out.given.length ? out : null;
}

// 5 and 6. Follows your 16 pieces through one game. Squares are seen from your side, so a1 is always your queenside rook.
// Returns null if a move cannot be played.
export function follow(moves, s) {
  const b = startBoard(), who = Array.from(b, (p, q) => p ? q : -1), seen = q => s === 1 ? q : q ^ 56, deaths = [];
  const pieces = Array.from({ length: 16 }, () => ({ moves: 0, captures: 0, alive: 1 }));
  let last;
  for (let i = 0; i < moves.length; i++) {
    const side = i % 2 ? -1 : 1, taken = b.slice(), m = last = play(b, moves[i], side), at = m && (m.cap && !taken[m.to] ? m.to - 8 * side : m.to); // en passant kills beside, not on, the target
    if (!m) return null;
    if (m.cap && side !== s) { deaths.push({ square: seen(at), by: m.type }); pieces[seen(who[at])].alive = 0; }
    if (at !== m.to) who[at] = -1;
    if (m.castle) { const h = side === 1 ? 0 : 56, [from, to] = m.castle === 2 ? [0, 3] : [7, 5]; who[h + to] = who[h + from]; who[h + from] = -1; if (side === s) pieces[seen(who[h + to])].moves++; }
    who[m.to] = who[m.from]; who[m.from] = -1;
    if (side === s) { const p = pieces[seen(who[m.to])]; p.moves++; if (m.cap) p.captures++; }
  }
  return { deaths, pieces, mate: /#$/.test(moves[moves.length - 1]) ? last.type : 0 };
}

// The same totals for you and for data/normal.json.
export function tally(games) {
  const t = { games: 0, deaths: 0, mates: 0, square: Array(64).fill(0), by: Array(7).fill(0), mate: Array(7).fill(0), pieces: Array.from({ length: 16 }, () => ({ moves: 0, still: 0 })) };
  for (const g of games) {
    const f = follow(g.moves, g.s);
    if (!f) continue;
    t.games++;
    f.deaths.forEach(d => { t.square[d.square]++; t.by[d.by]++; t.deaths++; });
    if (g.res === 0 && f.mate) { t.mate[f.mate]++; t.mates++; }
    f.pieces.forEach((p, i) => { t.pieces[i].moves += p.moves; t.pieces[i].still += !p.moves; });
  }
  return t;
}

export const STAFF = ['queenside rook', 'queenside knight', 'queenside bishop', 'queen', 'king', 'kingside bishop', 'kingside knight', 'kingside rook', ...[...'abcdefgh'].map(f => f + ' pawn')];
export function graveyard(t, normal) {
  const usual = normal.deathSquares.map(x => x * t.deaths), heat = t.square.map((n, q) => (n + 10) / (usual[q] + 10)); // + 10 calms down small squares
  const square = most(t.square.map((_, q) => q).filter(q => t.square[q] >= 20), q => heat[q]);
  if (square === null || heat[square] <= 1) return null;
  // the piece that does it most compared with normal, if the difference is worth a sentence
  const stands = (count, all, normal) => { const p = most([1, 2, 3, 4, 5].filter(p => count[p] >= 10), p => count[p] / normal[p]), x = p && { p, share: count[p] / all, usual: normal[p] }; return x && x.share >= .1 && x.share > 1.1 * x.usual ? x : null; };
  const takers = [1, 2, 3, 4, 5].map(p => ({ p, share: t.by[p] / t.deaths, work: t.by[p] / t.deaths / normal.killedBy[p] }));
  return { square, heat, times: t.square[square] / usual[square], takers, killer: stands(t.by, t.deaths, normal.killedBy), mater: t.mates >= 20 ? stands(t.mate, t.mates, normal.matedBy) : null };
}

export function employee(t, normal) {
  if (t.games < 20) return null;
  const staff = t.pieces.map((p, i) => {
    const n = normal.pieces[i], moves = p.moves / t.games, still = p.still / t.games;
    return { i, moves, still, n, work: moves / n.moves, rest: (still - n.neverMoved) / n.neverMovedSpread };
  });
  const best = most(staff, p => p.work);
  const lazy = most(staff.filter(p => p !== best), p => p.rest);
  return { staff, best, lazy: lazy.still > lazy.n.neverMoved + .02 ? lazy : null };
}

// 7. Longest think: previous clock - this clock + increment. Not in daily games, not on the first move.
export function longestThink(games) {
  let best = null;
  for (const game of games) {
    if (!game.clock || SLOW.test(game.speed)) continue;
    for (let i = game.s === 1 ? 2 : 3; i < Math.min(game.clock.length, game.moves.length); i += 2) {
      const seconds = game.clock[i - 2] - game.clock[i] + game.inc;
      if (seconds > (best ? best.seconds : 0)) best = { seconds, game, ply: i };
    }
  }
  return best;
}

// 11. Thinking time: the longest think of each game against its result, for you and for your opponents in the same games.
// The limit is where the score changes most. Trying every place finds one in pure luck too, so it has to pass 2.9 standard errors (5% by chance).
export function thinking(games) {
  const by = {}, mean = l => l.reduce((a, x) => a + x.res, 0) / l.length;
  for (const g of games) if (g.clock && !SLOW.test(g.speed)) (by[g.speed] ||= []).push(g);
  const side = (list, who) => list.map(g => {
    let at = 0;
    for (let i = g.s === who ? 2 : 3; i < Math.min(g.clock.length, g.moves.length); i += 2) at = Math.max(at, g.clock[i - 2] - g.clock[i] + g.inc);
    return { at, res: who === 1 ? g.res : 1 - g.res };
  }).filter(x => x.at > 0).sort((a, b) => a.at - b.at);
  const split = (list, at) => { const over = list.filter(x => x.at > at), under = list.filter(x => x.at <= at); return over.length && under.length ? { over: mean(over), under: mean(under) } : null; };
  const found = Object.entries(by).filter(([, list]) => list.length >= 80).sort((a, b) => b[1].length - a[1].length).map(([speed, list]) => {
    const you = side(list, 1), them = side(list, -1), n = you.length, all = mean(you), spread = Math.sqrt(you.reduce((a, x) => a + (x.res - all) ** 2, 0) / n);
    let sum = 0, best = 0, at = null;
    you.forEach((x, i) => {
      sum += x.res - all;
      const k = i + 1, far = Math.abs(sum) / (spread * Math.sqrt(k * (n - k) / n) || 1);
      if (k >= n * .25 && k <= n * .85 && far > best) { best = far; at = x.at; }
    });
    const step = at < 20 ? 1 : 5, limit = best > 2.9 ? Math.max(step, Math.round(at / step) * step) : null, middle = you[n >> 1].at;
    // The score around each length of think: the games nearest to it, up to a fifth of them on each side, the nearest counting most.
    const near = (l, x) => {
      const reach = l.length / 5, found = l.findIndex(y => y.at >= x), at = found < 0 ? l.length : found;
      let sum = 0, weight = 0;
      for (let i = Math.max(0, Math.ceil(at - reach)); i < Math.min(l.length, at + reach); i++) { const w = 1 - Math.abs(i - at) / reach; sum += w * l[i].res; weight += w; }
      return sum / weight;
    };
    const from = you[Math.floor(n * .08)].at, to = you[Math.floor(n * .92)].at, line = Array.from({ length: 61 }, (_, i) => { const x = from + (to - from) * i / 60; return { x, real: near(you, x), other: near(them, x) }; });
    return { speed, games: n, limit, you: split(you, limit ?? middle), them: split(them, limit ?? middle), line };
  }).filter(x => x.you);
  const main = found.find(x => x.limit !== null) || (found[0]?.games >= 150 ? found[0] : null);
  return main && { ...main, others: found.filter(x => x !== main && x.limit !== null) };
}

// Was it right? Stockfish speaks in squares ("g1f3"), people in names ("Nf3").
export const square = q => 'abcdefgh'[q & 7] + ((q >> 3) + 1);
export function squares(moves) {
  const b = startBoard();
  return moves.map((san, i) => { const m = play(b, san, i % 2 ? -1 : 1); return square(m.from) + square(m.to) + (m.type === 1 && (m.to < 8 || m.to > 55) ? ' pnbrq'[Math.abs(b[m.to])] : ''); });
}

export function nameOf(b, move) {
  const at = i => move.charCodeAt(i) - 97 + 8 * (move[i + 1] - 1), from = at(0), to = at(2), piece = b[from], type = Math.abs(piece), s = Math.sign(piece);
  if (type === 6 && Math.abs(from - to) === 2) return to > from ? 'O-O' : 'O-O-O';
  if (type === 1) return ((from ^ to) & 7 ? square(from)[0] + 'x' : '') + square(to) + (move[4] ? '=' + move[4].toUpperCase() : '');
  const legal = q => { const c = b.slice(); c[to] = c[q]; c[q] = 0; return !attacked(c, c.indexOf(6 * s), -s); };
  const twins = origins(b, to, piece).filter(q => q !== from && legal(q)); // others of the same kind that could go there too
  const own = !twins.length ? '' : twins.every(q => (q ^ from) & 7) ? square(from)[0] : twins.every(q => q >> 3 !== from >> 3) ? square(from)[1] : square(from);
  return PIECES[type - 1] + own + (b[to] ? 'x' : '') + square(to);
}

// Stockfish's last word on each move it looked at, best first, with the winning chances in percent (Lichess's formula).
export function ranking(lines) {
  const last = [];
  for (const l of lines) { const m = / multipv (\d+) score (cp|mate) (-?\d+) .*?pv (\S+)/.exec(l); if (m) last[m[1] - 1] = { move: m[4], win: m[2] === 'mate' ? (m[3] > 0 ? 100 : 0) : 100 / (1 + Math.exp(-.00368208 * m[3])) }; }
  return last;
}

// `all`: every legal move, ranked quickly. `final`: a deeper look at the top three and yours.
export function verdict(all, final, mine) {
  const best = final[0], own = final.find(x => x.move === mine), count = all.length, lost = best.win - own.win;
  const place = own === best ? 1 : Math.max(2, all.findIndex(x => x.move === mine) + 1);
  const word = count === 1 ? 'The only move' : place === 1 ? 'The best move' : best.win < 10 ? 'Already lost' : lost < 5 ? 'Right' : lost < 10 ? 'Almost right' : place === count ? 'The worst move' : place > count * 2 / 3 ? 'One of the worst' : 'Wrong';
  return { word, place, count, best: best.move, from: best.win / 100, to: own.win / 100, lost };
}

// 9. Homework: your twin's wins that start the way you play.
export function homework(games, wins) {
  const known = new Set(games.flatMap(g => { let line = g.s + ''; return g.moves.slice(0, 30).map(m => line += ' ' + bare(m)); }));
  const list = wins.map(w => { let line = w.s + '', plies = 0; for (const m of w.moves) { if (!known.has(line += ' ' + bare(m))) break; plies++; } return { ...w, plies }; });
  const best = list.filter(w => w.plies >= 6).sort((a, b) => b.plies - a.plies).slice(0, 3);
  return best.length ? best : null;
}

// The end of the page: three things to do better next year, from what the other ideas found. The most useful first.
export const oldness = (decade, year) => Math.max(1, year - decade - 5); // from the middle of the decade
export function resolutions({ year, tilt, odd, t, grave, staff, decade, games, normal }) {
  const pc = v => Math.round(100 * v) + '%';
  return [
    tilt && (tilt.kind === 'break' || tilt.kind === 'slip') && ['Stop after ' + tilt.n + (tilt.n === 1 ? ' loss' : ' losses in a row'), 'After that you score ' + pc(tilt.over) + ', in your other games ' + pc(tilt.under) + '.'],
    odd && odd.given.length > 1 && odd.given.length / games > normal.given && ['Finish your won games', 'You gave away ' + odd.given.length + ' this year.'],
    staff?.lazy && ['Wake up your ' + STAFF[staff.lazy.i], 'It never moved in ' + pc(staff.lazy.still) + ' of your games.'],
    grave && ['Take care on ' + square(grave.square), 'You lost ' + t.square[grave.square].toLocaleString('en') + ' pieces there.'],
    decade && decade < 1950 && ['Learn a newer opening', 'Yours are about ' + oldness(decade, year) + ' years old.'],
    staff && ['Give your ' + STAFF[staff.best.i] + ' a rest', 'It made ' + staff.best.moves.toFixed(1) + ' moves a game, usual ' + staff.best.n.moves.toFixed(1) + '.'],
  ].filter(Boolean).slice(0, 3);
}
