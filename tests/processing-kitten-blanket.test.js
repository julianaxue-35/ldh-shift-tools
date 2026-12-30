// Kitten intake: 4 to 8 weeks up to 1 kg, + Worm fills fenbendazole and Baycox into the medication plan (2026-12-30).
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('processing-kitten-blanket');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await ctx.addInitScript(() => {
    localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 'test');
    localStorage.setItem('ldh_processing_vetinit_v1', 'jx'); localStorage.setItem('ldh_processing_vetinit_v1_day', new Date().toLocaleDateString('en-CA'));
  });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
  try {
    await page.goto('file://' + path.resolve(__dirname, '../processing.html')); await page.waitForTimeout(500);
    await page.evaluate(() => {
      state.animals = [Object.assign(makeAnimal({ animalId: 'TEST1', location: 'Cat Room 1', species: 'cat', weight: '0.5' }), { id: 'K-1' })];
      saveShift(); renderShiftList(); openExam('K-1');
    });
    await page.selectOption('#fld_checklist', 'kitten');
    const type = async (sel, v) => { await page.fill(sel, v); await page.evaluate(() => document.activeElement && document.activeElement.blur()); };
    const plan = () => page.inputValue('#fld_medplan');
    const worm = () => page.click('[data-treatmentitem="Wormer"]');

    await worm();
    t.ok((await plan()) === '', 'no age yet: nothing filled in');
    await type('[data-kc="age"]', '5');
    let p = await plan();
    t.ok(/Fenbendazole 100mg\/ml \(50mg\/kg\): give 0\.25ml orally once daily for 3 days/.test(p) && /Baycox 50mg\/ml.*\(30mg\/kg\).*give 0\.3ml orally once daily for 3 days/.test(p), '0.5 kg: ' + JSON.stringify(p));
    await type('#fld_weight', '0.45');
    p = await plan();
    t.ok(/0\.225ml/.test(p) && /0\.27ml/.test(p) && !/0\.25ml|0\.3ml/.test(p) && p.split('\n').length === 2, 'the doses follow the weight: ' + JSON.stringify(p));
    await worm();
    t.ok((await plan()) === '', 'unticking takes them out again');
    await type('#fld_medplan', 'Panacur: give 1ml orally once daily for 5 days');
    await worm();
    p = await plan();
    t.ok(/1ml orally once daily for 5 days/.test(p) && !/Fenbendazole: give/.test(p) && /Baycox/.test(p), 'a wormer already written is kept, not doubled: ' + JSON.stringify(p));
    await worm(); await type('#fld_medplan', ''); await worm();

    await page.click('[data-regchart]');
    const drugs = await page.$$eval('[data-mfield="drugLabel"]', els => els.map(e => e.value));
    t.ok(drugs.join('|') === 'Panacur (Fenbendazole) 100mg/ml|Baycox (Toltrazuril) 50mg/ml', 'both drugs are recognised: ' + drugs);
    const days = await page.$$eval('[data-mfield="days"]', els => els.map(e => e.value));
    t.ok(days.join() === '3,3', '3 days each: ' + days);
    t.ok(!/not recognised|unclear/i.test(await page.textContent('#examBody')), 'nothing flagged to confirm');
    t.ok((await page.$$eval('[data-mfield="nurseSend"]', els => els.map(e => e.checked))).join() === 'true,true', 'both ticked for a nurse label');
    await page.click('#saveChartBtn');
    const chart = await page.evaluate(() => MedChart.findChartBySourceAnimal('K-1'));
    t.ok(chart && chart.meds.length === 2 && chart.meds.every(m => m.freq === 'SID' && m.days == 3), 'the chart registers');
    t.ok((await plan()).split('\n').length === 2, 'and the plan still has two lines');
    t.ok(chart.meds.every(m => m.startOption === 'today'), 'the course starts on the intake date');
    const said = await page.textContent('#noteDisplay');
    t.ok(said.includes('Fenbendazole 50mg/kg PO SID x 3 days and baycox 30mg/kg PO SID x 3 days were dispensed and commenced from the intake date, worming required in another 2 weeks.') && !/VET TREATMENTS GIVEN: Wormer/.test(said), 'the treatments section says it: ' + (said.match(/VET TREATMENTS GIVEN:.*/) || [''])[0]);

    await page.evaluate(() => { const a = state.animals[0]; a.medPlan = ''; a.kc.blanketSig = ''; a.kc.blanketLines = []; });
    await type('#fld_weight', '0.5'); await type('[data-kc="age"]', '10');
    t.ok((await plan()) === '', 'older than 8 weeks: nothing filled in');
    await type('[data-kc="age"]', '6'); await type('#fld_weight', '0.8');
    t.ok((await page.evaluate(() => state.animals[0].medPlan)) === '', 'on the full exam (750 g or over) nothing is automatic');
    await page.click('[data-blanket="fen"]');
    t.ok(/0\.4ml/.test(await plan()) && !/Baycox/.test(await plan()), 'she can tick it there: fenbendazole only');
    const tp = ((await page.textContent('#noteDisplay')).match(/Treatments provided:.*/) || [''])[0];
    t.ok(/Fenbendazole 50mg\/kg PO SID x 3 days was dispensed/.test(tp), 'and the normal note says so: ' + tp);
    await page.click('[data-blanket="fen"]');

    // 750 g or over and under 4 months: her own button, on the normal cat exam
    await page.evaluate(() => {
      const mk = (id, over) => Object.assign(makeAnimal(Object.assign({ location: 'Cat Room 1', species: 'cat' }, over)), { id: id });
      state.animals = [mk('B', { animalId: 'TEST2', weight: '1.2' }), mk('Q', { animalId: 'TEST3', weight: '3' })]; state.animals[0].approxAge = '3 months';
      saveShift(); renderShiftList(); openExam('B');
    });
    await page.click('[data-blanket="both"]');
    p = await plan();
    t.ok(/0\.6ml/.test(p) && /0\.72ml/.test(p), '1.2 kg by her button: ' + JSON.stringify(p));
    await page.click('[data-blanket="both"]');
    t.ok((await plan()) === '', 'and off again');
    for (const [age, shown] of [['5 months', 0], ['3 weeks', 0], ['2', 0], ['10 weeks', 1]]) {
      await page.evaluate(v => { state.animals[0].approxAge = v; openExam('B'); }, age);
      t.ok(await page.locator('[data-blanket]').count() === shown * 2, 'age "' + age + '": button ' + (shown ? 'offered' : 'not offered'));
    }

    // a queen and her litter, 5 weeks: every kitten by its own weight
    await page.evaluate(() => { openExam('Q'); });
    await page.selectOption('#fld_checklist', 'queen');
    await page.click('[data-neocount="3"]');
    for (const [i, id, w] of [[0, 'NEO1', '400 g'], [1, 'NEO2', '800 g'], [2, 'NEO3', '']]) { await type('[data-neo="' + i + ':id"]', id); await type('[data-neo="' + i + ':weight"]', w); }
    await type('[data-kc="litterAge"]', '3');
    await page.click('[data-littertx="Worming"]');
    t.ok(await page.locator('[data-kittencharts]').count() === 0, 'under 4 weeks: no treatment');
    await type('[data-kc="litterAge"]', '5');
    const notes = await page.evaluate(() => neoNotesFor(state.animals[1]).map(n => n.text));
    t.ok(/give 0\.2ml/.test(notes[0]) && /give 0\.24ml/.test(notes[0]) && /give 0\.4ml/.test(notes[1]) && /give 0\.48ml/.test(notes[1]) && !/Baycox/.test(notes[2]), 'each kitten note has its own doses');
    const q = await page.textContent('#noteDisplay');
    t.ok(q.split('Baycox 50mg/ml').length === 3 && /Vet Treatments \(if appropriate\): Fenbendazole 50mg\/kg PO SID x 3 days and baycox/.test(q), 'and the queen note lists them');
    await type('[data-kc="litterAge"]', '10');
    t.ok(await page.locator('[data-kittencharts]').count() === 0 && await page.locator('[data-set="kc.litterBlanket"]').count() === 2, 'over 8 weeks: nothing until she picks');
    await page.click('[data-set="kc.litterBlanket"][data-val="fen"]');
    t.ok(!/Baycox 50mg/.test(await page.textContent('#noteDisplay')) && /Fenbendazole 100mg/.test(await page.textContent('#noteDisplay')), 'fenbendazole only for an older litter');
    await type('[data-kc="litterAge"]', '5');
    await page.evaluate(() => { window.__sent = []; MedChart.sendLabelsToNurse = c => { window.__sent.push(c); return Promise.resolve(true); }; });
    await page.click('[data-kittencharts="send"]'); await page.waitForTimeout(300);
    const got = await page.evaluate(() => ({ sent: window.__sent.map(c => c.animalId + ':' + c.meds.filter(m => m.nurseSend).length), charts: MedChart.loadCharts().filter(c => String(c.sourceAnimalId).startsWith('Q#neo')).map(c => c.animalId) }));
    t.ok(got.charts.join() === 'NEO1,NEO2' && got.sent.join() === 'NEO1:2,NEO2:2', 'a chart per weighed kitten, both labels sent: ' + JSON.stringify(got));
    await page.click('[data-kittencharts=""]'); await page.waitForTimeout(300);
    t.ok(await page.evaluate(() => MedChart.loadCharts().filter(c => String(c.sourceAnimalId).startsWith('Q#neo')).length) === 2, 'saving again replaces, not doubles');
    t.ok(errs.length === 0, 'no page errors: ' + errs.join('; '));
  } finally { await browser.close(); }
  t.done();
})();
