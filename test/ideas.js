// Small games with a known answer, for the ideas the ordinary sample cannot check, and for the counting underneath.
const assert = require('assert'), E = require('../scripts/load.js');
const sans = text => E.sanList(text), hour = 3600;

// Material: a capture, an en passant capture and a promotion that captures.
assert.deepEqual(E.balances(sans('1. e4 d5 2. exd5 Qxd5'), 1), [0, 0, 1, 0]);
assert.deepEqual(E.balances(sans('1. e4 a6 2. e5 d5 3. exd6 h6 4. dxc7 h5 5. cxb8=Q'), -1).slice(-1), [-13]); // two pawns, a knight and a pawn turned queen

// Breaking point. 60 single wins, then 20 sittings of three losses, 10 points each: it is the first loss.
const rated = (elo, res, time) => ({ speed: 'blitz', rated: true, elo, res, time });
const b = E.breaking([...Array.from({ length: 60 }, (_, i) => rated(1500, 1, i * 2 * hour)), ...Array.from({ length: 60 }, (_, i) => rated(1490 - 10 * i, 0, (200 + 2 * Math.floor(i / 3)) * hour + i % 3 * 300))]);
assert.deepEqual([b.kind, b.n, b.count, b.over, b.under], ['break', 1, 40, 0, .75]);
// Somebody who wins every second game, but one in ten from the third loss in a row on. And somebody who does not care.
const tilting = (from, then) => { let row = 0, seed = 1; const luck = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648; return Array.from({ length: 1200 }, (_, i) => { if (i % 12 === 0) row = 0; const res = +(luck() < (row >= from ? then : .5)); row = res ? 0 : row + 1; return rated(1500, res, i * 300 + Math.floor(i / 12) * 2 * hour); }); };
const t3 = E.breaking(tilting(3, .1)); assert.deepEqual([t3.kind, t3.n], ['break', 3]); assert.ok(t3.over < .2 && t3.bars.length > 4);
assert.notEqual(E.breaking(tilting(9, .5)).kind, 'break');
assert.equal(E.breaking(tilting(3, .1).map(g => ({ ...g, rated: false }))), null);

// The year in numbers: 9 wins, then a loss to end the run. Each side starts at 300 seconds and has 240 left after ten moves with 2 seconds added.
const plain = (i, res) => ({ ...rated(1500 + (res ? 10 * i : 0), res, i * 24 * hour), s: i % 2 ? -1 : 1, inc: 2, moves: Array(20).fill('a3'), clock: Array.from({ length: 20 }, (_, j) => 300 - 60 * (j >> 1) / 9), vs: 'x' + i, vsRating: 1400 + i, url: '', how: 'by checkmate' });
const y = E.stats([...Array.from({ length: 9 }, (_, i) => plain(i, 1)), plain(9, 0)]);
assert.deepEqual([y.games, y.days, y.won, y.lost, y.winning.n, y.scalp.vs, y.rating.peak.elo, y.rating.to, y.length, y.ways[0][0], y.ways[0][1], y.pause.days, y.calendar.length], [10, 10, 9, 1, 9, 'x8', 1580, 1500, 10, 'by checkmate', 1, 0, 10]);
assert.equal(E.stats([plain(0, 1), ...Array.from({ length: 9 }, (_, i) => plain(i + 6, 1))]).pause.days, 5); // five days without a game
assert.equal(Math.round(y.hours * 3600), 10 * 2 * (60 + 18)); assert.equal(E.stats([plain(1, 1)]), null);

// Longest think: the increment counts, the first move and daily games do not.
const think = { speed: 'blitz', inc: 2, s: 1, res: 1, moves: sans('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6'), clock: [100, 180, 95, 170, 57, 160] };
const l = E.longestThink([think, { ...think, speed: 'daily', clock: [900, 900, 1, 1, 1, 1] }]);
assert.deepEqual([l.seconds, l.ply], [40, 4]);

// The verdict on the longest think.
assert.deepEqual(E.squares(sans('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. O-O')), ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'e1g1']);
const info = (n, score, move) => `info depth 14 seldepth 20 multipv ${n} score ${score} nodes 1 nps 1 pv ${move} a7a6`;
const all = E.ranking([info(1, 'cp 10', 'zzzz'), info(1, 'mate 3', 'd1h5'), info(2, 'cp 0', 'e2e4'), info(3, 'mate -2', 'g2g4'), 'bestmove d1h5']);
assert.deepEqual(all, [{ move: 'd1h5', win: 100 }, { move: 'e2e4', win: 50 }, { move: 'g2g4', win: 0 }]);
const list = wins => wins.map((win, i) => ({ move: 'm' + i, win })), nine = list([60, 58, 57, 52, 40, 30, 20, 10, 5]), judged = i => E.verdict(nine, [...nine.slice(0, 3), nine[i]].filter((x, j, a) => a.indexOf(x) === j), 'm' + i).word;
assert.deepEqual([0, 1, 3, 4, 7, 8].map(judged), ['The best move', 'Right', 'Almost right', 'Wrong', 'One of the worst', 'The worst move']);
assert.equal(E.verdict(nine, [{ move: 'm4', win: 61 }, ...nine.slice(0, 3)], 'm4').place, 1); // the deeper look can overrule the quick ranking
assert.equal(E.verdict(list([3]), list([3]), 'm0').word, 'The only move');
assert.equal(E.verdict(list([6, 0]), list([6, 0]), 'm1').word, 'Already lost'); // nothing to blame the move for

// Thinking time: a limit where there is one, none where it is luck.
const thinker = (n, lose) => Array.from({ length: n }, (_, i) => { const x = 1 + i * 37 % 60, y = 1 + i * 23 % 60; return { s: i % 2 ? 1 : -1, speed: 'blitz', inc: 0, moves: Array(8).fill('e4'), res: lose(x, i), clock: i % 2 ? [300, 300, 300 - x, 300 - y] : [300, 300, 300 - y, 300 - x] }; });
const slow = E.thinking(thinker(300, (x, i) => x > 40 ? +(i % 5 === 0) : +(i % 5 !== 0)));
assert.equal(slow.limit, 40); assert.ok(slow.you.over < .25 && slow.you.under > .75); assert.equal(slow.speed, 'blitz');
assert.ok(slow.line[0].real > .7 && slow.line[60].real < .3);
assert.equal(E.thinking(thinker(300, (x, i) => i * 7919 % 13 % 2)).limit, null);
assert.equal(E.thinking(thinker(300, (x, i) => x > 40 ? +(i % 5 === 0) : +(i % 5 !== 0)).map(g => ({ ...g, clock: g.clock.map((c, j) => (j % 2 ? -1 : 1) === g.s ? c : j > 1 ? 295 : 300) }))).them, null); // opponents who never think long
assert.equal(E.thinking(thinker(60, x => +(x < 40))), null); // too few games

console.log('ideas: all as expected');
