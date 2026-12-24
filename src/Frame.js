'use client';
import { useEffect } from 'react';
import games from '../data/count.json';
import { start } from './page.js';

// The headline of a twin, the same as page.js draws it, so that a saved recap is on screen before any script runs.
const Twin = ({ name, intro, twin }) => <><h2>{name}</h2><div><p className="first">{intro} {twin.first}</p><h3 style={{ '--n': twin.last.length }}>{twin.last}</h3></div></>;

// The frame of the page. It never renders again: page.js fills it.
export default function Frame(props) {
  const { year, site = 'Chess.com', user, found } = props;
  useEffect(() => start(props), []);
  const half = digits => <div className={user ? undefined : 'idle'} aria-hidden="true">{user ? '' : digits}</div>;
  return <>
    <form id="form">
      <div className="head"><p className="first" id="when">New Year recap</p><h1>Your <span className="now">{year}</span> in chess</h1></div>
      <div className="ask">
        <div className="sites" role="radiogroup" aria-label="Where do you play?">
          {['Chess.com', 'Lichess'].map(x => <label key={x}><input type="radio" name="site" value={x} defaultChecked={x === site} /><span>{x}</span></label>)}
        </div>
        <input id="user" placeholder="Your nickname" aria-label="Your nickname" autoComplete="off" autoCapitalize="off" spellCheck="false" required defaultValue={user} autoFocus={!user} />
        <button id="go">Show my year</button>
      </div>
      <p id="status" role="status">What a year of your games says about you, measured against {games.toLocaleString('en')} real games by 48 legends and current stars.</p>
    </form>
    <div id="lights" aria-hidden="true" />
    <div id="bar" hidden><i /></div>
    <main>
      <section id="openings">{found ? <Twin name="Your opening twin" intro="This year you played the openings like" twin={found.openings} /> : half(String(year).slice(0, 2))}</section>
      <section id="style">{found ? <Twin name="Your style twin" intro="This year you played in the style of" twin={found.style} /> : half(String(year).slice(2))}</section>
    </main>
    <div id="more" />
    <footer><p>Openings: how much your first 8 moves overlap with each player’s. Style: 14 habits counted in every game, yours against players of your rating, theirs against rivals of their time. Openings are the firmer match: tested on 12 stars’ online games from 2026, which it had not seen, openings put the right player first 9 times and in the top five 11 times. Style did so 2 and 6 times. “Usual” means 326 ordinary Lichess players. Games: PGN Mentor and The Week in Chess. Opening names: Lichess. Chess pieces: Colin M.L. Burnett. Your longest think is judged by Stockfish, which your browser fetches from unpkg.com. We read only your public games, and keep the finished recap for 30 days so that its address opens at once. Not affiliated with either site. <a href="https://github.com/poloniki/chess-recap">Code on GitHub</a>.</p></footer>
  </>;
}
