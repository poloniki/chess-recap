// My move player against chess.js: the final board must be the same, and so must the name of every move.
const { Chess } = require('chess.js'), { careers } = require('../scripts/read.js'), { startBoard, play, nameOf, bare } = require('../scripts/load.js');
let games = 0, moves = 0;
for (const p of ['Morphy', 'Tal', 'Nakamura', 'Petrosian']) {
  const all = careers(p), step = Math.ceil(all.length / 200);
  for (let i = 0; i < all.length; i += step) {
    const c = new Chess(), b = startBoard();
    all[i].moves.forEach((m, j) => { const x = c.move(m), name = nameOf(b, x.from + x.to + (x.promotion || '')); if (name !== bare(x.san)) throw Error(p + ' ' + i + ': ' + x.san + ' came out as ' + name); if (!play(b, m, j % 2 ? -1 : 1)) throw Error(p + ' ' + i + ': could not play ' + m); moves++; });
    c.board().forEach((row, r) => row.forEach((q, f) => { if (b[(7 - r) * 8 + f] !== (q ? ('pnbrqk'.indexOf(q.type) + 1) * (q.color === 'w' ? 1 : -1) : 0)) throw Error(p + ' ' + i + ': boards differ'); }));
    games++;
  }
}
console.log('moves: ' + games + ' games, ' + moves + ' moves, all the same as chess.js');
