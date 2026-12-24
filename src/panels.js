// The sections of the page. Each takes what recap() found and draws it. Nothing here counts games.
import { play, startBoard } from './core.js';
import { pct } from './engine.js';
import { STAFF, balances, bare, nameOf, ranking, square, squares, verdict } from './ideas.js';
import { $, board, el, glyph, notation, numbered, snow, state, title } from './dom.js';

// ---------- The panels: one finding each, in giant letters ----------
const num = n => Math.round(n).toLocaleString('en'), plus = n => (n > 0 ? '+' : n < 0 ? '\u2212' : '') + num(Math.abs(n)), many = (n, one, more = one + 's') => num(n) + ' ' + (n === 1 ? one : more);
const numberedMove = (san, ply) => (ply >> 1) + 1 + (ply % 2 ? '...' : '.') + san;
const minutes = s => (s >= 3600 ? Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') : Math.floor(s / 60)) + ':' + String(Math.floor(s) % 60).padStart(2, '0');
const p = (...text) => el('p', '', ...text), link = (url, text) => { const a = el('a', '', text); a.href = url; a.target = '_blank'; a.rel = 'noopener'; return a; };
const giant = (intro, text) => title(intro, { first: '', last: text });
// `line` is what you post when you share the panel, `name` is its title.
const panel = (line, name, say, ...picture) => {
  const box = el('section', 'panel', el('h2', '', name), el('div', 'say', ...say), el('div', 'picture', ...picture));
  if (line) box.children[1].append(share(box, line));
  return box;
};
const PIECE = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
const outcome = g => (g.res === 1 ? 'You won' : g.res ? 'You drew' : 'You lost') + (g.how ? ' ' + g.how : '');
const date = g => new Date(g.time * 1000).toLocaleString('en', { month: 'long', day: 'numeric', timeZone: state.tz });
const rival = g => g.vs + (g.vsRating ? ' (' + g.vsRating + ')' : '');

const dataUrl = blob => new Promise(done => { const f = new FileReader(); f.onload = () => done(f.result); f.readAsDataURL(blob); });

// ---------- Sharing: the section as a picture, and one line of text ----------
// A picture may not load anything, so the web fonts are written into the styles. Without a connection it uses the page's fallback fonts.
let looks;
export const styles = () => looks ||= (async () => {
  const get = async url => { const r = await fetch(url); if (!r.ok) throw Error(url + ' ' + r.status); return r; };
  const parts = (await (await get(document.querySelector('link[href*="fonts.googleapis"]').href)).text()).split(/(https:[^)]+)/); // every second part is the address of a font
  return (await Promise.all(parts.map(async (part, i) => i % 2 ? dataUrl(await (await get(part)).blob()) : part))).join('');
})().catch(err => { console.warn(err); looks = null; return ''; }).then(fonts => fonts + $('look').textContent);

// The browser lays the section out once more in a hidden frame as wide as a phone, and that becomes the picture. 4:5 or taller.
async function picture(box) {
  const frame = el('iframe', 'studio'), home = box.parentNode.cloneNode(false), copy = box.cloneNode(true), spacer = el('i');
  copy.querySelectorAll('.share,.under,.steps,a').forEach(x => x.remove());
  spacer.hidden = true;
  home.append(...([...box.parentNode.children].indexOf(box) % 2 ? [spacer] : []), copy); // white and black panels take turns, so keep its place
  frame.srcdoc = '<!DOCTYPE html>';
  await new Promise(done => { frame.onload = done; document.body.append(frame); });
  try {
    const { body, fonts } = frame.contentDocument, width = frame.clientWidth, canvas = el('canvas'), image = new Image();
    body.className = 'card';
    body.append(el('style', '', await styles()), el('h1', '', state.player + '\u2019s ' + state.year + ' in chess'), $('lights').cloneNode(true), home);
    body.getBoundingClientRect(); // makes it ask for the fonts
    await fonts.ready;
    const height = body.scrollHeight;
    image.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '"><foreignObject width="100%" height="100%">' + new XMLSerializer().serializeToString(body) + '</foreignObject></svg>');
    await image.decode();
    canvas.width = 2 * width; canvas.height = 2 * height;
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise(done => canvas.toBlob(done));
  } finally { frame.remove(); }
}

// These take the text from a link, but none of them takes a picture that way. So the picture is copied, ready to paste.
const NETWORKS = { X: 'https://x.com/intent/post?text=', Telegram: 'https://t.me/share/url?url=', WhatsApp: 'https://wa.me/?text=', Threads: 'https://www.threads.com/intent/post?text=', Reddit: 'https://www.reddit.com/submit?title=' };
export function share(box, line) {
  const go = el('button', '', 'Share'), row = el('div', 'share', go);
  go.type = 'button';
  go.onclick = async () => {
    const text = line + ' My ' + state.year + ' in chess' + ': ' + location.origin + location.pathname, phone = matchMedia('(pointer:coarse)').matches && navigator.canShare;
    box.querySelector('.replay')?.halt(); // the picture shows the position that matters
    go.disabled = true;
    go.textContent = 'Drawing\u2026';
    const drawn = picture(box), copied = phone ? false : (async () => navigator.clipboard.write([new ClipboardItem({ 'image/png': drawn })]))().then(() => true, () => false); // asked for right away: a browser only allows it straight after a click
    const file = await drawn.then(blob => new File([blob], 'my-' + state.year + '-in-chess.png', { type: 'image/png' }), err => { console.error(err); });
    if (phone && file && navigator.canShare({ files: [file] })) { // the phone's own menu has every app, Instagram too
      const done = await navigator.share({ files: [file], text }).then(() => true, err => err.name === 'AbortError');
      go.disabled = false;
      go.textContent = 'Share';
      if (done) return;
    }
    const save = file && link(URL.createObjectURL(file), 'Save picture');
    if (save) save.download = file.name;
    row.replaceChildren(p(!file ? 'The picture did not work out, but the text is ready.' : await copied ? 'The picture is copied. Pick a place and paste it into your post.' : 'Save the picture, then pick a place and add it to your post.'),
      ...Object.entries(NETWORKS).map(([name, url]) => link(url + encodeURIComponent(text), name)), link('https://www.facebook.com/', 'Facebook'), save || '');
  };
  return row;
}

// ---------- Games that play themselves, with a knock for every move ----------
let ear, heard = 0, playing;
export const listen = () => { try { ear ||= new AudioContext(); ear.resume().catch(() => {}); } catch (err) { console.warn(err); } }; // called on a click, because a browser allows no sound before one
// A wooden piece put down on a wooden board: three short tones that die away at once, and a trace of noise. A capture is two taps.
let wood;
function knock(hard) {
  if (ear?.state !== 'running' || ear.currentTime - heard < .11) return;
  heard = ear.currentTime;
  if (!wood) {
    wood = ear.createBuffer(1, Math.round(.09 * ear.sampleRate), ear.sampleRate);
    const ring = (t, pitch, dies) => Math.sin(2 * Math.PI * pitch * t) * Math.exp(-t / dies);
    wood.getChannelData(0).forEach((_, i, all) => { const t = i / ear.sampleRate; all[i] = Math.min(1, t / .0008) * (.5 * ring(t, 310, .018) + .3 * ring(t, 870, .009) + .12 * ring(t, 2100, .004) + .2 * (2 * Math.random() - 1) * Math.exp(-t / .003)); });
  }
  for (const [after, loud] of hard ? [[0, .06], [.055, .09]] : [[0, .07]]) {
    const tap = ear.createBufferSource(), level = ear.createGain();
    tap.buffer = wood;
    tap.playbackRate.value = .94 + .12 * Math.random(); // no two taps are quite the same
    level.gain.value = loud;
    tap.connect(level).connect(ear.destination);
    tap.start(heard + after);
  }
}
// Starts when the board is on screen, stops when it is not, one at a time. `reel`: games as { moves, s, say(ply), pace(ply) }. In between, `still` is on show.
function replay(reel, still, caption) {
  const stage = el('div', 'stage', still), say = p(caption), go = el('button', '', 'Play'), box = el('div', 'replay', stage, el('div', 'under', say, go));
  let run = 0, on = false, seen = matchMedia('(prefers-reduced-motion:reduce)').matches;
  go.type = 'button';
  box.halt = () => { run++; on = false; stage.replaceChildren(still); say.textContent = caption; go.textContent = seen ? 'Play again' : 'Play'; };
  const start = async () => {
    if (playing !== box) playing?.halt();
    playing = box;
    const mine = ++run, over = async ms => { await new Promise(done => setTimeout(done, ms)); return mine !== run || !box.isConnected || document.hidden; };
    on = true;
    go.textContent = 'Stop';
    for (const g of reel) {
      const b = startBoard();
      for (let i = 0; i < g.moves.length; i++) {
        const side = i % 2 ? -1 : 1, m = play(b, g.moves[i], side);
        if (!m) break;
        stage.replaceChildren(board(g.moves.slice(0, i + 1), g.s, side === g.s ? [m.from, m.to] : []));
        say.textContent = g.say(i + 1);
        knock(m.cap);
        if (await over(g.pace(i + 1))) { if (mine === run) box.halt(); return; }
      }
      if (await over(1500)) { if (mine === run) box.halt(); return; }
    }
    seen = true;
    box.halt();
  };
  go.onclick = () => { listen(); if (on) { seen = true; box.halt(); } else start(); };
  new IntersectionObserver(all => { const here = all[all.length - 1].isIntersecting; if (here && !on && !seen) start(); else if (!here && on) box.halt(); }, { threshold: .6 }).observe(stage);
  return box;
}
// Games to go through by hand: an arrow is one move, held down it runs, and the arrow keys do the same. `games`: { moves, s, plies, say(ply) }; each opens at `plies`.
function stepper(games) {
  const stage = el('div', 'stage'), say = p(), next = el('button', '', 'Next game'), box = el('div', 'replay');
  let at = 0, ply;
  const show = to => {
    const g = games[at], b = startBoard();
    let m = null;
    ply = within(0, to, g.moves.length);
    g.moves.slice(0, ply).forEach((san, i) => { m = play(b, san, i % 2 ? -1 : 1); });
    stage.replaceChildren(board(g.moves.slice(0, ply), g.s, m && (ply % 2 ? 1 : -1) === g.s ? [m.from, m.to] : []));
    say.textContent = (games.length > 1 ? at + 1 + ' of ' + games.length + '. ' : '') + g.say(ply);
    back.ariaDisabled = ply === 0;
    on.ariaDisabled = ply === g.moves.length;
    return m;
  };
  const go = by => { const before = ply, m = show(ply + by); if (ply !== before) knock(m?.cap); };
  const arrow = (sign, name, by) => {
    const button = el('button', '', sign);
    let wait, held = false;
    const run = () => { held = true; go(by); wait = setTimeout(run, 120); }, stop = () => clearTimeout(wait);
    button.type = 'button';
    button.ariaLabel = name;
    button.onpointerdown = () => { held = false; wait = setTimeout(run, 400); };
    button.onpointerup = button.onpointercancel = stop;
    button.onpointerleave = () => { stop(); held = false; };
    button.onclick = () => { if (!held) go(by); held = false; }; // letting go after a run is not one more move
    return button;
  };
  const back = arrow('\u2190', 'One move back', -1), on = arrow('\u2192', 'One move on', 1);
  next.type = 'button';
  next.hidden = games.length < 2;
  next.onclick = () => { at = (at + 1) % games.length; show(games[at].plies); };
  box.onkeydown = e => { const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (by) { e.preventDefault(); go(by); } };
  box.halt = () => { at = 0; show(games[0].plies); }; // the shared picture shows the game the text is about
  box.append(stage, el('div', 'steps', back, on), el('div', 'under', say, next));
  box.halt();
  return box;
}
const within = (low, x, high) => Math.max(low, Math.min(high, x));

// How it ended for the famous player, and for you. The first part answers "And you?", so it starts with a verb.
function andYou(name, res, game) {
  const n = many(Math.ceil(game.moves.length / 2), 'move'), how = game.how;
  if (game.res === 1) return [res === 1 ? 'Won too' : res ? 'Did better' : 'Got revenge',
    ({ 'by checkmate': 'You gave checkmate in ' + n, 'on time': 'The other clock ran out after ' + n, 'by resignation': 'Your opponent resigned after ' + n, 'by abandonment': 'Your opponent ran away after ' + n }[how] || 'You won in ' + n) + '. '
    + (res === 1 ? how === 'on time' ? 'Not as pretty, but a win is a win.' : 'Nobody could tell you two apart.' : res ? name + ' only got a draw.' : name + ' would like to know how.')];
  if (game.res) return [res === 1 ? 'Let it slip' : res ? 'Drew too' : 'Got away', 'You drew after ' + n + '. ' + (res === 1 ? name + ' would have a word with you.' : res ? 'Nobody won, twice.' : name + ' was not that lucky.')];
  return [{ 'on time': 'Ran out of time', 'by resignation': 'Gave up', 'by abandonment': 'Ran away' }[how] || 'Got destroyed',
    ({ 'by checkmate': 'You were checkmated in ' + n, 'on time': 'Your clock ran out after ' + n, 'by resignation': 'You resigned after ' + n, 'by abandonment': 'You left the game after ' + n }[how] || 'You lost in ' + n) + '. '
    + (res === 1 ? 'Same path, very different ending.' : res ? name + ' held the draw.' : 'Some paths are better left alone.')];
}

function ghostPanel(f) {
  if (!f) return null;
  const { game, plies, row, stars } = f, names = stars.map(l => l.last), [me, them] = game.s === 1 ? names : [...names].reverse();
  const turn = plies % 2 ? -1 : 1, moves = game.s === 1 ? Math.ceil(plies / 2) : Math.floor(plies / 2), next = row.moves[plies], yours = game.moves[plies];
  const res = game.s === 1 ? row.res : 1 - row.res, [word, why] = andYou(me, res, game), line = 'I followed ' + me + ' against ' + them + (row.year ? ', ' + row.year + ',' : '') + ' for ' + many(moves, 'move') + ' without knowing it. ' + me + (res === 1 ? ' won' : res ? ' drew' : ' lost') + '. I ' + (game.res === 1 ? 'won' : game.res ? 'drew' : 'lost') + '.';
  const box = panel('', 'In famous footsteps', [
    giant('You walked a famous path for', many(moves, 'move')),
    p('You played the same moves as ' + me + ' against ' + them + (row.year ? ' in ' + row.year : '') + ', without knowing it.'),
    ...stars.map(l => el('p', 'who', el('b', '', l.last + ': '), l.who[0] + '. ' + l.who[2])),
    p(next && yours ? (turn === game.s ? 'Here ' + me + ' played ' + numberedMove(next, plies) + '. You played ' + numberedMove(yours, plies) + '.' : 'Here ' + them + ' played ' + numberedMove(next, plies) + '. Your opponent played ' + numberedMove(yours, plies) + '.')
      : next ? 'Your game ended here.' : plies === 40 ? 'You were still on it at move 20.' : 'Their game ended here.'),
  ], replay([{ moves: game.moves, s: game.s, say: ply => 'Move ' + Math.ceil(ply / 2) + (ply <= plies ? ': the same as ' + me : ': on your own'),
    pace: ply => ply < plies ? Math.min(450, 9000 / plies) : ply === plies ? 1800 : within(60, 9000 / (game.moves.length - plies), 250) }], board(game.moves.slice(0, plies), game.s), 'Move ' + Math.ceil(plies / 2) + ': the last one you share'));
  box.classList.add('told');
  box.append(el('div', 'say ending', giant(me + (res === 1 ? ' won' : res ? ' drew' : ' lost') + '. And you?', word), el('p', 'loud', why + ' ', link(game.url, 'Your game')), share(box, line)));
  return box;
}

function agePanel(a) {
  if (!a) return null;
  const top = a.all[a.top], why = a.why;
  const intro = giant('Your openings belong in the', top.last), old = many(a.old, 'year') + ' old';
  intro.className = 'year';
  return panel('My openings belong in the ' + top.last + '. As a chess player I am ' + old + '.', 'Your chess age', [
    intro,
    giant('So as a chess player you are', old),
    p('Each bar shows how much your openings overlap with what was played in that decade.'),
    why ? p(why.name + ' with ' + (why.s === 1 ? 'White' : 'Black') + ': ' + pct(why.you) + ' of your games, ' + pct(why.legend) + ' of games in the ' + top.last + '.') : '',
  ], el('div', 'decades', ...a.all.map((x, i) => {
    const bar = el('i', i === a.top ? 'you' : '');
    bar.style.width = 100 * x.score / top.score + '%';
    const row = el('div', '', el('span', '', x.last), el('div', '', bar));
    row.title = x.last + ': ' + pct(x.score) + ' overlap';
    return row;
  })));
}

// Two lines, red for you. `words` says what is under the pointer, `more` is drawn behind the lines.
function graph(line, words, ends, more = '') {
  const all = line.flatMap(x => [x.real, x.other]), low = Math.min(...all), high = Math.max(...all), end = line.length - 1, y = v => 400 - 400 * (v - low) / (high - low || 1);
  const path = key => 'M' + line.map((x, i) => (1000 * i / end).toFixed(1) + ' ' + y(x[key]).toFixed(1)).join('L'), chart = el('div', 'chart'), key = el('p', 'key');
  chart.innerHTML = '<svg viewBox="0 0 1000 400" preserveAspectRatio="none" aria-hidden="true">' + (more && more(y, low, high)) + '<path d="' + path('other') + '"/><path class="you" d="' + path('real') + '"/></svg>';
  const read = x => { const [you, other, where] = words(x); key.replaceChildren(el('b', '', el('i', 'you'), you), el('b', '', el('i'), other), el('span', '', where)); };
  read(line[end]);
  chart.onpointermove = e => { const box = chart.getBoundingClientRect(); read(line[Math.max(0, Math.min(end, Math.round(end * (e.clientX - box.left) / box.width)))]); };
  chart.onpointerleave = () => read(line[end]);
  return [key, chart, el('p', 'ends', ...ends(low, high).map(x => el('span', '', x)))];
}

// Plain numbers, each with a remark that depends on the number.
function statsPanel(s, year) {
  if (!s) return null;
  const clock = h => String(h).padStart(2, '0') + ':00', hours = Math.round(s.hours), r = s.rating, drawn = s.games - s.won - s.lost, busy = s.busiest.n;
  const tile = (what, number, ...why) => el('div', '', el('span', '', what), el('strong', '', number), el('p', '', ...why));
  const films = Math.round(hours / 6.5), fullest = Math.max(...s.calendar.map(x => x.games)), top = Math.max(...s.clock), peakGap = r && r.peak.elo - r.to, change = r && r.to - r.from, [way, share] = s.ways?.[0] || [];
  const days = el('div', 'year-days', ...Array.from({ length: 12 }, (_, m) => el('div', '', el('span', '', new Date(year, m).toLocaleString('en', { month: 'short' })), ...Array.from({ length: new Date(year, m + 1, 0).getDate() }, (_, d) => {
    const n = s.calendar.find(x => x.month === m && x.day === d + 1)?.games || 0, cell = el('i');
    if (n) cell.style.background = 'color-mix(in srgb, var(--red) ' + Math.round(30 + 70 * n / fullest) + '%, var(--paper))';
    cell.title = new Date(year, m, d + 1).toLocaleString('en', { month: 'long', day: 'numeric' }) + ': ' + (n ? many(n, 'game') : 'no games');
    return cell;
  }))));
  const day = s.best && el('div', 'day-hours', ...s.clock.map((n, h) => {
    const cell = el('i', h === s.best.hour ? 'you' : h === s.worst.hour ? 'worst' : '');
    cell.style.height = Math.max(2, 100 * n / top) + '%';
    cell.title = clock(h) + ': ' + many(n, 'game');
    return cell;
  }));
  const nap = h => h < 6 ? 'Go to sleep.' : h < 11 ? 'Have a coffee first.' : h < 15 ? 'Have lunch instead.' : h < 19 ? 'Go for a walk instead.' : 'Go to bed.';
  const results = el('div', 'results', ...[['you', s.won], ['drawn', drawn], ['lost', s.lost]].filter(x => x[1]).map(([cls, n]) => { const bar = el('i', cls); bar.style.flexGrow = n; return bar; }));
  return panel((hours ? 'I spent ' + many(hours, 'hour') + ' at the board this year: ' : 'I played ') + many(s.games, 'game') + ' on ' + many(s.days, 'day') + '. My score is ' + pct(s.score) + '.', 'Your year in numbers', [
    hours ? giant('At the board you spent', many(hours, 'hour')) : giant('You played', many(s.games, 'game')),
    hours > 3 ? el('p', 'loud', films > 1 ? 'You could have watched The Queen\u2019s Gambit ' + films + ' times.' : 'As long as The Queen\u2019s Gambit, with your own blunders in it.') : '',
    p(many(s.games, 'game') + ' on ' + many(s.days, 'day') + '.' + (s.games === 600 && s.longest.url.includes('lichess') ? ' Lichess is slow, so these are only your latest 600 games.' : '') + ' Every square is a day: the redder, the more games.'),
    days,
    ...(day ? [el('p', 'loud', 'Your best hour is ' + clock(s.best.hour) + ': you score ' + pct(s.best.score) + '. At ' + clock(s.worst.hour) + ' it is ' + pct(s.worst.score) + '. ' + nap(s.worst.hour) + (state.tz === Intl.DateTimeFormat().resolvedOptions().timeZone ? '' : ' (The clock is the one in ' + state.tz.split('/').pop().replaceAll('_', ' ') + '.)')),
      el('div', '', day, el('div', 'ends', el('span', '', '00:00'), el('span', '', 'when you play: best hour red, worst white'), el('span', '', '23:00')))] : []),
  ], el('div', 'numbers',
    el('div', 'wide', el('span', '', 'You scored'), el('strong', '', pct(s.score)), results, el('p', '', num(s.won) + ' won, ' + num(drawn) + ' drawn, ' + num(s.lost) + ' lost. ' + (s.won > s.lost ? 'Somebody had to win them.' : s.won < s.lost ? 'You are a generous person.' : 'Perfectly balanced.'))),
    r ? tile('Your ' + r.speed + ' rating', plus(change), 'From ' + num(r.from) + ' to ' + num(r.to) + '. ' + (Math.abs(change) < 15 ? 'A year of running on the spot.' : change > 0 ? 'It is working.' : 'An expensive hobby.')) : '',
    r ? tile('Your peak', num(r.peak.elo), date(r.peak) + '. ' + (peakGap > 50 ? 'You should have stopped that evening.' : 'And you are still close to it.')) : '',
    s.winning.n > 1 ? tile('Wins in a row', num(s.winning.n), 'Up to ' + date(s.winning.end) + '. You felt unbeatable.') : '',
    s.losing.n > 1 ? tile('Losses in a row', num(s.losing.n), 'Up to ' + date(s.losing.end) + '. \u201cLast one\u201d, you said, every time.') : '',
    tile('Games in one day', num(busy), date(s.busiest.day) + '. ' + (busy >= 30 ? 'Did you eat?' : busy >= 10 ? 'Just one more, right?' : 'Very reasonable.')),
    s.pause ? tile('Longest break', many(s.pause.days, 'day'), s.pause.days < 3 ? 'You never really stopped.' : 'From ' + date(s.pause.from) + '. ' + (s.pause.days >= 14 ? 'You quit chess. It did not last.' : 'A holiday, or a bad loss?')) : '',
    s.scalp ? tile('Best player you beat', num(s.scalp.vsRating), s.scalp.vs + ', ' + date(s.scalp) + '. Frame it. ', link(s.scalp.url, 'The game')) : '',
    tile('Longest game', many(Math.ceil(s.longest.moves.length / 2), 'move'), (s.longest.res === 1 ? 'And you won it. ' : s.longest.res ? 'For a draw. ' : 'And then you lost it. '), link(s.longest.url, 'The game')),
    share ? tile('Wins ' + way, pct(share), { 'by checkmate': 'You like to finish the job.', 'on time': 'Your best piece is the clock.', 'by resignation': 'They saw it coming.' }[way]) : '',
    s.white === null || s.black === null ? '' : tile('With White', pct(s.white), 'With Black ' + pct(s.black) + '. ' + (s.white - s.black > .04 ? 'Ask for White more often.' : s.black - s.white > .04 ? 'You like to let others start.' : 'You do not care who starts.'))));
}
function breakingPanel(b) {
  if (!b) return null;
  const { kind, n, over, under, speed } = b, after = 'after ' + many(n, 'loss', 'losses') + (n > 1 ? ' in a row' : ''), top = Math.max(...b.bars.map(x => x.score));
  const line = { break: 'In ' + speed + ' I fall apart ' + after + '.', slip: 'In ' + speed + ' I start to slip ' + after + '.', better: 'In ' + speed + ' I play better after losing.', none: 'In ' + speed + ' losing streaks do not break me.' }[kind];
  return panel(line + ' I score ' + pct(over) + ' ' + (kind === 'break' || kind === 'slip' ? 'then' : after) + ', and ' + pct(under) + ' in my other games.', 'Your breaking point', [
    kind === 'break' ? giant('In ' + speed + ' you fall apart after', many(n, 'loss', 'losses')) : kind === 'slip' ? giant('In ' + speed + ' you start to slip after', many(n, 'loss', 'losses')) : kind === 'better' ? giant('In ' + speed + ', losing makes you', 'Play better') : giant('In ' + speed + ', losing streaks', 'Cannot break you'),
    p((n === 1 ? 'After a loss' : 'After ' + n + ' or more losses in a row') + ' you score ' + pct(over) + '. In all your other games, ' + pct(under) + '.'),
    kind === 'slip' || kind === 'better' ? p('There were ' + num(b.count) + ' such games' + (kind === 'slip' ? ', so it may also have been bad luck.' : ', so it may also have been good luck.')) : '',
    p('Each bar is your score in the next game after that many losses in a row. After an hour without chess the count starts again.'),
  ], el('div', 'decades streaks', ...b.bars.map(x => {
    const bar = el('i', kind !== 'none' && x.n >= n ? 'you' : '');
    bar.style.width = 100 * x.score / top + '%';
    return el('div', '', el('span', '', x.n === 0 ? 'No loss' : x.last ? x.n + ' or more' : many(x.n, 'loss', 'losses')), el('div', '', bar), el('b', '', pct(x.score)), el('span', '', many(x.games, 'game')));
  })));
}

const reel = (list, what) => list.map(({ game, plies }) => {
  const sums = balances(game.moves, game.s);
  return { moves: game.moves, s: game.s, plies, say: ply => { const x = sums[ply - 1] || 0; return what + game.vs + ', move ' + Math.ceil(ply / 2) + ': ' + (x ? many(Math.abs(x), 'point') + (x < 0 ? ' behind' : ' ahead') : 'level'); } };
});
function robberyPanel(r, n) {
  if (!r) return null;
  const { stolen, given } = r.best, best = stolen[0] || given[0], stole = stolen.length > 0, per = (count, usual) => (100 * count / n).toFixed(1) + ' in 100 games, usual ' + (100 * usual).toFixed(1);
  return panel('I stole ' + many(r.stolen, 'lost game') + ' and gave away ' + many(r.given, 'won game') + '.', 'Robberies of the year', [
    el('div', 'pair', el('div', '', giant('You stole', num(r.stolen)), p(per(r.stolen, r.usual.stolen))), el('div', '', giant('You gave away', num(r.given)), p(per(r.given, r.usual.given)))),
    p('A stolen game: you were at least five points of material behind for three full moves, and still won. A game given away is the reverse.'),
    p((stole ? 'Your best: ' : 'Your costliest: ') + many(best.behind, 'point') + (stole ? ' behind against ' : ' ahead of ') + rival(best.game) + ' at move ' + Math.ceil(best.plies / 2) + '. ' + outcome(best.game) + ' at move ' + Math.ceil(best.game.moves.length / 2) + '. ', link(best.game.url, 'The game')),
  ], stepper([...reel(stolen, 'Stolen from '), ...reel(given, 'Given to ')]));
}

const mated = g => g.mater ? p('When you are mated, it is by a ' + PIECE[g.mater.p] + ' ' + pct(g.mater.share) + ' of the time, usual ' + pct(g.mater.usual) + '.') : '';
function graveyardPanel(g) {
  if (!g) return null;
  const top = Math.max(...g.heat), box = el('div', 'board heat');
  for (let i = 0; i < 64; i++) {
    const q = i ^ 56, cell = el('i', q === g.square ? 'mark' : '');
    cell.style.background = 'color-mix(in srgb, var(--red) ' + Math.round(100 * Math.max(0, (g.heat[q] - 1) / (top - 1))) + '%, var(--paper))';
    cell.title = square(q) + ': ' + many(g.counts[q], 'loss', 'losses') + ', ' + g.against[q].toFixed(1) + ' times the usual';
    box.append(cell);
  }
  box.append(...notation(1));
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', 'Where your pieces are taken, compared with other players. Worst: ' + square(g.square));
  return panel('My cursed square is ' + square(g.square) + '. That is where my pieces go to die.', 'Where your pieces die', [
    giant('Your cursed square is', square(g.square)),
    p(num(g.counts[g.square]) + ' of your pieces were taken there, ' + g.times.toFixed(1) + ' times the usual share. The redder a square, the more often you lose something on it compared with other players.'),
    g.killer ? '' : mated(g),
    p('The board is seen from your side, so in your Black games ' + square(g.square) + ' here is ' + square(g.square ^ 56) + '.'),
  ], box);
}

const far = s => num(Math.abs(100 * s.work - 100)) + '% ' + (s.work < 1 ? 'less' : 'more') + ' than usual';
// Pieces on bars. `work` is times the usual: a bar goes up for more and down for less, and the biggest difference fills the height.
function bars(items, best) {
  const gaps = items.map(s => s.work - 1), scale = Math.max(...gaps.map(Math.abs));
  const row = el('div', 'staff', ...items.map((s, i) => {
    const bar = el('u', gaps[i] < 0 ? 'less' : '');
    bar.style.setProperty('--h', Math.abs(gaps[i]) / scale);
    const cell = el('div', s === best ? 'you' : '', el('div', 'post', el('i', '', glyph(s.man)), bar), el('b', '', plus(100 * gaps[i]) + '%'), el('span', '', s.value));
    cell.title = s.title;
    return cell;
  }));
  row.style.setProperty('--n', Math.min(8, items.length));
  row.style.setProperty('--top', Math.max(0, ...gaps) / scale);
  row.style.setProperty('--deep', Math.max(0, ...gaps.map(g => -g)) / scale);
  return row;
}

const TAUNT = { pawn: 'The smallest piece on the board, and it keeps eating yours.', knight: 'It jumps. You look the other way.', bishop: 'It sits in the far corner and waits for you to forget about it.', rook: 'It only needs one open file, and you keep opening them.', queen: 'When it goes for a walk, your pieces go home.' };
function nemesisPanel(g) {
  if (!g?.killer) return null;
  const name = PIECE[g.killer.p], items = g.takers.map(x => ({ ...x, man: x.p, value: pct(x.share), title: PIECE[x.p] + ': takes ' + pct(x.share) + ' of what you lose, usual ' + pct(x.share / x.work) })), best = items[g.killer.p - 1];
  return panel('My nemesis is the ' + name + '. It takes ' + pct(g.killer.share) + ' of what I lose, usual ' + pct(g.killer.usual) + '.', 'Your nemesis', [
    giant('Your pieces keep falling to the', name),
    el('div', 'pair versus', giant('You', pct(g.killer.share)), giant('Most players', pct(g.killer.usual))),
    p('of the pieces you lose fall to a ' + name + ': ' + far(best) + '.'),
    el('p', 'loud', TAUNT[name]),
    mated(g),
    p('The dashed line is the usual. A bar up takes more from you than from other players, a bar down takes less. Under each piece: the difference, and its share of what you lose.'),
  ], bars(items, best));
}

function employeePanel(e) {
  if (!e) return null;
  const { best, lazy, staff } = e, items = [...staff.slice(8), ...staff.slice(0, 8)].map(s => ({ ...s, man: s.i > 7 ? 1 : [4, 2, 3, 5, 6, 3, 2, 4][s.i], value: s.moves.toFixed(1), title: STAFF[s.i] + ': ' + s.moves.toFixed(1) + ' moves a game, usual ' + s.n.moves.toFixed(1) }));
  return panel('My employee of the year is the ' + STAFF[best.i] + '.' + (lazy ? ' My ' + STAFF[lazy.i] + ' stayed home in ' + pct(lazy.still) + ' of my games.' : ''), 'Employee of the year', [
    giant('It is your', STAFF[best.i]),
    el('div', 'pair versus', giant('You', best.moves.toFixed(1)), giant('Most players', best.n.moves.toFixed(1))),
    p('moves a game: ' + far(best) + '.'),
    lazy ? p('The laziest is your ' + STAFF[lazy.i] + ': it never moved in ' + pct(lazy.still) + ' of your games, usual ' + pct(lazy.n.neverMoved) + '.') : '',
    p('The dashed line is the usual. A bar up is more, a bar down is less. Under each piece: the difference, and its moves a game.'),
  ], bars(items, items.find(s => s.i === best.i)));
}

// Stockfish, only to judge that one move. A page opened from disk may not start a worker from another file, so it runs from a Blob.
// Such a worker cannot read the page's other Blobs either, so the wasm travels inside its script as a data: address.
const ENGINE = 'https://unpkg.com/stockfish@19.0.2/bin/stockfish-19-lite-single', ENGINE_HASH = 'sha384-wqfh5aabHNdE3A9Qn1PfZ8ibKwAiR1Fl6PycOpJjJcUSPEsNdI5/XGmbs0HtYgpo';
let engine; // fetched while your games are still being read, so that it is there when it is needed
export const wake = () => engine ||= (async () => {
  const file = async (url, options) => { const r = await fetch(url, options); if (!r.ok) throw Error(url + ' ' + r.status); return r; };
  const [js, data] = await Promise.all([file(ENGINE + '.js', { integrity: ENGINE_HASH }).then(r => r.text()), file(ENGINE + '.wasm').then(r => r.arrayBuffer())]);
  const wasm = await dataUrl(new Blob([data], { type: 'application/wasm' }));
  const worker = new Worker(URL.createObjectURL(new Blob(['self.fetch = (get => () => get("' + wasm + '"))(self.fetch);\n', js], { type: 'text/javascript' })));
  const ask = (commands, last, hear = () => {}) => new Promise((done, fail) => {
    const lines = [], late = setTimeout(() => fail(Error('Stockfish did not answer')), 20000);
    worker.onmessage = e => { if (typeof e.data !== 'string') return; lines.push(e.data); hear(e.data); if (e.data.startsWith(last)) { clearTimeout(late); done(lines); } };
    worker.onerror = () => fail(Error('Stockfish did not start'));
    commands.forEach(c => worker.postMessage(c));
  });
  await ask(['uci'], 'uciok');
  return { worker, ask };
})().catch(err => { engine = null; throw err; });

// `progress` hears how many positions were looked at and how far along the check is. 3 seconds agree with a long analysis as often as 6 did.
const QUICK = 1200, DEEP = 1800;
async function judge(moves, mine, progress) {
  const { worker, ask } = await wake();
  engine = null; // this one is ours; another nickname gets its own
  let before = 0, seen = 0;
  const hear = (start, time) => l => { const m = / nodes (\d+) .*?time (\d+)/.exec(l); if (m) progress(seen = before + +m[1], (start + Math.min(m[2], time)) / (QUICK + DEEP), start > 0); };
  try {
    const position = 'position startpos moves ' + moves.join(' '), all = ranking(await ask(['setoption name MultiPV value 256', position, 'go depth 12 movetime ' + QUICK], 'bestmove', hear(0, QUICK)));
    before = seen;
    const short = [...new Set([...all.slice(0, 3).map(x => x.move), mine])]; // the quick ranking is sometimes wrong at the top, so look deeper there
    return verdict(all, ranking(await ask([position, 'go movetime ' + DEEP + ' searchmoves ' + short.join(' ')], 'bestmove', hear(QUICK, DEEP))), mine);
  } finally { worker.terminate(); }
}

// The longer you think, the worse it goes. Your opponents, on the same clock, are the comparison.
const seconds = s => s < 60 ? many(Math.max(1, s), 'second') : minutes(s);
function thinkingPanel(t) {
  if (!t) return null;
  const { limit, you, them, speed } = t, worse = you.over < you.under, first = t.line[0].x, last = t.line[60].x, x = 1000 * (limit - first) / (last - first);
  return panel(limit === null ? 'In ' + speed + ' I can think as long as I like. My results hardly change.' : worse ? 'In ' + speed + ' I should never think longer than ' + seconds(limit) + '. When I do, I score ' + pct(you.over) + '. When I do not, ' + pct(you.under) + '.' : 'In ' + speed + ' I should think longer than ' + seconds(limit) + '. When I do, I score ' + pct(you.over) + '. When I do not, ' + pct(you.under) + '.', 'Thinking time', [
    limit === null ? giant('In ' + speed + ' you can think as long as you like', 'No limit') : giant('In ' + speed + (worse ? ', never think longer than' : ', take your time. Think longer than'), seconds(limit)),
    p(limit === null ? 'Your slower half of games scored ' + pct(you.over) + ', the faster half ' + pct(you.under) + '. That is too close to call.'
      : 'In games where a single move took you longer, you scored ' + pct(you.over) + '. In the others, ' + pct(you.under) + '.'),
    p((them ? 'Your opponents: ' + pct(them.over) + ' when they thought that long, ' + pct(them.under) + ' when not.' : 'None of your opponents ever thought that long.') + t.others.map(o => ' In ' + o.speed + ' your limit is ' + seconds(o.limit) + '.').join('')),
    limit !== null && worse ? p('Thinking is probably not to blame. People think longest when they are already in trouble.') : '',
  ], ...graph(t.line, x => ['You ' + pct(x.real), 'Opponents ' + pct(x.other), 'longest think ' + seconds(x.x)], (low, high) => [seconds(first), 'score ' + pct(low) + ' to ' + pct(high) + (low < .5 && high > .5 ? ', dotted line 50%' : ''), seconds(last)],
    (y, low, high) => (limit !== null && x > 0 && x < 1000 ? '<rect x="' + x + '" y="0" width="' + (1000 - x) + '" height="400"/><path class="limit" d="M' + x + ' 0V400"/>' : '') + (low < .5 && high > .5 ? '<path class="even" d="M0 ' + y(.5) + 'H1000"/>' : '')));
}

// The position first. Once you look at the board, your move is played on it and the verdict follows.
function thinkPanel(t) {
  if (!t) return null;
  const { game, ply } = t, before = game.moves.slice(0, ply), b = startBoard();
  before.forEach((m, i) => play(b, m, i % 2 ? -1 : 1));
  const m = play(b.slice(), game.moves[ply], game.s), moves = squares(game.moves.slice(0, ply + 1)), mine = moves.pop(), name = numberedMove(bare(game.moves[ply]), ply);
  const ending = el('div', 'say ending'), box = panel('', 'Your longest think', [
    giant('In ' + game.speed + ', one move took you', minutes(t.seconds)),
    p('Against ' + rival(game) + ', ' + date(game) + '. What would you play here?'),
  ], board(before, game.s));
  box.classList.add('told', 'think');
  box.append(ending);
  ending.setAttribute('role', 'status');
  const strip = el('div', 'march', el('i')), note = p(), count = giant('Stockfish is checking your move', '0'), number = count.querySelector('h3');
  number.style.setProperty('--n', 9); // room for millions, so that the number does not shrink while it grows
  const wait = (positions, part, deeper) => { number.textContent = num(positions); strip.firstChild.style.width = 100 * part + '%'; note.textContent = !positions ? 'It is starting.' : deeper ? 'positions looked at. Now yours and the best three once more, deeper.' : 'positions looked at. First it ranks every possible move.'; };
  const tell = (intro, word, ...text) => { ending.replaceChildren(giant(intro, word), p(...text, ' ', link(game.url, 'The game'))); ending.removeAttribute('aria-busy'); };
  const looking = new Promise(done => { const eye = new IntersectionObserver(all => { if (all.some(x => x.isIntersecting)) { eye.disconnect(); done(); } }, { threshold: .6 }); eye.observe(box.querySelector('.board')); });
  const reveal = async (judged, ...what) => {
    await looking;
    await new Promise(done => setTimeout(done, 1500)); // a moment to take in the position
    box.querySelector('.board').replaceWith(board(game.moves.slice(0, ply + 1), game.s, [m.from, m.to]));
    tell(...what);
    ending.append(share(box, 'I thought for ' + minutes(t.seconds) + ' in ' + game.speed + ' and played ' + name + '.' + (judged ? ' Stockfish says: ' + what[1].toLowerCase() + '.' : '')));
  };
  wait(0, 0);
  ending.setAttribute('aria-busy', 'true');
  ending.append(count, strip, note);
  judge(moves, mine, wait).then(v => reveal(true, 'You played ' + name + '. It was', v.word,
    v.count === 1 ? 'There was no other legal move.' : v.place === 1 ? 'Stockfish agrees: number 1 of ' + v.count + ' possible moves.'
      : 'Number ' + v.place + ' of ' + v.count + ' possible moves. The best was ' + numberedMove(nameOf(b, v.best), ply) + '. ' + (v.from < .1 ? 'It would hardly have helped: your winning chances were ' + pct(v.from) + '.' : v.lost < 5 ? 'Yours was about as good.' : 'It took your winning chances from ' + pct(v.from) + ' to ' + pct(v.to) + '.')))
    .catch(err => { console.warn(err); reveal(false, 'You played', name, 'Stockfish could not be reached, so there is no verdict.'); });
  return box;
}

function homeworkPanel(h) {
  if (!h) return null;
  const { name, list } = h;
  return panel(name + ' gave me homework for ' + (state.year + 1) + '.', 'Homework for ' + (state.year + 1), [
    giant('Your teacher is', name),
    p((list.length === 1 ? 'A win' : many(list.length, 'win')) + ' by your opening twin that start' + (list.length === 1 ? 's' : '') + ' the way you play. Each board shows where your paths part.'),
  ], el('div', 'boards', ...list.map(w => el('figure', '', board(w.moves.slice(0, w.plies), w.s), el('figcaption', '', el('b', '', (w.s === 1 ? name + ' \u2013 ' + w.vs.split(',')[0] : w.vs.split(',')[0] + ' \u2013 ' + name) + (w.year ? ', ' + w.year : '')), el('span', '', 'The same as yours up to move ' + Math.ceil(w.plies / 2)),
    link('https://lichess.org/analysis/pgn/' + encodeURIComponent(numbered(w.moves.map(bare))).replace(/%20/g, '_') + (w.s === 1 ? '' : '?color=black') + '#' + w.plies, 'Play through it'))))));
}

// The last panel looks ahead.
function finalePanel(user, year, list) {
  const box = panel(list.length ? 'My plans for ' + (year + 1) + ': ' + list.map(([what]) => what.toLowerCase().replace('your', 'my')).join(', ') + '.' : 'My games wish me a happy ' + (year + 1) + '.', 'New Year resolutions', [giant(user + ', your games wish you a', 'Happy ' + (year + 1)), p(list.length ? 'And they ask for ' + (list.length === 1 ? 'one thing' : list.length === 2 ? 'two things' : 'three things') + '.' : '')],
    el('ol', 'plans', ...list.map(([what, why]) => el('li', '', el('b', '', what), el('span', '', why)))));
  box.classList.add('finale');
  box.append(snow(4 + innerWidth / 80));
  return box;
}

// In order down the page.
export const panels = f => [
  statsPanel(f.stats, f.year), ghostPanel(f.ghost), agePanel(f.age), breakingPanel(f.breaking), robberyPanel(f.odd, f.games), graveyardPanel(f.grave), nemesisPanel(f.grave), employeePanel(f.staff),
  thinkingPanel(f.thinking), thinkPanel(f.think), homeworkPanel(f.homework), finalePanel(f.user, f.year, f.plans),
].filter(Boolean);
