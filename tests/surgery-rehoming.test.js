// Surgery health check and Sick & Injured: rehoming category replaces VHC and reaches the note.
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('surgery-rehoming');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await ctx.addInitScript(() => { localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 'test'); });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  await page.goto('file://' + path.resolve(__dirname, '../surgery.html'));
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => {
    const a = normalizeAnimal({ id: 'x', animalId: 'A1', species: 'cat', needs: { hc: true }, rehoming: 'Unhealthy-Untreatable (UU)' });
    const box = document.createElement('div'); box.innerHTML = healthCheckHtml(a);
    const sel = box.querySelector('#fld_rehoming');
    return { options: sel ? sel.options.length : 0, chosen: sel && sel.value, vhc: !!box.querySelector('#fld_hcVhc'), note: assembleNote(a) };
  });
  t.ok(r.options === 5 && r.chosen === 'Unhealthy-Untreatable (UU)' && !r.vhc, 'the health check has the category dropdown and no VHC');
  t.ok(/Rehoming category: Unhealthy-Untreatable \(UU\)/.test(r.note) && !/VHC/.test(r.note), 'the surgery note shows it');
  const gs = await page.evaluate(() => {
    const a = normalizeAnimal({ id: 'y', animalId: 'A2', species: 'cat', rehomingPathway: 'Medically NSGS, Rescue only or IP adoption only' });
    const old = normalizeAnimal({ id: 'z', animalId: 'A3', species: 'cat', rehomingPathway: 'suitable' });
    return { note: assembleNote(a), old: assembleNote(old), summary: pathwaySummary(a) };
  });
  t.ok(/Pathway \(CHOOSE ONE\):\n- Medically NSGS, Rescue only/.test(gs.note) && /Rescue only/.test(gs.summary), 'one of the four pathways reaches the note and Excel');
  t.ok(/- Suitable for rehoming/.test(gs.old), 'a choice saved before the change still prints');

  await page.goto('file://' + path.resolve(__dirname, '../sick-injured.html'));
  await page.waitForTimeout(500);
  const si = await page.evaluate(() => ['examination28DayHtml', 'examinationPeHtml'].map(fn => {
    const d = document.createElement('div'); d.innerHTML = window[fn](normalizeAnimal({ id: 'x', species: 'cat' }));
    return !!d.querySelector('#fld_rehoming') && !d.querySelector('#fld_gspathway');
  }));
  t.ok(si.join() === 'true,true', 'Sick & Injured has the rehoming category and no pathway choice');
  t.ok(errors.length === 0, 'no page errors: ' + errors.join(' | '));
  await browser.close(); t.done();
})();
