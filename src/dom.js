// Small things both the page and its sections are made of.
import { play, startBoard } from './core.js';

export const state = {}; // year, player and tz: whose year this is, and in which time zone the hours are
export const $ = id => document.getElementById(id), el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };

export const glyph = (piece, outline) => String.fromCharCode((outline ? 0x265a : 0x2660) - piece) + '\uFE0E';
export function snow(flakes) {
  const box = el('div', 'snow'), any = (a, b) => a + Math.random() * (b - a);
  box.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < flakes; i++) {
    const flake = el('i', '', glyph(1 + i % 6)), time = any(9, 20);
    for (const [k, v] of Object.entries({ x: 100 * (i + Math.random()) / flakes + '%', size: any(16, 44) + 'px', time: time + 's', wait: -any(0, time) + 's', turn: any(-200, 200) + 'deg', rest: any(0, 95) + '%' })) flake.style.setProperty('--' + k, v);
    box.append(flake);
  }
  return box;
}

export const numbered = moves => moves.map((m, i) => (i % 2 ? '' : i / 2 + 1 + '.') + m).join(' ');
export const title = (intro, l) => {
  const big = el('h3', '', l.last);
  big.style.setProperty('--n', l.last.length);
  return el('div', '', el('p', 'first', intro + ' ' + l.first), big);
};

// 1 to 8 and a to h around the board, from your side.
export const notation = s => [['ranks', '87654321'], ['files', 'abcdefgh']].map(([cls, all]) => el('small', cls, ...(s === 1 ? [...all] : [...all].reverse()).map(x => el('span', '', x))));

// marks: the squares of your move, in red.
export function board(moves, s, marks = []) {
  const b = startBoard(), box = el('div', 'board');
  moves.forEach((m, i) => play(b, m, i % 2 ? -1 : 1));
  for (let i = 0; i < 64; i++) {
    const q = s === 1 ? i ^ 56 : i ^ 7, p = b[q], cell = el('i', ((q >> 3) + q) % 2 ? '' : 'dark');
    if (marks.includes(q)) cell.classList.add('mark');
    if (p) cell.append(el('b', (p > 0 ? 'w' : 'b') + ' PNBRQK'[Math.abs(p)]));
    box.append(cell);
  }
  box.append(...notation(s));
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', 'Position after ' + numbered(moves));
  return box;
}
