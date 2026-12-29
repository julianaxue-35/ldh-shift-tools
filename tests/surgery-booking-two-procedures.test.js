// Surgery booking import: "Spey + Dental" loads as a spey with a dental as the second procedure, both templates in the notes.
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('surgery-booking-two-procedures');
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext();
  await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await ctx.addInitScript(() => { localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 'test'); });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
  await page.goto('file://' + path.resolve(__dirname, '../surgery.html')); await page.waitForTimeout(500);
  // fictional animals
  await page.evaluate(() => {
    const m = document.getElementById('startShiftModal'); if (m) m.remove();
    renderParsedBookingTable(parseBookingSheet([['Shelter ID', 'Species', 'Sex', 'Procedure'], ['ABC123', 'Dog', 'F', 'Spey + Dental'], ['1000001', 'Cat', 'M', 'Castrate + dental'], ['1000002', 'Cat', 'M', 'Dental'], ['1000003', 'Cat', 'F', 'Spey']]));
  });
  await page.locator('#parsedBookingWrap button:has-text("Add")').first().evaluate(b => b.click()); await page.waitForTimeout(300);
  const got = await page.evaluate(() => state.animals.map(a => [a.surgType, a.surgType2, /ALSO PERFORMED: .*DENTAL/.test(a.surgNotes)].join('/')));
  t.ok(got[0] === 'spey/dental/true', 'dog spey + dental: ' + got[0]);
  t.ok(got[1] === 'castrate/dental/true', 'cat castrate + dental: ' + got[1]);
  t.ok(got[2] === 'dental//false', 'dental alone is unchanged: ' + got[2]);
  t.ok(got[3] === 'spey//false', 'spey alone is unchanged: ' + got[3]);
  const note = await page.evaluate(() => assembleNote(state.animals[0]));
  t.ok(/Procedure: .*Spey.* \+ .*Dental/i.test(note), 'the note names both: ' + (note.match(/Procedure:.*/) || [''])[0]);
  t.ok(!errs.length, 'no page errors ' + errs.join('; '));
  await browser.close(); t.done();
})();
