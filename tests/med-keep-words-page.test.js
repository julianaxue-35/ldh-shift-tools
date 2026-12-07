// The real pages: type the plan, register the chart, Save; the vet's words are still in the note and R/C follows the 7 days.
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('med-keep-words-page');
const LINE = 'doxybrom 0.2ml BID PO for 7 days recheck in 2 days';

(async () => {
  const browser = await chromium.launch();
  for (const [file, field, make] of [['sick-injured.html', 'treatment', '#fld_treatment'], ['processing.html', 'medPlan', '#fld_medplan']]) {
    const ctx = await browser.newContext();
    await ctx.addInitScript(() => {
      localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 'test');
      ['processing', 'si', 'sick_injured'].forEach(k => { localStorage.setItem('ldh_' + k + '_vetinit_v1', 'jx'); localStorage.setItem('ldh_' + k + '_vetinit_v1_day', new Date().toLocaleDateString('en-CA')); });
    });
    await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => d.accept());
    await page.goto('file://' + path.resolve(__dirname, '..', file));
    await page.waitForTimeout(400);
    await page.evaluate(() => { state.animals = [makeAnimal({ animalId: 'KW-1', location: 'Pound 1', species: 'cat' })]; saveShift(); renderShiftList(); openExam(state.animals[0].id); });
    await page.fill(make, LINE);
    await page.dispatchEvent(make, 'change');
    await page.click('[data-regchart]');
    await page.click('#saveChartBtn');
    const r = await page.evaluate((field) => {
      const c = MedChart.loadCharts()[0];
      return { note: assembleNote(state.animals[0]), field: state.animals[0][field], days: String(c.meds[0].days), label: c.meds[0].labelText };
    }, field);
    t.ok(r.field.startsWith(LINE), file + ': the words are still in the plan after Save: ' + r.field);
    t.ok(r.note.includes('recheck in 2 days'), file + ': and in the note');
    t.ok(r.days === '7' && r.label === LINE, file + ': chart is 7 days, label is her line: ' + r.days + ' / ' + r.label);
    t.ok(errors.length === 0, file + ': no page errors: ' + errors.join('|'));
    await ctx.close();
  }
  await browser.close();
  t.done();
})();
