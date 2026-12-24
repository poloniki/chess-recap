// Opens the built page in your Chrome with Chess.com played by a stub (real games of one player, slow answers, some refused). Screenshots go to test/shots.
// The clock is set to January 2027, when 2026 is still the year to recap.
//   node test/page.js Tal
const fs = require('fs'), path = require('path'), { chromium } = require('playwright-core'), { json } = require('../scripts/build.js');
const who = process.argv[2] || 'Tal', shots = path.join(__dirname, 'shots'), player = json('legends.json').find(p => p.id === who);
const sample = p => p.games.filter((_, i) => i % Math.ceil(p.games.length / 500) === 0), games = sample(player), CORS = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };

const asChessCom = name => (g, i) => {
  const me = { username: name, rating: 2000 + i % 40, result: g.res === 1 ? 'win' : g.res ? 'agreed' : 'resigned' }, other = { username: 'Rival' + i % 50, rating: 2000, result: g.res === 0 ? 'win' : g.res === 1 ? 'resigned' : 'agreed' };
  const left = [600, 600], clock = j => { // one long think around move 11, longer in the games this player lost
    left[j % 2] = Math.max(1, left[j % 2] - (j >> 1 !== 10 ? 1 + j % 3 : (j % 2 ? -1 : 1) === g.s ? 10 + i % 40 + (g.res === 0 ? 25 : 0) : 10 + i % 53));
    return '0:' + String(left[j % 2] / 60 | 0).padStart(2, '0') + ':' + String(left[j % 2] % 60).padStart(2, '0');
  };
  const pgn = '[Event "Live Chess"]\n[Site "Chess.com"]\n\n' + g.moves.map((m, j) => (j / 2 | 0) + 1 + (j % 2 ? '... ' : '. ') + m + ' {[%clk ' + clock(j) + ']}').join(' ') + ' 1-0\n';
  return { rules: 'chess', time_class: 'rapid', time_control: '600', end_time: Date.UTC(2026, i % 12, 1 + i / 60, 12) / 1000 + (i / 12 | 0) % 5 * 600, // sittings of five games
    rated: true, url: 'https://www.chess.com/game/live/' + i, pgn, white: g.s === 1 ? me : other, black: g.s === 1 ? other : me };
};

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
  await Promise.all([['desktop', 1280, 860], ['phone', 360, 800]].map(async ([name, width, height]) => {
    const context = await browser.newContext({ viewport: { width, height }, ...(name === 'phone' ? { isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : { permissions: ['clipboard-read', 'clipboard-write'] }) }), page = await context.newPage(), errors = [];
    await page.addInitScript(phone => { if (phone) { window.sent = []; navigator.canShare = () => true; navigator.share = async x => { window.sent.push(x); }; } }, name === 'phone'); // stands in for the phone's share menu
    let calls = 0, told = 0;
    page.on('pageerror', e => errors.push(String(e)));
    await page.route(/api\.chess\.com/, async r => {
      const url = r.request().url();
      if (url.includes('nobody')) return r.fulfill({ status: 404, headers: CORS, body: '{}' });
      if (url.includes('busy') && !told++) return r.fulfill({ status: 429, headers: { ...CORS, 'retry-after': '3', 'access-control-expose-headers': 'retry-after' }, body: '{}' });
      if (url.includes('blocked') || ++calls % 5 === 0) return r.abort(); // Chess.com really does drop some answers
      await new Promise(go => setTimeout(go, 150));
      if (url.endsWith('/archives')) return r.fulfill({ headers: CORS, body: JSON.stringify({ archives: Array.from({ length: 12 }, (_, m) => url.replace('archives', '2026/' + String(m + 1).padStart(2, '0'))) }) });
      return r.fulfill({ headers: CORS, body: JSON.stringify({ games: games.map(asChessCom('TestUser')).filter((_, i) => i % 12 === url.slice(-2) - 1) }) });
    });
    await page.clock.setFixedTime(new Date(2027, 0, 5));
    await page.goto('file://' + path.join(__dirname, '../dist/chess-twin.html'));
    if (!/Your 2026 in chess/i.test(await page.innerText('h1'))) throw Error('wrong year: ' + await page.innerText('h1'));
    await page.screenshot({ path: path.join(shots, name + '-1-start.png') });
    // The nickname is the biggest thing to act on, and the cursor is already in it. Lichess can be picked with a click on its name.
    const box = await page.locator('#user').boundingBox();
    if (box.height < 80 || box.width < 300 || await page.evaluate('document.activeElement.id') !== 'user') throw Error('the nickname is easy to miss: ' + JSON.stringify(box));
    await page.check('[value=Lichess]', { timeout: 3000 }); if (await page.evaluate("document.getElementById('form').elements.site.value") !== 'Lichess') throw Error('Lichess cannot be picked');
    await page.check('[value="Chess.com"]', { timeout: 3000 });
    await page.fill('#user', 'TestUser'); await page.click('#go');
    await page.waitForTimeout(1200);
    if (!await page.isVisible('#bar')) throw Error('no loading state');
    await page.screenshot({ path: path.join(shots, name + '-2-loading.png') });
    await page.waitForSelector('.boards');
    await page.screenshot({ path: path.join(shots, name + '-3-result.png'), fullPage: true });
    const found = await page.locator('#more > *').count();
    if (found !== 12) throw Error('expected 11 ideas and the last panel, got ' + found + ': ' + (await page.locator('#more > * .first').allInnerTexts()).join(' / '));
    console.log(name + ': ' + (await page.locator('#more .panel').evaluateAll(all => all.map(x => x.querySelector('h2').innerText + ': ' + x.querySelector('h3').innerText))).join(' / '));
    if (await page.locator('.staff b').count() !== 21) throw Error('a piece has no number'); // 5 that take, 16 that work
    // The famous game and the robberies play themselves once their board is on screen, one at a time, and stop on request.
    for (const i of [0, 1]) {
      const box = page.locator('.replay').nth(i), said = () => box.locator('.under p').innerText(), at = async () => +/move (\d+)/i.exec(await said())[1];
      await box.locator('.stage').scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
      const a = [await said(), await box.locator('button').innerText()], before = await at(); await page.waitForTimeout(1500); const after = await at(), sound = await page.evaluate('ear?.state');
      if (!/stop/i.test(a[1]) || before === after || sound !== 'running') throw Error('the game does not play: ' + a + ', move ' + before + ' and ' + after + ', sound ' + sound);
      await page.screenshot({ path: path.join(shots, name + '-replay-' + (i + 1) + '.png') });
      await box.locator('button').click();
      if (!/play again/i.test(await box.locator('button').innerText())) throw Error('the game does not stop');
      console.log(name + ': replay ' + (i + 1) + ', ' + a[0] + ' > move ' + after + ' > ' + await said());
    }

    const letters = await page.locator('.board .files').evaluateAll(all => [...new Set(all.map(x => x.textContent))].sort().join());
    if (letters !== 'abcdefgh,hgfedcba') throw Error('notation: ' + letters);
    await page.locator('.think .board').scrollIntoViewIfNeeded(); // the verdict waits until you look; Stockfish comes from unpkg.com, so this needs a connection
    await page.waitForFunction("!document.querySelector('.think .ending').ariaBusy", null, { timeout: 30000 });
    const ending = (await page.innerText('.think .ending')).replace(/\s*\n+\s*/g, ' | ');
    console.log(name + ': ' + ending);
    if (!/possible moves|no other legal/.test(ending)) throw Error('no verdict on the longest think');
    await page.locator('.think').screenshot({ path: path.join(shots, name + '-5-think.png') });
    await page.locator('.finale').screenshot({ path: path.join(shots, name + '-6-finale.png') });
    // Every section can be shared: a real picture and a line about you. The computer copies the picture, the phone hands it to its own menu.
    const buttons = await page.locator('.share button').count(), posts = [];
    if (buttons !== 14) throw Error('expected 14 sections to share, got ' + buttons);
    for (let i = 0; i < buttons; i++) {
      const row = page.locator('.share').nth(i);
      await row.locator('button').click();
      if (name === 'phone') await page.waitForFunction(n => window.sent.length > n, i); else await row.locator('p').waitFor();
      const [text, said, bytes] = await row.evaluate(async (row, i) => {
        const file = window.sent ? window.sent[i].files[0] : await (await fetch(row.querySelector('[download]').href)).blob(), size = await createImageBitmap(file);
        if (size.width !== 1080 || size.height < 1350) throw Error('picture of ' + size.width + ' by ' + size.height);
        return [window.sent ? window.sent[i].text : decodeURIComponent(row.querySelector('a').href.split('text=')[1]), row.innerText, [...new Uint8Array(await file.arrayBuffer())]];
      }, i);
      if (name === 'desktop' && !/copied/.test(said)) throw Error('picture not copied: ' + said);
      if (!/^(I|My|In|If|This year I|\S+ gave me) .*[.?] My 2026 in chess\.$/.test(text) || /undefined|NaN|\byou\b.*\byour\b/.test(text)) throw Error('odd text: ' + text);
      fs.writeFileSync(path.join(shots, name + '-share-' + String(i + 1).padStart(2, '0') + '.png'), Buffer.from(bytes));
      posts.push(text);
    }
    if (name === 'desktop') console.log(posts.join('\n'), '\nclipboard:', await page.evaluate(async () => (await navigator.clipboard.read())[0].types.join()));
    const wide = await page.evaluate('document.documentElement.scrollWidth - innerWidth');
    console.log(name + ': ' + await page.innerText('#status') + ' Twins: ' + (await page.locator('main h3').allInnerTexts()).join(' and '));
    // The same nickname again: nothing is fetched within ten minutes, and an hour later only what can have changed.
    const again = async () => { const before = calls; await page.click('#go'); await page.waitForFunction("!document.getElementById('go').disabled && document.querySelectorAll('#more .panel').length === 12"); return calls - before; }, soon = await again();
    await page.clock.setFixedTime(new Date(2027, 0, 5, 1));
    const later = await again();
    console.log(name + ': ' + calls + ' requests in all, ' + soon + ' when asked again, ' + later + ' an hour later. ' + (await page.innerText('.told .ending')).replace(/\s*\n+\s*/g, ' | '));
    if (soon || later > 2) throw Error('the games were fetched again');
    // Told to slow down: it asks nicely, counts the seconds and goes on by itself.
    await page.fill('#user', 'busy'); await page.click('#go'); await page.waitForFunction("/Too many requests/i.test(document.getElementById('openings').innerText)", null, { timeout: 5000 });
    const plea = await page.innerText('#status'), wait = await page.innerText('#style'); await page.screenshot({ path: path.join(shots, name + '-9-busy.png') });
    if (!/^Dear Chess\.com.*allow us more requests/.test(plea) || !/0:0[123]/.test(wait) || !await page.getAttribute('#status a', 'href')) throw Error('no plea: ' + plea + ' / ' + wait);
    await page.waitForFunction("!document.getElementById('go').disabled", null, { timeout: 60000 });
    console.log(name + ': ' + wait.replace(/\s+/g, ' ') + ' > ' + await page.innerText('#status'));
    if (/too many/i.test(await page.innerText('#openings'))) throw Error('it did not go on after the break');
    await page.reload();
    for (const user of ['blocked', 'nobody']) { // in this order: once a site has answered, no answer means a longer wait
      await page.fill('#user', user); await page.click('#go'); await page.waitForFunction("!document.getElementById('go').disabled", null, { timeout: 60000 });
      console.log('  ' + user + ': ' + await page.innerText('#status'));
    }
    if (errors.length || wide > 0) throw Error(errors.join('\n') || 'page is ' + wide + 'px too wide');
  }));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
