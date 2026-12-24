// raw PGN -> data/legends.json: every game of the 48, from that player's side.
const fs = require('fs'), { LEGENDS, TODAY } = require('./players.js'), { data, careers, recent, result, online } = require('./read.js');

function add(player, g) {
  const s = player.is.test(g.tag.White) ? 1 : player.is.test(g.tag.Black) ? -1 : 0, r = result(g), id = s + g.moves.slice(0, 40).join() + g.moves.length;
  if (!s || r === undefined || g.moves.length < 16 || player.seen.has(id)) return;
  player.seen.add(id);
  player.games.push({ s, res: r === 0 ? .5 : +(r === s), moves: g.moves, date: g.tag.Date || '', online: online(g.tag), vs: s === 1 ? g.tag.Black : g.tag.White, event: g.tag.Event || '' });
}

const make = today => ([id, first, last, is]) => ({ id, first, last, today, is, seen: new Set(), games: [] });
const legends = LEGENDS.map(make(0)), stars = TODAY.map(make(1));
for (const p of legends) for (const g of careers(p.id)) add(p, g);
for (const g of recent()) for (const p of stars) if (p.is.test(g.tag.White) || p.is.test(g.tag.Black)) add(p, g);

const all = [...legends, ...stars].map(({ is, seen, ...p }) => p);
fs.writeFileSync(data('legends.json'), JSON.stringify(all));
console.log(all.map(p => p.last + ' ' + p.games.length).join(', '));
