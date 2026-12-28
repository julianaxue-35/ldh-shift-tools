// Sick & Injured: imported Current medication and Treatment show mg/kg straight away, without the vet touching either box.
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('si-mgkg-import');
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext();
  await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await ctx.addInitScript(() => { localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 'test'); });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
  await page.goto('file://' + path.resolve(__dirname, '../sick-injured.html')); await page.waitForTimeout(500);
  const count = s => (s.match(/mg\/kg/g) || []).length;
  // fictional animals
  const r = await page.evaluate(() => {
    const note = tx => 'Reason / History:\nsneezing\nAssessment:\nCIRDC\nTreatment / Fees:\n' + tx + '\nPathway:\nHold';
    const row = (id, weight, tx) => ({ animalId: id, location: 'Cat Room 1', weight, noteText: note(tx) });
    const pick = id => { const a = state.animals.find(x => x.animalId === id); return { cur: a.currentMed, tx: a.treatment }; };
    addOrMergeFromRecheck(row('FICT-1', '4', 'Doxybrom 50mg: 1 tablet PO SID for 7 days'));
    const fresh = pick('FICT-1');
    addOrMergeFromRecheck(row('FICT-1', '4', 'Doxybrom 50mg: 1 tablet PO SID for 7 days'));
    const again = pick('FICT-1');
    addOrMergeFromFlag({ animalId: 'FICT-2', location: 'Cat Room 1', problem: 'sneezing' });
    addOrMergeFromRecheck(row('FICT-2', '5', 'Doxybrom 50mg: 1 tablet PO SID for 7 days'));
    const merged = pick('FICT-2');
    addOrMergeFromRecheck(row('FICT-3', '5', 'Trazodone 100mg 1 tablet orally twice daily (25mg/kg), review due 4/1'));
    const label = pick('FICT-3');
    return { fresh, again, merged, label };
  });
  for (const [name, mg] of [['fresh', '12.5'], ['merged', '10'], ['label', '20']]) {
    for (const box of ['cur', 'tx']) {
      const v = r[name][box];
      // Current medication keeps the figure the last consult already had; Treatment follows today's weight
      if (name === 'label' && box === 'cur') { t.ok(v.includes('(25mg/kg)') && count(v) === 1, 'label cur keeps the last consult figure: ' + v); continue; }
      t.ok(v.includes('(' + mg + 'mg/kg)') && count(v) === 1, name + ' ' + box + ' shows one up-to-date figure: ' + v);
    }
  }
  t.ok(r.again.tx === r.fresh.tx && r.again.cur === r.fresh.cur, 'importing the same row twice adds nothing: ' + r.again.tx);
  // a new weight today moves Treatment only; Current medication keeps the last consult's figure
  await page.evaluate(() => { const m = document.getElementById('startShiftModal'); if (m) m.remove(); openExam(state.animals.find(a => a.animalId === 'FICT-1').id); });
  const cur = page.locator('#fld_currentMed'), tx = page.locator('#fld_treatment'), wt = page.locator('#fld_weight');
  await wt.fill('5'); await wt.blur();
  t.ok((await cur.inputValue()).includes('(12.5mg/kg)'), 'new weight leaves Current medication alone: ' + await cur.inputValue());
  t.ok((await tx.inputValue()).includes('(10mg/kg)') && count(await tx.inputValue()) === 1, 'new weight recalculates Treatment: ' + await tx.inputValue());
  await cur.fill((await cur.inputValue()) + '\nAmoxyclav 250mg: 1 tablet PO BID'); await cur.blur();
  let v = await cur.inputValue();
  t.ok(v.includes('(12.5mg/kg)') && v.includes('(50mg/kg)') && count(v) === 2, 'a line added today is worked out, the old one kept: ' + v);
  await cur.fill(v.replace('1 tablet PO SID', '2 tablets PO SID')); await cur.blur();
  v = await cur.inputValue();
  t.ok(v.includes('(20mg/kg)') && count(v) === 2, 'an edited dose is recalculated: ' + v);
  t.ok(!errs.length, 'no page errors ' + errs.join('; '));
  await browser.close(); t.done();
})();
