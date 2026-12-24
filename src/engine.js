// ---------- Style: 14 habits measured in every game ----------
// what a high value means, what a low value means, what is counted, how to print it
const pct = v => Math.round(v * 100) + '%', fine = v => (v * 100).toFixed(1) + '%', dec = v => v.toFixed(1), dec2 = v => v.toFixed(2), whole = v => String(Math.round(v)), signed = v => (v > 0 ? '+' : '') + v.toFixed(2).replace('-0.00', '0.00');
const TRAITS = [
  ['Grinds out long wins', 'Wins fast', 'moves in an average win', whole],
  ['Captures whenever possible', 'Keeps the tension', 'moves that capture', fine],
  ['Aims at the king', 'Plays away from the king', 'piece moves landing beside the enemy king', fine],
  ['Happy to retreat', 'Only goes forward', 'piece moves that step back', fine],
  ['Trades queens early', 'Keeps the queens on', 'games without queens by move 25', pct],
  ['Heads for endgames', 'Settles it before the endgame', 'games that become an endgame', pct],
  ['Throws the g and h pawns forward', 'Keeps the kingside pawns home', 'g and h pawn pushes per game', dec2],
  ['Grabs space with the a and b pawns', 'Leaves the a and b pawns alone', 'a and b pawn pushes per game', dec2],
  ['Locks the position', 'Opens the position', 'blocked pawn pairs at move 20', dec2],
  ['Wins from behind in material', 'Rarely plays from behind', 'wins and draws after being two points down', pct],
  ['Castles late', 'Castles early', 'average castling move', dec],
  ['Likes bishops', 'Likes knights', 'extra bishops over the opponent at move 20', signed],
  ['Leads with pawns', 'Leads with pieces', 'moves made with pawns', fine],
  ['Fianchettoes', 'Rarely fianchettoes', 'games with a fianchetto', pct],
];

// One game from the side of s (1 White, -1 Black); res 1, .5 or 0. null = does not apply.
function habits(moves, s, res) {
  const total = Math.ceil(moves.length / 2);
  if (total < 10) return null;
  const b = startBoard(), left = { 1: [0, 8, 2, 2, 2, 1], [-1]: [0, 8, 2, 2, 2, 1] };
  const pieces = c => 3 * (left[c][2] + left[c][3]) + 5 * left[c][4] + 9 * left[c][5];
  let king = s === 1 ? 60 : 4, n = 0, caps = 0, pawn = 0, steps = 0, back = 0, active = 0, atKing = 0;
  let gh = 0, ab = 0, castled = 0, fianchetto = 0, queensOff = 0, ending = 0, down = 0, behind = 0, locked = null, bishops = null;
  for (let i = 0; i < moves.length; i++) {
    const side = i % 2 ? -1 : 1, no = (i >> 1) + 1, m = play(b, moves[i], side);
    if (!m) return null;
    if (m.cap) left[-side][m.cap]--;
    const file = m.to & 7, rank = side === 1 ? (m.to >> 3) + 1 : 8 - (m.to >> 3), from = side === 1 ? (m.from >> 3) + 1 : 8 - (m.from >> 3);
    if (m.type === 1 && rank === 8) { left[side][1]--; left[side][Math.abs(b[m.to])]++; }
    if (side !== s) { if (m.type === 6) king = m.to; }
    else {
      if (m.castle) castled = no;
      if (m.type === 3 && no <= 12 && rank === 2 && (file === 1 || file === 6)) fianchetto = 1;
      if (m.type === 1 && no <= 25 && rank >= 4) { if (file >= 6) gh++; if (file <= 1) ab++; }
      if (no <= 40) {
        n++;
        if (m.cap) caps++;
        if (m.type === 1) pawn++;
        else if (!m.castle) { steps++; if (rank < from && !m.cap) back++; }
        if (m.type > 1 && m.type < 6 && no >= 8 && no <= 35) {
          active++;
          if (Math.max(Math.abs(file - (king & 7)), Math.abs((m.to >> 3) - (king >> 3))) <= 2) atKing++;
        }
      }
    }
    if (!queensOff && !left[1][5] && !left[-1][5]) queensOff = no;
    if (!ending && pieces(1) <= 13 && pieces(-1) <= 13) ending = no;
    down = pieces(s) + left[s][1] - pieces(-s) - left[-s][1] <= -2 && i < 100 ? down + 1 : 0;
    if (down >= 8) behind = 1;
    if (i === 39 || (locked === null && i === moves.length - 1 && i >= 30)) {
      locked = 0;
      for (let q = 8; q < 48; q++) if (b[q] === 1 && b[q + 8] === -1) locked++;
      bishops = left[s][3] - left[s][2] - left[-s][3] + left[-s][2];
    }
  }
  return [
    res === 1 ? Math.min(total, 80) : null, caps / n, active >= 5 ? atKing / active : null, steps > 3 ? back / steps : null,
    total >= 20 ? +(queensOff > 0 && queensOff <= 25) : null, total >= 25 ? +(ending > 0 && ending <= 45) : null, gh, ab,
    locked, res > 0 ? behind : null, castled ? Math.min(castled, 20) : null, bishops, pawn / n, fianchetto,
  ];
}

// How far a set of games sits from what is normal for that rating and speed, trait by trait.
function styleOf(games, D) {
  const sum = TRAITS.map(() => [0, 0, 0]); // value, peer value, games
  for (const g of games) {
    const h = habits(g.moves, g.s, g.res);
    if (!h) continue;
    const x = (Math.min(2800, Math.max(500, g.rating)) - 1500) / 1000, peer = D.peers[g.speed] || D.peers[/bullet/i.test(g.speed) ? 'bullet' : 'rapid'];
    h.forEach((v, t) => { if (v !== null) { const [a, b, c] = peer[t]; sum[t][0] += v; sum[t][1] += a + b * x + c * x * x; sum[t][2]++; } });
  }
  return sum.map(([v, p, n], t) => {
    const [sd, noise] = D.spread[t];
    return n ? { you: v / n, peers: p / n, z: (v - p) / n / sd * n / (n + noise) } : { you: 0, peers: 0, z: 0 };
  });
}

function styleTwins(games, D) {
  const you = styleOf(games, D), len = a => Math.hypot(...a);
  const u = you.map(t => Math.max(-2.5, Math.min(2.5, t.z)));
  return {
    you,
    rank: D.legends.map((l, i) => ({ i, score: l.z.reduce((a, z, t) => a + z * u[t], 0) / (len(l.z) * len(u) || 1) })).sort((a, b) => b.score - a.score),
  };
}

// ---------- Openings: would the legend have played your first 8 moves? ----------
const DEPTH = 8;

function openingMoves(moves, s) { // [position, move] for each of your own decisions
  const b = startBoard(), out = [];
  for (let i = 0; i < Math.min(moves.length, 2 * DEPTH); i++) {
    const side = i % 2 ? -1 : 1, san = moves[i].replace(/[+#!?]+$/, '');
    if (side === s) out.push([key(b, s), san]);
    if (!play(b, san, side)) break;
  }
  return out;
}

// Overlap of two repertoires, 0 to 1 (Bhattacharyya affinity along your own games).
// A legend with few games in a position is pulled towards what legends in general play there.
function openingTwins(games, D) {
  const L = D.legends.length, seen = new Map(), PRIOR = 3;
  const list = games.map(g => ({ s: g.s, path: openingMoves(g.moves, g.s) }));
  for (const g of list) for (const [k, m] of g.path) {
    if (!seen.has(k)) seen.set(k, { n: 0 });
    const e = seen.get(k);
    e.n++; e[m] = (e[m] || 0) + 1;
  }
  const side = { 1: { known: 0, sum: new Float64Array(L) }, [-1]: { known: 0, sum: new Float64Array(L) } };
  for (const g of list) {
    const w = new Float64Array(L).fill(1), S = side[g.s];
    for (const [k, m] of g.path) {
      const pos = D.tree.get(k);
      if (!pos) break; // none of them has been here, so it says nothing
      S.known++;
      const mv = pos.moves[m];
      if (!mv) break; // a move none of them ever played
      const mine = seen.get(k)[m] / seen.get(k).n, usual = mv.total / pos.total;
      for (let i = 0; i < L; i++) {
        w[i] *= Math.sqrt(((mv.by[i] || 0) + PRIOR * usual) / ((pos.by[i] || 0) + PRIOR) / mine);
        S.sum[i] += w[i];
      }
    }
  }
  const colours = [1, -1].filter(s => side[s].known);
  return D.legends.map((_, i) => ({ i, score: colours.reduce((a, s) => a + side[s].sum[i] / side[s].known, 0) / colours.length })).sort((a, b) => b.score - a.score);
}

// The opening position you and a legend both reach most, after at least three of your own moves if possible.
function sharedLine(games, D, legend, s) {
  const mine = games.filter(g => g.s === s), l = D.legends[legend], spots = new Map();
  for (const g of mine) openingMoves(g.moves, s).forEach(([k, m], j) => {
    const by = D.tree.get(k)?.moves[m]?.by[legend];
    if (!by) return;
    if (!spots.has(k + m)) spots.set(k + m, { n: 0, by, depth: j, moves: g.moves.slice(0, 2 * j + (s === 1 ? 1 : 2)) });
    spots.get(k + m).n++;
  });
  const all = [...spots.values()].map(x => ({ ...x, you: x.n / mine.length, legend: x.by / (s === 1 ? l.white : l.games - l.white) })), fit = x => Math.sqrt(x.you * x.legend);
  const best = [2, 1, 0].map(d => all.filter(x => x.depth >= d && (x.n > 1 || !d))).find(x => x.length)?.sort((p, q) => fit(q) - fit(p))[0];
  if (!best) return null;
  const b = startBoard();
  best.name = 'Opening';
  best.moves.forEach((m, i) => { play(b, m, i % 2 ? -1 : 1); best.name = D.names[key(b, i % 2 ? 1 : -1)] || best.name; });
  return best;
}

// "e4:A12B3 d4:A40" -> counts per legend; legends are letters A-Z, a-z
function readTree(raw, L) {
  const tree = new Map();
  for (const k in raw) {
    const pos = { total: 0, by: new Float64Array(L), moves: {} };
    for (const part of raw[k].split(' ')) {
      const [move, counts] = part.split(':'), mv = pos.moves[move] = { total: 0, by: {} };
      for (const [, c, n] of counts.matchAll(/([A-Za-z])(\d+)/g)) {
        const i = c.charCodeAt(0) - (c < 'a' ? 65 : 71);
        mv.by[i] = +n; mv.total += +n; pos.by[i] += +n; pos.total += +n;
      }
    }
    tree.set(k, pos);
  }
  return tree;
}

if (typeof module !== 'undefined') module.exports = { TRAITS, habits, styleOf, styleTwins, openingMoves, openingTwins, sharedLine, readTree, DEPTH };
