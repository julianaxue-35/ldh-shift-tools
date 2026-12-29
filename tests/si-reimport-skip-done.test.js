// Sick & Injured: a second (PM) import leaves finished animals completely alone, and keeps the Pathway and Treatment on open ones.
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('si-reimport-skip-done');
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext();
  await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await ctx.addInitScript(() => { localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 'test'); });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
  await page.goto('file://' + path.resolve(__dirname, '../sick-injured.html')); await page.waitForTimeout(500);
  // fictional animals
  const before = await page.evaluate(() => {
    const m = document.getElementById('startShiftModal'); if (m) m.remove();
    window.row = (id, when) => ({ animalId: id, location: 'Cat Room 1', weight: '4', noteText: 'Date: ' + when + '\nReason / History:\nsneezing\nAssessment:\nCIRDC\n- Doxybrom 50mg: 1 tablet PO SID\nTreatment / Fees:\nGabapentin 100mg/ml 0.5ml PO BID\nPathway:\n' + PATHWAY_OPTIONS[0] });
    for (const id of ['DONE', 'ELSE', 'OPEN']) addOrMergeFromRecheck(row(id, '28/12'));
    for (const a of state.animals) { a.treatment = 'Trazodone 100mg: 1 tablet PO BID'; a.pathway = PATHWAY_OPTIONS[1]; a.history = 'typed this morning'; }
    state.animals[0].registered = true; state.animals[1].doneElsewhere = true;
    saveShift(); renderShiftList();
    renderParsedTable([row('DONE', '29/12'), row('DONE', '29/12'), row('ELSE', '29/12'), row('OPEN', '29/12'), row('NEW', '29/12')]);
    return JSON.stringify(state.animals.slice(0, 2));
  });
  const marks = await page.locator('#parsedWrap tr', { hasText: 'already done' }).count();
  t.ok(marks === 3, 'the preview marks finished animals: ' + marks);
  t.ok(await page.locator('#parsedWrap .parsedRowChk:disabled').count() === 3, 'their ticks are off and locked');
  await page.click('#confirmAddBtn');
  const r = await page.evaluate(() => ({ done: JSON.stringify(state.animals.slice(0, 2)), ids: state.animals.map(a => a.animalId), open: state.animals[2], p: PATHWAY_OPTIONS[1] }));
  t.ok(r.done === before, 'finished records are untouched');
  t.ok(r.ids.join() === 'DONE,ELSE,OPEN,NEW', 'only the new animal is added: ' + r.ids.join());
  t.ok(r.open.treatment === 'Trazodone 100mg (25mg/kg): 1 tablet PO BID', 'open animal keeps her Treatment, with only the mg/kg figure added: ' + r.open.treatment);
  t.ok(r.open.pathway === r.p && r.open.history === 'typed this morning', 'open animal keeps her Pathway and history: ' + r.open.pathway);
  t.ok(!errs.length, 'no page errors ' + errs.join('; '));
  await browser.close(); t.done();
})();
