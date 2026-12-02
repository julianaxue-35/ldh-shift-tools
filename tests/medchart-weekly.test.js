// Once a week (SIW) and twice a week (BIW), and a drop-down for the frequency instead of a row of buttons. Fictional data.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const t = require('./check')('medchart-weekly');
const ROOT = path.resolve(__dirname, '..');
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext();
  await ctx.addInitScript(() => localStorage.setItem('ldhGateOk_v2', '1'));
  await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
  await page.goto('file://' + path.join(ROOT, 'medication-charts.html')); await page.waitForTimeout(300);
  const P = s => page.evaluate(x => { const m = MedChart.parseMedPlan(x)[0]; return [m.freq, m.labelText, m.warnings.join()]; }, s);
  for (const [s, want] of [
    ['bravecto 1 tablet PO SIW for 14 days', 'SIW'], ['bravecto 1 tablet PO once weekly for 14 days', 'SIW'], ['bravecto 1 tablet PO once a week for 14 days', 'SIW'],
    ['bravecto 1 tablet PO every 7 days for 14 days', 'SIW'], ['bravecto 1 tablet PO q7d for 14 days', 'SIW'], ['bravecto 1 tablet PO s.i.w. for 14 days', 'SIW'],
    ['gabapentin 0.3ml PO BIW for 14 days', 'BIW'], ['gabapentin 0.3ml PO bIW for 14 days', 'BIW'], ['gabapentin 0.3ml PO twice weekly for 14 days', 'BIW'],
    ['gabapentin 0.3ml PO twice a week for 14 days', 'BIW'], ['gabapentin 0.3ml PO 2x per week for 14 days', 'BIW'],
    ['gabapentin 0.3ml PO twice daily for 14 days', 'BID'], ['gabapentin 0.3ml PO once daily for 14 days', 'SID'], ['gabapentin 0.3ml PO TID for 14 days', 'TID']]) {
    const r = await P(s); t.ok(r[0] === want && !/Frequency/.test(r[2]), want + ': ' + s + ' -> ' + r[0]);
  }
  t.ok(await page.evaluate(() => /once weekly/.test(MedChart.parseMedPlan('bravecto 1 tablet PO SIW for 14 days')[0].labelText) && /twice weekly/.test(MedChart.parseMedPlan('gabapentin 0.3ml PO BIW for 14 days')[0].labelText)), 'the label says once weekly / twice weekly');
  t.ok(await page.evaluate(() => MedChart.parseMedPlan('gabapentin 0.1ml PO BIW for 3 days', 'dog')[0].freq === 'BIW' && MedChart.parseMedPlan('meloxicam 0.1ml PO BIW for 3 days', 'dog')[0].freq === 'SID'), 'a dog keeps twice weekly; meloxicam is still always once daily');

  // the chart grid (day 1 = first dose; days 1 and 8 weekly; 1, 4, 8, 11 twice weekly)
  const grid = (freq, startSlot, days) => page.evaluate(([freq, startSlot, days]) => MedChart.computeGrid({ freq, days, startSlot }, 0), [freq, startSlot, days]);
  const mark = (g) => g.am.map((a, i) => (a || g.pm[i] || '.').replace('R/C', 'R')).join('');
  t.ok(mark(await grid('SIW', 'AM', 14)) === '◯......◯......', 'once weekly: days 1 and 8: ' + mark(await grid('SIW', 'AM', 14)));
  t.ok(mark(await grid('BIW', 'AM', 14)) === '◯..◯...◯..◯...', 'twice weekly: days 1, 4, 8 and 11: ' + mark(await grid('BIW', 'AM', 14)));
  const g2 = await grid('SIW', 'PM', 3);
  t.ok(g2.pm[0] === '◯' && g2.am[0] === '' && g2.pm[3] === 'R/C', 'start in the PM goes in the PM row, recheck after the course: ' + JSON.stringify(g2.pm.slice(0, 5)));
  t.ok(mark(await grid('BIW', 'AM', 5)) === '◯..◯.R........', 'recheck the day after the course: ' + mark(await grid('BIW', 'AM', 5)));

  // the drop-down, in all three tools and both Medication Charts forms
  for (const f of ['medication-charts.html', 'sick-injured.html', 'processing.html', 'surgery.html']) {
    const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
    t.ok(!/<input type="radio" name="(ec_|nc_)?freq_/.test(s) && /MedChart\.freqSelectHtml\(/.test(s), f + ': a drop-down replaces the buttons');
  }
  t.ok(await page.evaluate(() => MedChart.freqOptions.map(o => o[0]).join()) === 'SID,BID,TID,EOD,SIW,BIW', 'the drop-down offers SID, BID, TID, EOD, SIW, BIW');
  await page.evaluate(() => { const meds = MedChart.parseMedPlan('gabapentin 0.25ml po BID for 4 days'); MedChart.saveCharts([{ id: 'c1', sourceAnimalId: 'x', sourceTool: 'surgery', createdAt: new Date().toISOString(), animalId: 'FICT', meds }]); });
  await page.reload(); await page.waitForSelector('[data-chartid="c1"]'); await page.click('[data-edit="c1"]');
  t.ok(await page.$$eval('select[data-mfield="freq"] option', o => o.map(x => x.value).join()) === 'SID,BID,TID,EOD,SIW,BIW' && await page.inputValue('select[data-mfield="freq"]') === 'BID', 'the Edit form shows a drop-down set to the current frequency');
  await page.selectOption('select[data-mfield="freq"]', 'BIW');
  await page.click('#ec_saveBtn'); await page.waitForTimeout(300);
  t.ok(await page.evaluate(() => MedChart.loadCharts()[0].meds[0].freq) === 'BIW', 'choosing twice weekly is saved');
  t.ok(errs.length === 0, 'no page errors: ' + errs.join('; '));
  await browser.close(); t.done();
})();
