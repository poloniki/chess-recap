// Reading a year of games from Chess.com or Lichess. The server does it, and the browser when the server may not. `get` is a fetch that throws
// 'missing', 'busy' or 'offline'.
import { sanList } from './core.js';

// The first part of an address, /lichess/somebody. chess.com works too, because people will try it.
export const SITES = { chesscom: 'Chess.com', lichess: 'Lichess', 'chess.com': 'Chess.com' };
export const slug = site => site === 'Lichess' ? 'lichess' : 'chesscom';
export const proper = games => games.filter(g => g.moves.length >= 20);

// The year that is ending. In January it is the one that just ended.
export const yearOf = now => now.getFullYear() - (now.getMonth() === 0 ? 1 : 0);

// A body with one piece of JSON on every line, as it comes in.
export async function* jsonLines(body) {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  for (let text = '', part; !(part = await reader.read()).done;) {
    const lines = (text += part.value).split('\n');
    text = lines.pop();
    yield lines.filter(Boolean).map(line => JSON.parse(line));
  }
}

// Every game: s (1 White, -1 Black), res, moves, speed, rating (Chess.com scale), elo (the site's own, after the game), rated,
// time and clock in seconds, inc, url, vs, vsRating and how it ended.
const CHESSCOM_END = { checkmated: 'by checkmate', timeout: 'on time', resigned: 'by resignation', abandoned: 'by abandonment' }, LICHESS_END = { mate: 'by checkmate', outoftime: 'on time', resign: 'by resignation', timeout: 'by abandonment' };
async function chessCom(user, year, progress, since, get) {
  const root = 'https://api.chess.com/pub/player/' + encodeURIComponent(user.toLowerCase()) + '/games/', games = [];
  const { archives } = await (await get(root + 'archives')).json();
  const months = archives.filter(u => u.includes('/games/' + year + '/') && Date.UTC(year, u.slice(-2)) > since); // months that were over by then cannot change
  for (const [i, url] of months.entries()) {
    progress(new Date(year, url.slice(-2) - 1).toLocaleString('en', { month: 'long' }), games.length, i / months.length);
    for (const g of (await (await get(url)).json()).games) {
      if (g.rules !== 'chess' || !g.pgn || g.pgn.includes('[SetUp')) continue;
      const s = g.white.username.toLowerCase() === user.toLowerCase() ? 1 : -1, [me, other] = s === 1 ? [g.white, g.black] : [g.black, g.white];
      const res = me.result === 'win' ? 1 : other.result === 'win' ? 0 : .5;
      games.push({ s, res, rating: me.rating, elo: me.rating, rated: g.rated !== false, speed: g.time_class, moves: sanList(g.pgn.slice(g.pgn.indexOf('\n\n'))),
        time: g.end_time, url: g.url, vs: other.username, vsRating: other.rating, how: CHESSCOM_END[res ? other.result : me.result], inc: +(g.time_control || '').split('+')[1] || 0,
        clock: Array.from(g.pgn.matchAll(/%clk (\d+):(\d+):([\d.]+)/g), ([, h, m, sec]) => h * 3600 + m * 60 + +sec) });
    }
  }
  return games;
}

async function lichess(user, year, progress, since, get) { // Lichess sends about 20 games a second, so the latest 600 will do
  const query = 'max=600&clocks=true&perfType=ultraBullet,bullet,blitz,rapid,classical,correspondence&since=' + Math.max(since, Date.UTC(year, 0)) + '&until=' + Date.UTC(year + 1, 0);
  const r = await get('https://lichess.org/api/games/user/' + encodeURIComponent(user) + '?' + query, { headers: { Accept: 'application/x-ndjson' } });
  const games = [];
  for await (const some of jsonLines(r.body)) {
    for (const g of some) {
      const s = g.players.white.user?.id === user.toLowerCase() ? 1 : -1, me = s === 1 ? 'white' : 'black';
      if (g.variant !== 'standard' || !g.moves) continue;
      const { rating = 1500, ratingDiff = 0 } = g.players[me], other = g.players[s === 1 ? 'black' : 'white'];
      games.push({ s, res: g.winner ? +(g.winner === me) : .5, rating: 1.3 * rating - 780, elo: rating + ratingDiff, rated: g.rated, speed: g.speed, moves: g.moves.split(' '), // rating: rough Chess.com equivalent
        time: g.lastMoveAt / 1000, url: 'https://lichess.org/' + g.id + (s === 1 ? '' : '/black'), vs: other.user?.name || (other.aiLevel ? 'Stockfish level ' + other.aiLevel : 'Anonymous'), vsRating: other.rating, how: LICHESS_END[g.status],
        inc: g.clock?.increment || 0, clock: g.clocks?.map(c => c / 100) });
    }
    progress('Lichess', games.length, games.length / 600);
  }
  return games;
}

// `since`: only games from then on, for a browser that kept the older ones.
export const readYear = (site, ...rest) => (site === 'Lichess' ? lichess : chessCom)(...rest);

// Why there is no recap: [giant word, explanation]. undefined when it is our own fault.
export const reason = (err, user, site, year) => ({
  missing: ['Not found', 'There is no ' + user + ' on ' + site + '.'],
  none: ['No games', user + ' has no games on ' + site + ' in ' + year + '.'],
  busy: ['Too many requests', site + ' still says no. Come back in a few minutes.'],
  offline: ['No answer', 'Could not reach ' + site + '. Check your connection, or switch off your ad blocker for this page, and try again.'],
})[err];
