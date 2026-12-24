// dist/card.png: the picture that networks show under a link to the page. Run it after a build when the year or the look changes.
const path = require('path'), { chromium } = require('playwright-core'), dist = f => path.join(__dirname, '../dist', f);
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' }), page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto('file://' + dist('chess-twin.html'));
  await page.addStyleTag({ content: '.ask,#status,#when,footer{display:none!important}body:has(.idle) #form{padding:26px 56px 22px}h1{font-size:104px}.idle{font-size:400px}section{padding-top:10px;padding-bottom:10px}' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
  await page.screenshot({ path: dist('card.png') });
  await browser.close();
})();
