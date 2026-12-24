// The honest test: stars' online games from 2026, against everyone's games up to the end of 2025. Does the page name the right player out of 48?
const E = require('../scripts/load.js'), { pack, json } = require('../scripts/build.js');
const players = json('legends.json'), old = players.map(p => ({ ...p, games: p.today ? p.games.filter(g => g.date < '2026') : p.games }));
const D = { ...pack(old, json('era.json')), ...json('online.json') }, hits = { openings: [0, 0], style: [0, 0] }, self = { openings: [], style: [] };
D.tree = E.readTree(D.tree, players.length);
let n = 0;
players.forEach((p, i) => {
  const games = p.today ? p.games.filter(g => g.online && g.date >= '2026').map(g => ({ ...g, rating: 2800, speed: 'blitz' })) : [];
  if (games.length < 40) return;
  n++;
  const ranks = { openings: E.openingTwins(games, D), style: E.styleTwins(games, D).rank }, place = {};
  for (const k in ranks) { place[k] = ranks[k].findIndex(r => r.i === i) + 1; self[k].push(ranks[k][place[k] - 1].score); hits[k][0] += place[k] === 1; hits[k][1] += place[k] <= 5; }
  console.log('  ' + p.last.padEnd(16) + games.length + ' games, openings #' + place.openings + ', style #' + place.style);
});
for (const k in hits) console.log(k + ': right player first ' + hits[k][0] + ' of ' + n + ', in the top five ' + hits[k][1] + ', usual score against themselves ' + Math.round(100 * self[k].sort((a, b) => a - b)[n >> 1]));
if (hits.openings[0] < 9 || hits.openings[1] < 11 || hits.style[1] < 6) throw Error('worse than on 24 Dec 2026 (openings 9 and 11, style 2 and 6, of 12)');
