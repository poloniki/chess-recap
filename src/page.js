// The page in the browser: the form, the wait, and drawing what was found. React only delivers the frame (Frame.js); from here on it is plain DOM.
import { pct } from './engine.js';
import { unpack } from './ideas.js';
import { recap } from './recap.js';
import { jsonLines, proper, readYear, reason, slug } from './sites.js';
import { $, board, el, glyph, numbered, snow, state, title } from './dom.js';
import { listen, panels, share, styles, wake } from './panels.js';

const own = Intl.DateTimeFormat().resolvedOptions().timeZone, say = (...text) => $('status').replaceChildren(...text);
let falling; // the pieces on the start screen and while loading, not over your results

// Midnight on New Year's Eve, to the second.
function countdown() {
  const { year } = state, left = Math.ceil((new Date(year + 1, 0, 1) - Date.now()) / 1000), two = n => String(Math.floor(n) % 60).padStart(2, '0'), days = Math.floor(left / 86400);
  $('when').textContent = left <= 0 ? 'Happy New Year!' : 'New Year recap. ' + (year + 1) + ' in ' + (days ? days + (days === 1 ? ' day ' : ' days ') : '') + String(Math.floor(left / 3600) % 24).padStart(2, '0') + ':' + two(left / 60) + ':' + two(left);
}

// Big and always moving, so nobody has to wonder whether anything is happening.
const big = (id, intro, text) => $(id).replaceChildren(title(intro, { first: '', last: text }));
const bar = part => { $('bar').hidden = part === null; $('bar').firstChild.style.width = 100 * part + '%'; };
const breathe = () => new Promise(go => setTimeout(go, 30)); // lets the page show what it is doing before the next heavy part
function working(doing, what, games, part) {
  bar(part);
  big('openings', doing, what);
  big('style', 'Games so far', games.toLocaleString('en'));
}

// Told to slow down: ask nicely, count the seconds, then go on where it stopped.
async function rest(site, word, seconds) {
  const plea = el('a', '', 'please allow us more requests');
  plea.href = 'https://github.com/poloniki/chess-recap/issues';
  say('Dear ' + site + ', if you are reading this: ', plea, '. We ask for one thing at a time and keep every answer. Everybody else: stay here, it goes on by itself.');
  for (let left = seconds; left > 0; left--) {
    big('openings', site + (word === 'No answer' ? ' gives' : ' says'), word);
    big('style', 'Trying again in', Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'));
    await new Promise(go => setTimeout(go, 1000));
  }
  big('style', 'Trying again', 'Now');
}

// One request at a time. Chess.com leaves the CORS header off some answers at random, so ask again, past the cache.
// When it refuses for good, its refusal may lack that header too, and then looks like no answer at all.
let reached = false;
async function get(url, options) {
  const site = url.includes('lichess') ? 'Lichess' : 'Chess.com';
  for (let i = 1, rests = 0; ; i++) {
    const r = await fetch(url, { cache: 'no-store', ...options }).catch(() => null), busy = r?.status === 429;
    if (r) reached = true;
    if (r && r.ok) return r;
    if (r && r.status === 404) throw 'missing';
    if (i > 6 && !reached) throw 'offline';
    if (busy || i > 11) {
      if (++rests > (busy ? 3 : 1)) throw busy ? 'busy' : 'offline';
      await rest(site, busy ? 'Too many requests' : 'No answer', Math.min(300, +r?.headers.get('retry-after') || 60)); // both sites want a full minute
      i = 0;
      continue;
    }
    if (i > 2) say('No answer yet. Trying again.');
    await new Promise(go => setTimeout(go, 250 * i));
  }
}

// The server reads the year and keeps the recap, so for most visitors it is there at once. Returns nothing when the server cannot do it now.
async function ask(user, site, progress) {
  const r = await fetch('/api/recap/' + slug(site) + '/' + encodeURIComponent(user) + '?build=' + process.env.BUILD + '&tz=' + encodeURIComponent(own)).catch(() => null);
  if (!r?.ok) return;
  for (const lines = jsonLines(r.body);;) {
    const { value } = await lines.next().catch(() => ({})); // a connection that breaks off counts as no answer
    if (!value) return;
    for (const x of value) {
      if (x.stop) throw x.stop;
      if (x.alone) return;
      if (x.found) return x.found;
      progress(...x.progress);
    }
  }
}

// This browser does it all: it has its own limit at Chess.com and Lichess. Nobody else gets to see this result, because nobody can check it.
let data;
async function alone(user, site, progress) {
  data ||= fetch('/legends.bin').then(async r => { if (!r.ok) throw Error('legends ' + r.status); return unpack(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()); });
  data.catch(() => { data = null; });
  const all = await read(user, site, state.year, progress), steps = recap(all, await data, { user, site, year: state.year, tz: own });
  let step;
  while (!(step = steps.next()).done) { progress(null, all.length, step.value); await breathe(); }
  return step.value;
}

// Games that were read stay in this browser, so asking again only fetches what is new.
const shelf = (mode, use) => new Promise((done, fail) => {
  const open = indexedDB.open('chess-recap');
  open.onupgradeneeded = () => open.result.createObjectStore('years');
  open.onerror = () => fail(open.error);
  open.onsuccess = () => {
    const store = open.result.transaction('years', mode).objectStore('years'), asked = use(store);
    store.transaction.oncomplete = () => { open.result.close(); done(asked.result); };
    store.transaction.onabort = () => { open.result.close(); fail(store.transaction.error); };
  };
});

// A year of somebody's games, oldest first. Throws [giant word, explanation] when there are none.
async function read(user, site, year, progress) {
  const name = [site, user.toLowerCase(), year].join(), build = process.env.BUILD, at = Date.now(), DAY = 864e5;
  const kept = await shelf('readonly', s => s.get(name)).catch(() => null), known = kept?.build === build ? kept : { at: 0, games: [] }; // another build may store games differently
  if (at - known.at < 6e5) return known.games; // read less than ten minutes ago
  try {
    const fresh = await readYear(site, user, year, progress, known.at - DAY, get), urls = new Set(fresh.map(g => g.url)); // a day of overlap, for games that were still going on
    const games = [...known.games.filter(g => !urls.has(g.url)), ...fresh].sort((a, b) => a.time - b.time).slice(site === 'Lichess' ? -600 : 0);
    if (!proper(games).length) throw 'none';
    shelf('readwrite', s => { if (kept && kept !== known) s.clear(); return s.put({ build, at, games }, name); }).catch(err => console.warn(err)); // full or forbidden: then it is read again next time
    return games;
  } catch (err) {
    throw reason(err, user, site, year) || err;
  }
}

const who = ({ who: [label, from, text] }) => el('p', 'who', el('b', '', label[0].toUpperCase() + label.slice(1) + '. '), from[0].toUpperCase() + from.slice(1) + '. ' + text);
function twins({ openings: a, style: z }) {
  const boards = a.lines.map(l => el('figure', '', board(l.moves, l.s), el('figcaption', '', el('span', '', l.s === 1 ? 'With White' : 'With Black'), el('b', '', l.name),
    el('span', '', numbered(l.moves)), el('span', '', 'You ' + pct(l.you) + ' of games, ' + a.last + ' ' + pct(l.legend)))));
  $('openings').replaceChildren(el('h2', '', 'Your opening twin'), title('This year you played the openings like', a), who(a),
    el('p', '', 'Your openings overlap ' + Math.round(100 * a.score) + '%, more than with any of the other ' + a.others + '. For scale: stars reach about 67% against their own earlier games. You two meet most often here:'),
    el('div', 'boards', ...boards), el('p', 'next', a.next), share($('openings'), 'This year I played the openings like ' + (a.first + ' ' + a.last).trim() + '.'));

  const line = (cls, { size, value, usual }) => {
    const row = el('dd', cls, el('i'), el('span', '', value + ' ', el('small', '', 'usual ' + usual)));
    row.style.setProperty('--w', 100 * size + '%');
    return row;
  };
  $('style').replaceChildren(el('h2', '', 'Your style twin'), title('This year you played in the style of', z), who(z),
    el('p', '', 'Match: ' + Math.round(100 * z.score) + ' of 100. You both differ from other players in the same ways. For scale: stars reach about 59 against their own earlier games. The longer a bar, the more that habit shapes the style. Red is you, compared with players of your rating. White is ' + z.last + ', compared with rivals of the time.'),
    el('dl', '', ...z.habits.map(h => el('div', '', el('dt', '', h.name, el('small', '', h.counted)), line('you', h.you), line('', h.twin)))),
    el('p', 'next', z.next), share($('style'), 'This year I played in the style of ' + (z.first + ' ' + z.last).trim() + '.'));
}

function draw(found) {
  Object.assign(state, { player: found.user, tz: found.tz });
  twins(found);
  falling.hidden = true;
  $('more').replaceChildren(...panels(found));
  say(found.user + ', ' + state.year + ': ' + found.games.toLocaleString('en') + ' games.' + (found.games < 60 ? ' That is a small sample, so take the style match lightly.' : ''));
}

async function go(user, site) {
  const { year } = state, stop = (word, why) => { big('openings', site, word); big('style', 'New Year recap', String(year)); say(why); };
  $('more').replaceChildren();
  falling.hidden = false;
  $('go').disabled = true;
  $('go').textContent = 'Reading\u2026';
  working('Asking', site, 0, 0);
  say('Reading ' + user + '\u2019s ' + year + '. A busy year takes up to half a minute.');
  try {
    // First the games, `what` by `what`, then the comparing.
    const progress = (what, games, part) => { if (what) say('Reading ' + user + '\u2019s ' + year + '.'); working(what ? 'Reading' : 'Comparing with', what || '48 players', games, what ? .9 * part : .9 + .1 * part); };
    styles(); // so that the first share is quick
    wake().catch(() => {}); // and the check of your longest think
    draw(await ask(user, site, progress) || await alone(user, site, progress));
  } catch (err) {
    if (Array.isArray(err)) stop(...err);
    else { stop('Broken', 'Something went wrong: ' + err); console.error(err); }
  }
  bar(null);
  $('go').textContent = 'Show my year';
  $('go').disabled = false;
}

// `found` came with the page when this recap was saved before. With only a nickname, it is worked out now.
export function start({ year, site, user, found }) {
  if (falling) return; // React runs effects twice while developing
  state.year = year;
  countdown();
  setInterval(countdown, 1000);
  $('lights').append(...Array.from({ length: Math.ceil(screen.width / 44) }, (_, i) => el('i', '', glyph(i % 4 === 3 ? 2 + (i >> 2) % 4 : 1))));
  falling = snow(8 + innerWidth / 50);
  document.querySelector('main').append(falling);
  document.addEventListener('pointerdown', listen, { once: true }); // on a shared page nobody presses "Show my year", and sound needs a click
  addEventListener('popstate', () => location.reload());
  $('form').onsubmit = e => {
    e.preventDefault();
    listen();
    const nick = $('user').value.trim(), at = $('form').elements.site.value;
    history.pushState(null, '', '/' + slug(at) + '/' + encodeURIComponent(nick));
    go(nick, at);
  };
  if (found) { styles(); draw(found); } else if (user) go(user, site);
}
