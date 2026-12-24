// What is normal for ideas 4, 5 and 6 (robberies, graveyard, employee of the year), from ordinary Lichess games -> data/normal.json
//   node scripts/normal.js        (after npm run data)
const fs = require('fs'), { tally, robberies } = require('./load.js'), { data } = require('./read.js'), { players } = require('../test/ordinary.js');
const people = players().map(([, games]) => games), all = tally(people.flat()), each = people.map(tally), r = x => +x.toFixed(4);
const spread = f => { const v = each.map(f), m = v.reduce((a, b) => a + b) / v.length; return r(Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / v.length)); }; // how much people differ
const odd = robberies(people.flat()), share = list => list.map(n => r(n / list.reduce((a, b) => a + b)));
fs.writeFileSync(data('normal.json'), JSON.stringify({
  games: all.games, stolen: r(odd.stolen.length / all.games), given: r(odd.given.length / all.games),
  deathSquares: share(all.square), killedBy: share(all.by), matedBy: share(all.mate),
  pieces: all.pieces.map((p, i) => ({ moves: r(p.moves / all.games), neverMoved: r(p.still / all.games), neverMovedSpread: spread(t => t.pieces[i].still / t.games) })),
}));
console.log(all.games + ' games');
