// Everything the page says about one person's year, as plain data. The server runs this and keeps the result.
// The browser runs it only when the server may not ask the site. It yields how far it is, from 0 to 1.
import { TRAITS, openingTwins, sharedLine, styleTwins } from './engine.js';
import { age, breaking, employee, ghost, graveyard, homework, longestThink, most, oldness, resolutions, robberies, stats, tally, thinking } from './ideas.js';
import { proper } from './sites.js';

const slim = g => g && { s: g.s, res: g.res, moves: g.moves, time: g.time, url: g.url, vs: g.vs, vsRating: g.vsRating, how: g.how, speed: g.speed, elo: g.elo }; // without the clocks
const person = ({ first, last, who }) => ({ first, last, who });

// The clock on a wall in that time zone, as a Date whose own hours read the same.
export function wall(tz) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }), seen = new Map();
  return time => {
    if (!seen.has(time)) { const p = Object.fromEntries(parts.formatToParts(time * 1000).map(x => [x.type, +x.value])); seen.set(time, new Date(p.year, p.month - 1, p.day, p.hour, p.minute)); }
    return seen.get(time);
  };
}

function runnersUp(rank, D) {
  const show = r => D.legends[r.i].last + ' ' + Math.round(100 * r.score), first = D.legends[rank[0].i];
  const other = rank.find(r => D.legends[r.i].today !== first.today);
  return 'Next: ' + rank.slice(1, 4).map(show).join(', ') + '.' + (rank.indexOf(other) < 4 ? '' : (first.today ? ' Closest legend: ' : ' Closest of today\u2019s stars: ') + show(other) + '.');
}

function openings(games, D, rank) {
  const lines = [1, -1].map(s => [s, sharedLine(games, D, rank[0].i, s)]).filter(x => x[1]);
  return { ...person(D.legends[rank[0].i]), score: rank[0].score, others: D.legends.length - 1, next: runnersUp(rank, D), lines: lines.map(([s, l]) => ({ s, moves: l.moves, name: l.name, you: l.you, legend: l.legend })) };
}

// The match compares the shape of two styles, not how strong they are. So each bar is that habit's part of its player's own style.
function style(games, D) {
  const { you, rank } = styleTwins(games, D), twin = D.legends[rank[0].i], mine = Math.hypot(...you.map(y => y.z)), theirs = Math.hypot(...twin.z);
  const shared = you.map((y, t) => ({ t, y, l: twin.z[t], both: y.z * twin.z[t] })).filter(h => h.both > 0 && Math.min(Math.abs(h.y.z), Math.abs(h.l)) > .35).sort((p, q) => q.both - p.both).slice(0, 5);
  const longest = Math.max(...shared.flatMap(h => [Math.abs(h.y.z) / mine, Math.abs(h.l) / theirs])), size = z => Math.abs(z) / longest;
  return { ...person(twin), score: rank[0].score, next: runnersUp(rank, D), habits: shared.map(({ t, y, l }) => {
    const [high, low, counted, print] = TRAITS[t];
    return { name: l > 0 ? high : low, counted, you: { size: size(y.z / mine), value: print(y.you), usual: print(y.peers) }, twin: { size: size(l / theirs), value: print(twin.raw[t]), usual: print(twin.era[t]) } };
  }) };
}

const numbers = s => s && { ...s, rating: s.rating && { ...s.rating, peak: slim(s.rating.peak) }, scalp: slim(s.scalp), winning: { n: s.winning.n, end: slim(s.winning.end) }, losing: { n: s.losing.n, end: slim(s.losing.end) },
  busiest: { n: s.busiest.length, day: slim(s.busiest[0]) }, pause: s.pause && { days: s.pause.days, from: slim(s.pause.from) }, longest: slim(s.longest) };

const footsteps = (f, D) => f && { game: slim(f.game), plies: f.plies, stars: [f.row.w, f.row.b].map(i => person(D.legends[i])), row: { res: f.row.res, year: f.row.year, moves: f.row.moves } };

function decades(games, D, year) {
  const rank = age(games, D);
  if (!rank) return null;
  const top = rank[0].i, from = parseInt(D.ages[top].last), E = { legends: D.ages, tree: D.ageTree, names: D.names };
  const why = most([1, -1].map(s => ({ s, ...sharedLine(games, E, top, s) })).filter(x => x.name && x.name !== 'Opening' && x.legend >= .03), x => x.you * x.legend);
  return { top, from, old: oldness(from, year), all: D.ages.map((a, i) => ({ last: a.last, score: rank.find(r => r.i === i).score })), why: why && { s: why.s, name: why.name, you: why.you, legend: why.legend } };
}

// The three biggest of each kind; the first is the one to show.
const three = list => [...list].sort((a, b) => b.behind - a.behind).slice(0, 3).map(x => ({ ...x, game: slim(x.game) }));

export function* recap(all, D, { user, site, year, tz }) {
  const games = proper(all), out = { user, site, year, tz, games: games.length };
  let done = 0;
  const step = () => ++done / 11;
  const rank = openingTwins(games, D);
  out.openings = openings(games, D, rank);
  yield step();
  out.style = style(games, D);
  yield step();
  out.stats = numbers(stats(all, wall(tz))); // this and the breaking point need every game, also the ones under ten moves
  yield step();
  out.ghost = footsteps(ghost(games, D), D);
  yield step();
  out.age = decades(games, D, year);
  yield step();
  out.breaking = breaking(all);
  yield step();
  const odd = robberies(games);
  out.odd = odd && { stolen: odd.stolen.length, given: odd.given.length, best: { stolen: three(odd.stolen), given: three(odd.given) }, usual: { stolen: D.normal.stolen, given: D.normal.given } };
  yield step();
  const t = tally(games), grave = graveyard(t, D.normal), staff = employee(t, D.normal);
  out.grave = grave && { ...grave, counts: t.square, against: t.square.map((n, q) => n / (D.normal.deathSquares[q] * t.deaths) || 0) };
  out.staff = staff;
  yield step();
  out.thinking = thinking(games);
  yield step();
  const slow = longestThink(games);
  out.think = slow && { ...slow, game: slim(slow.game) };
  yield step();
  const lessons = homework(games, D.wins[rank[0].i]);
  out.homework = lessons && { name: D.legends[rank[0].i].last, list: lessons };
  yield step();
  out.plans = resolutions({ year, games: games.length, normal: D.normal, tilt: out.breaking, odd, t, grave, staff, decade: out.age?.from });
  return out;
}
