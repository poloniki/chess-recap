// The picture that networks show under a link: red on top, then the white and the black half, like the page.
import { readFile } from 'node:fs/promises';
import { ImageResponse } from 'next/og';

export const size = { width: 1200, height: 630 };

// `halves`: [small line, giant word] for the left and the right half.
export async function card(title, halves) {
  const font = await readFile('src/league-gothic.ttf'), fit = (text, most, width) => Math.min(most, width / (text.length * .4)); // a letter is about .4 of its height wide
  return new ImageResponse(<div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', fontFamily: 'League', textTransform: 'uppercase', lineHeight: 1 }}>
    <div style={{ display: 'flex', background: '#e2533d', color: '#211c1b', padding: '34px 50px 26px', fontSize: fit(title, 110, 1100) }}>{title}</div>
    <div style={{ display: 'flex', flex: 1 }}>
      {halves.map(([line, word], i) => <div key={i} style={{ width: 600, display: 'flex', flexDirection: 'column', justifyContent: line ? 'flex-start' : 'center', alignItems: line ? 'flex-start' : i ? 'flex-start' : 'flex-end', padding: line ? '84px 50px 0' : '0 6px', background: i ? '#211c1b' : '#fdf9f4', color: i ? '#fdf9f4' : '#211c1b' }}>
        {line && <div style={{ fontSize: 46, marginBottom: 14 }}>{line}</div>}
        <div style={{ fontSize: line ? fit(word, 220, 500) : 470 }}>{word}</div>
      </div>)}
    </div>
  </div>, { ...size, fonts: [{ name: 'League', data: font }], headers: { 'cache-control': 'public, max-age=0, s-maxage=600' } }); // short: the picture changes once the recap is there
}
