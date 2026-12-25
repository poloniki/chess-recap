// Starts the built site and opens it in your Chrome, with Chess.com played by a stub (test/stub.js): slow answers, some refused. Screenshots go to test/shots.
// The browser's clock is set to January 2027, when 2026 is still the year to recap.
//   npm run build && node test/page.js Tal
const fs = require('fs'), path = require('path'), { spawn } = require('child_process'), { chromium } = require('playwright-core');
process.env.WHO = process.argv[2] || 'Tal';
const { answer } = require('./stub.js'), shots = path.join(__dirname, 'shots'), CORS = { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, SITE = 'http://localhost:3123';

const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', '3123'], { cwd: path.join(__dirname, '..'), env: { ...process.env, STUB: '1', NODE_OPTIONS: '--require ' + path.join(__dirname, 'stub.js') }, stdio: ['ignore', 'pipe', 'pipe'] });
const log = [];
for (const out of [server.stdout, server.stderr]) out.on('data', x => log.push(String(x)));
process.on('exit', () => server.kill());

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  for (let i = 0; !await fetch(SITE).then(r => r.ok, () => false); i++) { if (i > 50) throw Error('the site did not start: ' + log.join('')); await new Promise(go => setTimeout(go, 200)); }
  // A tab from an older version is told to do the work itself: it cannot draw what this version finds.
  const old = await fetch(SITE + '/api/recap/chesscom/Tal?build=old').then(r => r.text()); if (old.trim() !== '{"alone":true}') throw Error('an old tab gets the new recap: ' + old.slice(0, 80));
  const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
  await Promise.all([['desktop', 1280, 860], ['phone', 360, 800]].map(async ([name, width, height]) => {
    const context = await browser.newContext({ viewport: { width, height }, ...(name === 'phone' ? { isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : { permissions: ['clipboard-read', 'clipboard-write'] }) }), page = await context.newPage(), errors = [];
    await page.addInitScript(phone => { if (phone) { window.sent = []; navigator.canShare = () => true; navigator.share = async x => { window.sent.push(x); }; } window.AudioContext = class extends AudioContext { constructor() { super(); window.ear = this; } }; }, name === 'phone'); // stands in for the phone's share menu
    let calls = 0, told = 0, asked = 0;
    page.on('request', r => { asked += r.url().includes('/api/recap/'); });
    page.on('pageerror', e => errors.push(String(e)));
    await page.route(/api\.chess\.com/, async r => {
      const url = r.request().url();
      if (url.includes('nobody')) return r.fulfill({ status: 404, headers: CORS, body: '{}' });
      if (url.includes('busy') && !told++) return r.fulfill({ status: 429, headers: { ...CORS, 'retry-after': '3', 'access-control-expose-headers': 'retry-after' }, body: '{}' });
      if (url.includes('blocked') || ++calls % 5 === 0) return r.abort(); // Chess.com really does drop some answers
      await new Promise(go => setTimeout(go, 150));
      return r.fulfill({ headers: CORS, body: JSON.stringify(answer(url)) });
    });
    await page.clock.setFixedTime(new Date(2027, 0, 5));
    await page.goto(SITE);
    if (!/Your 2026 in chess/i.test(await page.innerText('h1'))) throw Error('wrong year: ' + await page.innerText('h1'));
    await page.screenshot({ path: path.join(shots, name + '-1-start.png') });
    // The nickname is the biggest thing to act on, and the cursor is already in it. Lichess can be picked with a click on its name.
    const box = await page.locator('#user').boundingBox();
    if (box.height < 80 || box.width < 300 || await page.evaluate('document.activeElement.id') !== 'user') throw Error('the nickname is easy to miss: ' + JSON.stringify(box));
    await page.check('[value=Lichess]', { timeout: 3000 }); if (await page.evaluate("document.getElementById('form').elements.site.value") !== 'Lichess') throw Error('Lichess cannot be picked');
    await page.check('[value="Chess.com"]', { timeout: 3000 });
    const user = 'Test' + name, home = SITE + '/chesscom/' + user, sections = () => page.evaluate(() => { const copy = document.body.cloneNode(true); copy.querySelectorAll('.think .ending,.under,.share,script,style,#lights,.snow,form,footer').forEach(x => x.remove()); return copy.textContent; });
    await page.fill('#user', user); await page.click('#go');
    await page.waitForTimeout(1200);
    if (!await page.isVisible('#bar')) throw Error('no loading state');
    await page.screenshot({ path: path.join(shots, name + '-2-loading.png') });
    await page.waitForSelector('.boards');
    await page.screenshot({ path: path.join(shots, name + '-3-result.png'), fullPage: true });
    if (page.url() !== home || calls) throw Error('the server did not do it: ' + page.url() + ', ' + calls + ' requests by the browser');
    const first = await sections();
    const found = await page.locator('#more > *').count();
    if (found !== 12) throw Error('expected 11 ideas and the last panel, got ' + found + ': ' + (await page.locator('#more > * .first').allInnerTexts()).join(' / '));
    console.log(name + ': ' + (await page.locator('#more .panel').evaluateAll(all => all.map(x => x.querySelector('h2').innerText + ': ' + x.querySelector('h3').innerText))).join(' / '));
    if (await page.locator('.staff b').count() !== 21) throw Error('a piece has no number'); // 5 that take, 16 that work
    // Taken out on request: how you win, White and Black, streaks.
    const tiles = await page.locator('.numbers > div > span').allInnerTexts(); if (tiles.length < 5 || tiles.some(t => /^wins |^with white|in a row/i.test(t))) throw Error('wrong numbers: ' + tiles);
    {
      // The famous game plays itself once its board is on screen, and stops on request.
      const film = page.locator('.replay').nth(0), said = box => box.locator('.under p').innerText(), at = async box => +/move (\d+)/i.exec(await said(box))[1];
      await film.locator('.stage').scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
      const a = [await said(film), await film.locator('button').innerText()], before = await at(film); await page.waitForTimeout(1500); const after = await at(film), sound = await page.evaluate('window.ear?.state');
      if (!/stop/i.test(a[1]) || before === after || sound !== 'running') throw Error('the game does not play: ' + a + ', move ' + before + ' and ' + after + ', sound ' + sound);
      await page.screenshot({ path: path.join(shots, name + '-replay-1.png') });
      await film.locator('button').click();
      if (!/play again/i.test(await film.locator('button').innerText())) throw Error('the game does not stop');
      // The stolen games stand still until you use the arrows: one move a click, more when held, the keys too.
      const heist = page.locator('.replay').nth(1), back = heist.getByLabel('One move back'), on = heist.getByLabel('One move on'), position = () => heist.locator('.board').getAttribute('aria-label'), plies = async () => (await position()).split(' ').slice(3).length;
      await heist.locator('.steps').scrollIntoViewIfNeeded(); const start = await plies(), opening = await said(heist); await page.waitForTimeout(1500);
      if (await plies() !== start) throw Error('the stolen game plays by itself');
      await page.screenshot({ path: path.join(shots, name + '-replay-2.png') });
      await on.click(); await on.click(); await back.click(); const clicked = await plies() - start; await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); const keyed = await plies() - start;
      await back.hover(); await page.mouse.down(); await page.waitForTimeout(1100); await page.mouse.up(); const held = await plies() - start; await page.waitForTimeout(400);
      if (clicked !== 1 || keyed !== -1 || held > -4 || await plies() - start !== held) throw Error('the arrows are wrong: ' + [clicked, keyed, held, await plies() - start]);
      await page.evaluate(() => { const b = document.querySelector('.steps button'); for (let i = 0; i < 400; i++) b.click(); });
      if (await plies() || await back.getAttribute('aria-disabled') !== 'true') throw Error('it does not stop at the first move');
      await heist.getByText('Next game').click(); const second = await said(heist); if (!/^2 of /.test(second)) throw Error('no next game: ' + second);
      console.log(name + ': ' + opening + ' > ' + clicked + ', ' + keyed + ', ' + held + ' > ' + second);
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
      if (!/^(I|My|In|If|This year I|\S+ gave me) .*[.?] My 2026 in chess: \S+$/.test(text) || !text.endsWith(': ' + home) || /undefined|NaN|\byou\b.*\byour\b/.test(text)) throw Error('odd text: ' + text);
      fs.writeFileSync(path.join(shots, name + '-share-' + String(i + 1).padStart(2, '0') + '.png'), Buffer.from(bytes));
      posts.push(text);
    }
    if (name === 'desktop') console.log(posts.join('\n'), '\nclipboard:', await page.evaluate(async () => (await navigator.clipboard.read())[0].types.join()));
    const wide = await page.evaluate('document.documentElement.scrollWidth - innerWidth');
    console.log(name + ': ' + await page.innerText('#status') + ' Twins: ' + (await page.locator('main h3').allInnerTexts()).join(' and '));
    // Everybody after that gets the saved recap with the page itself, headline, link preview and all.
    const before = asked, html = await (await fetch(home)).text(), twin = await page.locator('#openings h3').innerText();
    await page.goto(home); await page.waitForSelector('#more .panel');
    if (asked !== before || await sections() !== first) throw Error('the saved recap is not the same, or was made again');
    if (!html.toLowerCase().includes('>' + twin.toLowerCase() + '</h3>') || !html.includes('content="' + user + '\u2019s 2026 in chess"') || !/og:description" content="Openings like /.test(html)) throw Error('the page comes without its results');
    const card = await fetch(/og:image" content="([^"]+)/.exec(html)[1].replace(/^https?:\/\/[^/]+/, SITE).replaceAll('&amp;', '&')); fs.writeFileSync(path.join(shots, name + '-link.png'), Buffer.from(await card.arrayBuffer()));
    if (!card.ok) throw Error('no picture for links: ' + card.status);
    // When the server may not ask, the browser does it all itself and finds the same.
    const own = 'Alone' + name; await page.fill('#user', own); await page.click('#go'); await page.waitForFunction("!document.getElementById('go').disabled", null, { timeout: 60000 });
    if (!calls || (await sections()).replaceAll(own, user) !== first) throw Error('the browser found something else than the server, with ' + calls + ' requests');
    if (/found":\{/.test(await (await fetch(SITE + '/chesscom/' + own)).text())) throw Error('a result nobody checked was saved');
    console.log(name + ': saved page and browser on its own say the same as the server');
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
    await page.goBack(); await page.waitForFunction(own => document.getElementById('user')?.value === own, own); // the back button leads to the one before
    await page.goto(SITE);
    for (const user of ['blocked', 'nobody']) { // in this order: once a site has answered, no answer means a longer wait
      await page.fill('#user', user); await page.click('#go'); await page.waitForFunction("!document.getElementById('go').disabled", null, { timeout: 60000 });
      console.log('  ' + user + ': ' + await page.innerText('#status'));
    }
    if (errors.length || wide > 0) throw Error(errors.join('\n') || 'page is ' + wide + 'px too wide');
  }));
  await browser.close();
  process.exit(0);
})().catch(e => { console.error(e, log.join('').slice(-1500)); process.exit(1); });
