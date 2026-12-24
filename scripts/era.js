// raw PGN -> data/era.json: how often each habit showed up in normal play, year by year, and in today's online events.
const fs = require('fs'), { TRAITS, habits } = require('./load.js'), { data, careers, careerFiles, recent, result, year, online } = require('./read.js');
const byYear = {}, web = TRAITS.map(() => [0, 0]), seen = new Set();

function add(g) {
  const y = year(g.tag.Date), r = result(g), id = g.moves.slice(0, 50).join('') + g.moves.length + y;
  if (!y || r === undefined || g.moves.length < 20 || seen.has(id)) return;
  seen.add(id);
  const sum = online(g.tag) ? web : byYear[y] ||= TRAITS.map(() => [0, 0]);
  for (const s of [1, -1]) (habits(g.moves, s, r === 0 ? .5 : +(r === s)) || []).forEach((v, t) => { if (v !== null) { sum[t][0] += v; sum[t][1]++; } });
}
for (const f of careerFiles()) careers(f).forEach(add);
for (const g of recent()) add(g);

const base = {}; // smoothed over about six years either side
for (let y = 1845; y <= 2026; y++) base[y] = TRAITS.map((_, t) => {
  let a = 0, n = 0;
  for (const q in byYear) { const w = Math.exp(-((q - y) ** 2) / 72); a += w * byYear[q][t][0]; n += w * byYear[q][t][1]; }
  return a / n;
});
fs.writeFileSync(data('era.json'), JSON.stringify({ base, online: web.map(([a, n]) => a / n) }));
console.log(seen.size + ' games');
