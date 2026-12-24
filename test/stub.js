// Chess.com played by a stub: real games of one of the 48 as one year of an online player. The browser gets it from test/page.js.
// The server gets it too, when it is started with NODE_OPTIONS="--require ./test/stub.js". There, only nicknames that start with "test" are answered;
// for the others the server is told to slow down, so that the browser has to do it.
const fs = require('fs'), path = require('path');
const player = () => JSON.parse(fs.readFileSync(path.join(__dirname, '../data/legends.json'))).find(p => p.id === (process.env.WHO || 'Tal'));

const asChessCom = name => (g, i) => {
  const me = { username: name, rating: 2000 + i % 40, result: g.res === 1 ? 'win' : g.res ? 'agreed' : 'resigned' }, other = { username: 'Rival' + i % 50, rating: 2000, result: g.res === 0 ? 'win' : g.res === 1 ? 'resigned' : 'agreed' };
  const left = [600, 600], clock = j => { // one long think around move 11, longer in the games this player lost
    left[j % 2] = Math.max(1, left[j % 2] - (j >> 1 !== 10 ? 1 + j % 3 : (j % 2 ? -1 : 1) === g.s ? 10 + i % 40 + (g.res === 0 ? 25 : 0) : 10 + i % 53));
    return '0:' + String(left[j % 2] / 60 | 0).padStart(2, '0') + ':' + String(left[j % 2] % 60).padStart(2, '0');
  };
  const pgn = '[Event "Live Chess"]\n[Site "Chess.com"]\n\n' + g.moves.map((m, j) => (j / 2 | 0) + 1 + (j % 2 ? '... ' : '. ') + m + ' {[%clk ' + clock(j) + ']}').join(' ') + ' 1-0\n';
  return { rules: 'chess', time_class: 'rapid', time_control: '600', end_time: Date.UTC(2026, i % 12, 1 + i / 60, 12) / 1000 + (i / 12 | 0) % 5 * 600, // sittings of five games
    rated: true, url: 'https://www.chess.com/game/live/' + i, pgn, white: g.s === 1 ? me : other, black: g.s === 1 ? other : me };
};

let games;
exports.answer = url => { // what Chess.com would say to this address
  if (url.endsWith('/archives')) return { archives: Array.from({ length: 12 }, (_, m) => url.replace('archives', '2026/' + String(m + 1).padStart(2, '0'))) };
  games ||= (all => all.filter((_, i) => i % Math.ceil(all.length / 500) === 0))(player().games);
  return { games: games.map(asChessCom(decodeURIComponent(url.split('/')[5]))).filter((_, i) => i % 12 === url.slice(-2) - 1) };
};

if (process.env.STUB) {
  const real = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    if (!String(url).startsWith('https://api.chess.com/')) return real(url, options);
    await new Promise(go => setTimeout(go, 150));
    const status = url.includes('/test') ? 200 : url.includes('nobody') ? 404 : 429;
    return new Response(JSON.stringify(status === 200 ? exports.answer(url) : {}), { status });
  };
}
