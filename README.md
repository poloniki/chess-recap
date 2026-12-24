# Your year in chess

**Try it: https://mychessyear.vercel.app**

A New Year recap for chess players that says something surprising instead of counting games. Type a Chess.com or Lichess nickname and see:

- which of 48 legends and current stars you played like this year, in openings and in style
- the famous game whose path you walked without knowing it, and how yours ended
- your chess age, your breaking point, your cursed square and your nemesis
- the games you stole and the games you gave away, replayed
- your longest think, judged by Stockfish
- three New Year resolutions taken from your own games

Every section can be shared as a picture.

## How it works

A small Next.js site. Every player has an address, like `/lichess/somebody` or `/chesscom/somebody`. On the first visit the server reads the public games of the year, one request at a time, works out the recap and keeps it for 30 days. Everybody after that gets it at once. When the server is told to slow down, your browser does the same work itself, with its own limit.

The server keeps only the finished recap, not your games.

The 48 were measured on 80,000 real games. The same code measures them and you: openings by how much the first 8 moves overlap, style by 14 habits compared with players of the same rating or the same era.

## Dear Chess.com

If the page says "Too many requests", your limit was reached. If you work there and like this, please [allow us more requests](https://github.com/poloniki/chess-recap/issues).

## Run it

```
npm install
npm run data     # once: fetches about 200 MB of games
npm run build
npm start        # -> http://localhost:3000
npm test
npm run page     # tests the page in your Chrome
```

Needs Node 22.12+ and git, and Google Chrome for `npm run page`.

## Thanks

Games: [PGN Mentor](https://www.pgnmentor.com) and [The Week in Chess](https://theweekinchess.com). Opening names: [Lichess](https://github.com/lichess-org/chess-openings). Pieces: Colin M.L. Burnett, BSD licence. Engine: [Stockfish](https://stockfishchess.org), fetched from unpkg.com.

Not affiliated with Chess.com or Lichess.
