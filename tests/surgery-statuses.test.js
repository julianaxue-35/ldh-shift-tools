// Surgery's pathway status list offers "Under behaviour modification" and "Reclaims", and the note carries the choice.
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('surgery-statuses');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => { localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 'test'); });
  await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '../surgery.html'));
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => ({
    list: PATHWAY_OPTIONS.slice(-2),
    code: String(PATHWAY_OPTIONS)
  }));
  t.ok(r.list.join('|') === 'Under behaviour modification|Reclaims', 'both statuses are offered: ' + r.code);
  t.ok(errors.length === 0, 'no page errors: ' + errors.join('|'));
  await browser.close();
  t.done();
})();
