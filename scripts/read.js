// Reading the raw PGN files.
const fs = require('fs'), path = require('path'), { parsePgn } = require('../src/core.js');
const RAW = path.join(__dirname, '../raw/ChessData/'), RESULT = { '1-0': 1, '0-1': -1, '1/2-1/2': 0 };

exports.data = f => path.join(__dirname, '../data', f);
exports.careers = file => parsePgn(fs.readFileSync(RAW + 'PgnMentor/' + file + '.pgn', 'latin1'));
exports.careerFiles = () => fs.readdirSync(RAW + 'PgnMentor').filter(f => f.endsWith('.pgn')).map(f => f.slice(0, -4));

// Elite games from 2021 on, one at a time (the files are big).
exports.recent = function* () {
  for (let i = 1; i <= 5; i++) for (const text of fs.readFileSync(RAW + 'Twic/mega2600_part_0' + i + '.pgn', 'latin1').split(/(?=\[Event )/)) {
    if (+(/\[Date "(\d{4})/.exec(text) || [])[1] >= 2021) yield* parsePgn(text);
  }
};

exports.result = g => RESULT[(g.tag.Result || '').trim()]; // 1 White won, -1 Black won, 0 draw
exports.year = date => +(date || '').slice(0, 4) || null;
exports.online = tag => (tag.Date || '') >= '2016' && /chess\.com|lichess|chess24|\bINT\b/i.test(tag.Site || '');
