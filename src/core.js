// Shared by the build step (legends) and the page (you), so both sides are measured the same way.
// Pieces: P1 N2 B3 R4 Q5 K6, black negative. Square = file + 8 * rank.
const PIECES = 'PNBRQK', VALUE = [0, 1, 3, 3, 5, 9, 0];
const DIAG = [[1, 1], [1, -1], [-1, -1], [-1, 1]], LINE = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const DIRS = { 2: [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]], 3: DIAG, 4: LINE, 5: [...DIAG, ...LINE], 6: [...DIAG, ...LINE] };

function startBoard() {
  const b = new Int8Array(64);
  [4, 2, 3, 5, 6, 3, 2, 4].forEach((p, f) => { b[f] = p; b[8 + f] = 1; b[48 + f] = -1; b[56 + f] = -p; });
  return b;
}

// Squares holding `piece` that can reach `to`.
function origins(b, to, piece) {
  const type = Math.abs(piece), out = [];
  for (const [df, dr] of DIRS[type]) {
    let f = (to & 7) + df, r = (to >> 3) + dr;
    while (f >= 0 && f < 8 && r >= 0 && r < 8) {
      const q = b[r * 8 + f];
      if (q) { if (q === piece) out.push(r * 8 + f); break; }
      if (type === 2 || type === 6) break;
      f += df; r += dr;
    }
  }
  return out;
}

function attacked(b, sq, by) {
  for (let t = 2; t <= 6; t++) if (origins(b, sq, t * by).length) return true;
  const r = (sq >> 3) - by, f = sq & 7;
  return r >= 0 && r < 8 && ((f > 0 && b[r * 8 + f - 1] === by) || (f < 7 && b[r * 8 + f + 1] === by));
}

// Plays a SAN move on the board. Returns what happened, or null if it does not fit.
function play(b, san, s) {
  const check = /[+#]/.test(san);
  san = san.replace(/[+#!?]+$/, '');
  if (san[0] === 'O' || san[0] === '0') {
    const h = s === 1 ? 0 : 56, long = san.length > 3;
    if (b[h + 4] !== 6 * s) return null;
    b[h + 4] = 0; b[h + (long ? 0 : 7)] = 0; b[h + (long ? 2 : 6)] = 6 * s; b[h + (long ? 3 : 5)] = 4 * s;
    return { type: 6, from: h + 4, to: h + (long ? 2 : 6), cap: 0, check, castle: long ? 2 : 1 };
  }
  const m = /^([NBRQK])?([a-h])?([1-8])?(x)?([a-h])([1-8])(?:=?([NBRQ]))?$/.exec(san);
  if (!m) return null;
  const type = m[1] ? PIECES.indexOf(m[1]) + 1 : 1, to = m[5].charCodeAt(0) - 97 + 8 * (m[6] - 1);
  let cap = b[to], from;
  if (type === 1) {
    if (m[4]) {
      from = m[2].charCodeAt(0) - 97 + (to & 56) - 8 * s;
      if (!cap) { cap = b[to - 8 * s]; b[to - 8 * s] = 0; }
    } else from = b[to - 8 * s] === s ? to - 8 * s : to - 16 * s;
  } else {
    let c = origins(b, to, type * s);
    if (m[2]) c = c.filter(q => (q & 7) === m[2].charCodeAt(0) - 97);
    if (m[3]) c = c.filter(q => (q >> 3) === m[3] - 1);
    if (c.length > 1) c = c.filter(q => { // the others are pinned
      const p = b[q], t = b[to];
      b[q] = 0; b[to] = p;
      const ok = !attacked(b, b.indexOf(6 * s), -s);
      b[q] = p; b[to] = t;
      return ok;
    });
    from = c[0];
  }
  if (from === undefined || b[from] !== type * s) return null;
  b[from] = 0;
  b[to] = m[7] ? (PIECES.indexOf(m[7]) + 1) * s : type * s;
  return { type, from, to, cap: Math.abs(cap), check, castle: 0 };
}

// Short key for a position, so transpositions count as the same opening.
function key(b, s) {
  let h1 = s === 1 ? 7 : 11, h2 = 5381;
  for (let i = 0; i < 64; i++) { h1 = Math.imul(h1 ^ (b[i] + 7), 16777619) >>> 0; h2 = (Math.imul(h2, 33) + b[i] + i) >>> 0; }
  return (h1 * 16 + (h2 & 15)).toString(36);
}

function parsePgn(text) {
  const games = [];
  for (const chunk of text.split(/(?=\[Event )/)) {
    const tag = {};
    const body = chunk.replace(/^\[(\w+) "([^"]*)"\]\s*$/gm, (_, k, v) => { tag[k] = v; return ''; });
    if (!tag.White || tag.FEN || tag.SetUp === '1') continue;
    games.push({ tag, moves: sanList(body) });
  }
  return games;
}

function sanList(body) {
  body = body.replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
  while (/\([^()]*\)/.test(body)) body = body.replace(/\([^()]*\)/g, ' ');
  return body.replace(/\$\d+/g, ' ').replace(/\d+\.+/g, ' ').split(/\s+/).filter(t => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));
}

if (typeof module !== 'undefined') module.exports = { startBoard, origins, attacked, play, key, parsePgn, sanList, VALUE };
