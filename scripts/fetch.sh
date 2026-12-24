#!/bin/sh
# Real games, about 200 MB, from public GitHub mirrors:
#   PGN Mentor (legends), The Week in Chess (elite games 2021-26), Lichess opening names, 20k ordinary Lichess games for testing.
set -e
cd "$(dirname "$0")/.."
mkdir -p raw && cd raw
if [ ! -d ChessData ]; then
  git clone --depth 1 --filter=blob:none --no-checkout https://github.com/rozim/ChessData
  cd ChessData
  git sparse-checkout init --no-cone
  {
    for p in Morphy Steinitz Lasker Capablanca Alekhine Nimzowitsch Botvinnik Smyslov Bronstein Tal Petrosian Spassky Fischer Larsen \
             Korchnoi Karpov Kasparov PolgarJ Short Shirov Ivanchuk Morozevich Topalov Kramnik Anand Hou Aronian Carlsen Nakamura \
             Caruana Giri So Ding Nepomniachtchi VachierLagrave Mamedyarov Rapport Firouzja Wei Duda; do echo "PgnMentor/$p.pgn"; done
    for i in 1 2 3 4 5; do echo "Twic/mega2600_part_0$i.pgn"; done
  } > .git/info/sparse-checkout
  git checkout
  cd ..
fi
[ -d chess-openings ] || git clone --depth 1 https://github.com/lichess-org/chess-openings
[ -d ordinary ] || git clone --depth 1 https://github.com/cbarger233/Chess-Game-Analysis ordinary
