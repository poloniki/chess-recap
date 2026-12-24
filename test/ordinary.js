// 326 ordinary Lichess players: answers must differ from person to person, and nothing may come out broken.
// The sample has no clocks, times or opponents' names, so ideas 3, 7 and 8 are checked in test/ideas.js.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), E = require('../scripts/load.js');
const html = fs.readFileSync(path.join(__dirname, '../dist/chess-twin.html'), 'utf8'), D = E.unpack(JSON.parse(zlib.gunzipSync(Buffer.from(/<script id="data"[^>]*>(.*?)<\/script>/s.exec(html)[1], 'base64'))));

exports.players = () => { // nickname -> games, in the same shape the page uses
  const by = {};
  for (const line of fs.readFileSync(path.join(__dirname, '../raw/ordinary/chess_games.csv'), 'utf8').split('\n').slice(1).filter(Boolean)) {
    const [, , , , winner, , white, wr, black, br, pgn] = line.split(','), moves = pgn.split(' '), r = winner === 'White' ? 1 : winner === 'Black' ? -1 : 0;
    for (const [name, s, rating] of [[white, 1, +wr], [black, -1, +br]]) (by[name] ||= []).push({ s, res: r === 0 ? .5 : +(r === s), moves, rating: 1.3 * rating - 780, speed: 'rapid' });
  }
  return Object.entries(by).filter(([, g]) => g.length >= 25);
};
exports.D = D;

if (require.main === module) {
  const people = exports.players(), openings = {}, style = {};
  for (const [name, games] of people) {
    const o = E.openingTwins(games, D)[0], s = E.styleTwins(games, D).rank[0];
    if (!(o.score > 0 && o.score <= 1.01) || !(s.score <= 1.0001)) throw Error(name + ': odd score ' + o.score + ' ' + s.score);
    for (const c of [1, -1]) { const l = E.sharedLine(games, D, o.i, c); if (l && !(l.you > 0 && l.you <= 1 && l.legend > 0 && l.legend <= 1 && l.moves.length)) throw Error(name + ': odd shared line'); }
    openings[D.legends[o.i].last] = (openings[D.legends[o.i].last] || 0) + 1; style[D.legends[s.i].last] = (style[D.legends[s.i].last] || 0) + 1;
  }
  const report = (k, c, least, share) => { // at least `least` different answers, and no answer for more than `share` of the players
    const top = Object.entries(c).sort((a, b) => b[1] - a[1]), n = top.reduce((a, x) => a + x[1], 0);
    console.log(k + ': ' + n + ' players got ' + top.length + ' different answers, most often ' + top[0].join(' '));
    if (top.length < least || top[0][1] > n * share) throw Error(k + ': too many people get the same answer');
  };
  report('openings', openings, 35, .25);
  report('style', style, 35, .25);

  const seen = {}, say = (k, v) => { if (v !== undefined && v !== null) { seen[k] ||= {}; seen[k][v] = (seen[k][v] || 0) + 1; } };
  for (const [, games] of people) {
    const g = E.ghost(games, D), r = E.robberies(games), t = E.tally(games), grave = E.graveyard(t, D.normal), staff = E.employee(t, D.normal), work = E.homework(games, D.wins[E.openingTwins(games, D)[0].i]);
    if (g && g.row.moves.slice(0, g.plies).join() !== g.game.moves.slice(0, g.plies).map(E.bare).join()) throw Error('the ghost game does not match');
    say('ghost', g && [g.row.w, g.row.b, g.row.year, g.row.line].join());
    say('decade', D.ages[E.age(games, D)[0].i].last);
    say('robberies', r && r.stolen.length + ' and ' + r.given.length);
    say('cursed square', grave?.square); say('nemesis', grave?.killer?.p); say('employee', staff.best.i); say('laziest', staff.lazy?.i);
    say('resolutions', E.resolutions({ year: 2026, games: games.length, normal: D.normal, tilt: null, odd: r, t, grave, staff, decade: parseInt(D.ages[E.age(games, D)[0].i].last) }).map(x => x[0]).join(', '));
    say('homework', work && work.map(w => w.vs + w.year).join());
  }
  report('ghost', seen.ghost, 150, .1);
  report('decade', seen.decade, 10, .3);
  report('robberies', seen.robberies, 12, .3);
  report('cursed square', seen['cursed square'], 10, .4);
  report('nemesis', seen.nemesis, 5, .4);
  report('employee', seen.employee, 14, .25);
  report('laziest', seen.laziest, 14, .25);
  report('homework', seen.homework, 150, .1);
  report('resolutions', seen.resolutions, 100, .1);
}
