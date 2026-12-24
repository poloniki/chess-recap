// data/*.json + src/* -> dist/chess-twin.html, one file with everything inside.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), { LEGENDS, TODAY, WHO } = require('./players.js'), E = require('./load.js'), { data, year } = require('./read.js');
const MIN = 12; // keep positions that the 48 reached at least this often
const round = (x, d = 3) => +x.toFixed(d), json = f => JSON.parse(fs.readFileSync(data(f)));

const count = (seen, k, m, i) => {
  if (!seen.has(k)) seen.set(k, { n: 0, moves: {} });
  const e = seen.get(k), c = e.moves[m] ||= {};
  e.n++; c[i] = (c[i] || 0) + 1;
};
// The counterpart of readTree() in src/engine.js: one letter per player.
const letter = i => String.fromCharCode(i < 26 ? 65 + +i : 71 + +i), writeTree = (seen, min) => {
  const tree = {};
  for (const [k, e] of seen) if (e.n >= min) tree[k] = Object.entries(e.moves).map(([m, c]) => m + ':' + Object.entries(c).map(([i, n]) => letter(i) + n).join('')).join(' ');
  return tree;
};

// Chess age: every decade with 150 games or more becomes one player. `games` are { moves, date, sides }.
function decades(games) {
  const by = {}, seen = new Map();
  for (const g of games) if (year(g.date)) (by[Math.floor(year(g.date) / 10) * 10] ||= []).push(g);
  const keep = Object.keys(by).filter(d => by[d].length >= 150);
  keep.forEach((d, i) => { for (const g of by[d]) for (const s of g.sides) for (const [k, m] of E.openingMoves(g.moves, s)) count(seen, k, m, i); });
  const n = (d, s) => by[d].filter(g => g.sides.includes(s)).length;
  return { ages: keep.map(d => ({ last: d + 's', white: n(d, 1), games: n(d, 1) + n(d, -1) })), ageTree: writeTree(seen, 25) };
}

// Everything the other ideas need: games between two of the 48, their scores against each other, the decades and some wins of each.
const KNOWN = [...LEGENDS, ...TODAY].map(p => p[3]), who = name => KNOWN.findIndex(is => is.test(name));
function extras(players) {
  const ghosts = new Map(), all = new Map();
  players.forEach((p, i) => p.games.forEach(g => {
    const moves = g.moves.map(E.bare), line = moves.join(' ') + ' ', j = who(g.vs), pair = [i, j].sort((a, b) => a - b).join();
    all.set(g.date + line, { moves, date: g.date, sides: [1, -1] });
    if (j < 0 || j === i || ghosts.has(pair + line)) return;
    ghosts.set(pair + line, { line: moves.slice(0, 40).join(' ') + ' ', moves: moves.slice(0, 40), about: [g.s === 1 ? i : j, g.s === 1 ? j : i, g.s === 1 ? g.res : 1 - g.res, year(g.date) || 0] });
  }));
  let last = [];
  const rows = [...ghosts.values()].sort((a, b) => a.line < b.line ? -1 : a.line > b.line ? 1 : 0).map(({ moves, about }) => {
    let shared = 0;
    while (shared < moves.length && moves[shared] === last[shared]) shared++;
    last = moves;
    return [...about, shared, moves.slice(shared).join(' ')].join();
  });
  const wins = players.map(p => [1, -1].flatMap(s => { // 20 with each colour, spread evenly over the repertoire
    const list = p.games.filter(g => g.s === s && g.res === 1 && g.moves.length >= 40 && g.moves.length <= 100).sort((a, b) => a.moves.join(' ') < b.moves.join(' ') ? -1 : 1), n = Math.min(20, list.length);
    return Array.from({ length: n }, (_, i) => list[Math.floor((i + .5) * list.length / n)]).map(g => ({ s, vs: g.vs, year: year(g.date), moves: g.moves.join(' ') }));
  }));
  return { ghosts: rows.join('\n'), wins, ...decades([...all.values()]) };
}

// What the page needs to know about the players. Split out so tests can build it from older games only.
function pack(players, era) {
  // Style: each habit against what was normal at the time, then scaled so the 48 are comparable.
  const style = players.map(p => {
    const years = p.games.map(g => year(g.date)).filter(Boolean), middle = Math.round(years.reduce((a, b) => a + b) / years.length), sum = E.TRAITS.map(() => [0, 0, 0]);
    for (const g of p.games) {
      const usual = p.today && g.online ? era.online : era.base[year(g.date) || middle];
      (E.habits(g.moves, g.s, g.res) || []).forEach((v, t) => { if (v !== null) { sum[t][0] += v; sum[t][1] += usual[t]; sum[t][2]++; } });
    }
    return sum.map(([v, u, n]) => ({ raw: v / n, era: u / n }));
  });
  const z = players.map(() => []);
  E.TRAITS.forEach((_, t) => { // trimmed mean and spread, so Morphy does not squash everyone else
    const gap = style.map(s => s[t].raw - s[t].era), sorted = [...gap].sort((a, b) => a - b), mean = a => a.reduce((x, y) => x + y) / a.length;
    const mu = mean(sorted.slice(3, -3)), sd = 1.15 * Math.sqrt(mean(sorted.slice(2, -2).map(x => (x - mu) ** 2)));
    gap.forEach((x, i) => z[i].push(round(Math.max(-2.5, Math.min(2.5, (x - mu) / sd)), 2)));
  });
  const legends = players.map((p, i) => ({ first: p.first, last: p.last, who: WHO[p.id], today: p.today, games: p.games.length, white: p.games.filter(g => g.s === 1).length, raw: style[i].map(a => round(a.raw)), era: style[i].map(a => round(a.era)), z: z[i] }));

  // Openings: position -> move -> how often each of the 48 played it.
  const seen = new Map(), visited = new Map();
  players.forEach((p, i) => {
    for (const g of p.games) {
      for (const [k, m] of E.openingMoves(g.moves, g.s)) {
        count(seen, k, m, i);
      }
      const b = E.startBoard();
      g.moves.slice(0, 2 * E.DEPTH).forEach((m, j) => { E.play(b, m, j % 2 ? -1 : 1); const k = E.key(b, j % 2 ? 1 : -1); visited.set(k, (visited.get(k) || 0) + 1); });
    }
  });
  const tree = writeTree(seen, MIN);

  const names = {};
  for (const f of 'abcde') for (const line of fs.readFileSync(path.join(__dirname, '../raw/chess-openings', f + '.tsv'), 'utf8').split('\n').slice(1)) {
    const [, name, pgn] = line.split('\t'), b = E.startBoard();
    if (!pgn) continue;
    const moves = E.sanList(pgn);
    moves.forEach((m, j) => E.play(b, m, j % 2 ? -1 : 1));
    const k = E.key(b, moves.length % 2 ? -1 : 1);
    if (visited.get(k) >= MIN) names[k] = name;
  }
  return { legends, names, tree };
}
module.exports = { pack, decades, who, json };

if (require.main === module) {
  const players = json('legends.json'), file = f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8'), code = f => file(f).replace(/^if \(typeof module.*$/gm, '').trim();
  const D = zlib.gzipSync(JSON.stringify({ ...pack(players, json('era.json')), ...json('online.json'), ...extras(players), normal: json('normal.json') }), { level: 9 }).toString('base64');
  const games = new Set(players.flatMap(p => p.games.map(g => g.date + g.moves.join()))).size; // a game between two of them counts once
  const build = require('crypto').createHash('sha1').update(['page.html', 'core.js', 'engine.js', 'ideas.js'].map(file).join()).digest('hex').slice(0, 10);
  const page = Object.entries({ __BUILD__: build, __SITE__: require('../package.json').homepage || '', __PIECES__: file('pieces.b64'), __MEN__: file('pieces.css'), __COUNT__: games.toLocaleString('en'), __CORE__: code('core.js'), __ENGINE__: code('engine.js'), __IDEAS__: code('ideas.js'), __PANELS__: code('panels.js'), __DATA__: D }).reduce((html, [k, v]) => html.replace(k, () => v), file('page.html'));
  fs.mkdirSync(path.join(__dirname, '../dist'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, '../dist/chess-twin.html'), page);
  console.log(games + ' games, page ' + (page.length >> 10) + ' KB');
}
