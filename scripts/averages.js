// Samples public Chess.com games and writes data/online.json: how often each habit is normal, by rating and speed.
// Run it again whenever TRAITS in src/engine.js changes. About 1,000 requests, one at a time, 10 to 20 minutes.
//   node scripts/averages.js 2026/11 25      (month to sample, players per rating band and speed)
const fs = require('fs'), { TRAITS, habits, sanList } = require('./load.js'), { data } = require('./read.js');
const month = process.argv[2] || '2026/11', PER = +process.argv[3] || 25, SPEEDS = ['bullet', 'blitz', 'rapid'];
const EDGES = [800, 1100, 1400, 1700, 2000, 2300, 2600, Infinity], MIDDLE = [500, 950, 1250, 1550, 1850, 2150, 2450, 2800].map(r => (r - 1500) / 1000);
const band = r => EDGES.findIndex(e => r < e), any = a => a[Math.random() * a.length | 0];
const all = {}, people = [], found = {}, done = new Set();

async function get(what) {
  for (let i = 1; i <= 5; i++) {
    const r = await fetch('https://api.chess.com/pub/' + what, { headers: { 'User-Agent': 'chess-recap averages script' } }).catch(() => null);
    if (r && r.ok) return r.json();
    if (r && [404, 410].includes(r.status)) return null;
    await new Promise(go => setTimeout(go, 2000 * i));
  }
  return null;
}

// Adds one player's month to the totals. Returns how many games they had at each speed and level.
async function read(user) {
  done.add(user);
  const mine = {}, count = {}, month_ = await get('player/' + user.toLowerCase() + '/games/' + month);
  for (const g of (month_?.games || []).filter(g => g.rules === 'chess' && g.pgn && SPEEDS.includes(g.time_class) && !g.pgn.includes('[SetUp')).slice(-300)) {
    const moves = sanList(g.pgn.slice(g.pgn.indexOf('\n\n')));
    for (const [p, other, s] of [[g.white, g.black, 1], [g.black, g.white, -1]]) {
      const level = g.time_class + band(p.rating), me = p.username.toLowerCase() === user.toLowerCase(), h = habits(moves, s, p.result === 'win' ? 1 : other.result === 'win' ? 0 : .5);
      if (!me) (found[level] ||= new Set()).add(p.username);
      if (!h) continue;
      if (me) count[level] = (count[level] || 0) + 1;
      for (const sums of me ? [all, mine] : [all]) h.forEach((v, t) => { if (v !== null) { const x = (sums[level] ||= TRAITS.map(() => [0, 0, 0]))[t]; x[0] += v; x[1] += v * v; x[2]++; } });
    }
  }
  people.push(mine);
  return count;
}

// Weighted least squares for a + b x + c x^2.
function curve(points) {
  const m = [0, 1, 2].map(i => [0, 1, 2, 'y'].map(j => points.reduce((sum, [x, y, w]) => sum + w * x ** i * (j === 'y' ? y : x ** j), 0)));
  for (let i = 0; i < 3; i++) { m[i] = m[i].map(v => v / m[i][i]); for (let j = 0; j < 3; j++) if (j !== i) m[j] = m[j].map((v, k) => v - m[j][i] * m[i][k]); }
  return m.map(row => +row[3].toFixed(4));
}

(async () => {
  for (const title of ['CM', 'FM', 'NM']) { const l = await get('titled/' + title); for (let i = 0; l && i < 12; i++) await read(any(l.players)); }
  for (const country of ['ES', 'US', 'IN', 'DE', 'BR', 'FR']) { const l = await get('country/' + country + '/players'); for (let i = 0; l && i < 15; i++) await read(any(l.players)); }
  for (let b = 7; b >= 0; b--) for (const speed of SPEEDS) { // walk down: opponents of strong players are a little weaker, and so on
    let have = 0;
    for (let tries = 0; have < PER && tries < 3 * PER; tries++) {
      const next = [...(found[speed + b] || [])].filter(u => !done.has(u));
      if (!next.length) break;
      if (((await read(any(next)))[speed + b] || 0) >= 12) have++;
    }
    console.log(speed + ' ' + (b ? EDGES[b - 1] : 0) + '+: ' + have + ' players, ' + (all[speed + b]?.[1][2] || 0) + ' games');
  }

  const peers = {}, usual = (level, t) => { const [a, b, c] = peers[level.slice(0, -1)][t], x = MIDDLE[level.at(-1)]; return a + b * x + c * x * x; };
  for (const speed of SPEEDS) peers[speed] = TRAITS.map((_, t) => curve(MIDDLE.map((x, b) => [x, all[speed + b]?.[t]]).filter(([, s]) => s && s[2] > 60).map(([x, s]) => [x, s[0] / s[2], Math.min(3000, s[2])])));

  // How much people differ from one another, and how many games it takes to see it.
  const spread = TRAITS.map((_, t) => {
    const each = people.map(p => Object.entries(p).reduce(([gap, n, within], [level, s]) => s[t][2] ? [gap + s[t][0] - s[t][2] * usual(level, t), n + s[t][2], within + s[t][1] - s[t][0] ** 2 / s[t][2]] : [gap, n, within], [0, 0, 0])).filter(e => e[1] >= 15);
    const noise = each.reduce((a, e) => a + e[2], 0) / each.reduce((a, e) => a + e[1], 0), gaps = each.map(e => e[0] / e[1]), mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    const total = gaps.reduce((a, g) => a + (g - mean) ** 2, 0) / (gaps.length - 1), real = Math.max(total - each.reduce((a, e) => a + noise / e[1], 0) / each.length, total * .1);
    return [+Math.sqrt(real).toFixed(4), +(noise / real).toFixed(1)];
  });
  fs.writeFileSync(data('online.json'), JSON.stringify({ peers, spread }));
  console.log(people.length + ' players sampled. Now: npm run build');
})();
