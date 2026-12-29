// Surgery "Mark next": one spey and one castrate can be marked at once (two vets); within a kind the mark moves.
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('surgery-mark-next');
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext();
  await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await ctx.addInitScript(() => { localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 'test'); });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
  await page.goto('file://' + path.resolve(__dirname, '../surgery.html')); await page.waitForTimeout(500);
  // fictional animals: speys and castrates across cats and dogs
  await page.evaluate(() => {
    const m = document.getElementById('startShiftModal'); if (m) m.remove();
    for (const [id, species, surgType] of [['1000001', 'cat', 'spey'], ['1000002', 'cat', 'castrate'], ['ABC123', 'dog', 'spey'], ['ABD124', 'dog', 'castrate']])
      state.animals.push(normalizeAnimal({ id: 'i' + id, animalId: id, species, surgType }));
    saveShift(); renderShiftList();
  });
  const tap = id => page.evaluate(i => document.querySelector('[data-nextup="i' + i + '"]').click(), id);
  const marked = () => page.evaluate(() => state.animals.filter(a => a.nextUp).map(a => a.animalId).sort().join());
  await tap('1000001'); await tap('1000002');
  t.ok(await marked() === '1000001,1000002', 'a spey and a castrate are both marked: ' + await marked());
  await tap('ABC123');
  t.ok(await marked() === '1000002,ABC123', 'another spey takes over the spey mark only: ' + await marked());
  await tap('ABD124');
  t.ok(await marked() === 'ABC123,ABD124', 'another castrate takes over the castrate mark only: ' + await marked());
  await tap('ABC123');
  t.ok(await marked() === 'ABD124', 'tapping again unmarks just that one: ' + await marked());
  t.ok(!errs.length, 'no page errors ' + errs.join('; '));
  await browser.close(); t.done();
})();
