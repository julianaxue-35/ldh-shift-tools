// Processing: rehoming category replaces VHC; the vet picks, whatever the age.
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('processing-rehoming');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await ctx.addInitScript(() => { localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 'test'); localStorage.setItem('ldh_processing_vetinit_v1', 'jx'); localStorage.setItem('ldh_processing_vetinit_v1_day', new Date().toLocaleDateString('en-CA')); });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  await page.goto('file://' + path.resolve(__dirname, '../processing.html'));
  await page.waitForTimeout(500);

  for (const template of ['', '28day']) {
    const name = template || 'standard', sel = template ? '#fld_rehoming28' : '#fld_rehoming';
    await page.evaluate((template) => {
      state.animals = [Object.assign(makeAnimal({ animalId: 'A1', location: 'Cat Room 1', species: 'cat' }), { id: 'x', template, approxAge: '2' })];
      saveShift(); openExam('x');
    }, template);
    t.ok(await page.locator('#fld_vhc, #fld_vhc28').count() === 0, name + ': no VHC box');
    t.ok(await page.locator(sel + ' option').count() === 5, name + ': four categories to choose');
    await page.selectOption(sel, 'Healthy (H)');
    let note = await page.evaluate(() => assembleNote(state.animals[0]));
    t.ok(/rehoming category: Healthy \(H\)/i.test(note) && !/VHC/.test(note), name + ': note shows the category and no VHC');
    if (template) {
      await page.selectOption('#fld_gspathway28', 'Medically GS, Ok for GS or IP');
      t.ok(/Pathway \(CHOOSE ONE\):\n- Medically GS, Ok/.test(await page.evaluate(() => assembleNote(state.animals[0]))), name + ': the pathway is in the note');
    }
    await page.evaluate(() => { state.animals[0].approxAge = '6 weeks'; openExam('x'); });
    t.ok(await page.locator(sel + ' option:disabled').count() === 0 && await page.inputValue(sel) === 'Healthy (H)', name + ': age does not limit the choice');
  }
  t.ok(await page.evaluate(() => normalizeAnimal({ pathway: 'Medically NSGS, Medical euthanasia recommended' }).pathway) === 'Medically NSGS, Medical Euthanasia Recommended (regardless of IP)', 'a saved old pathway takes the new wording');
  t.ok(errors.length === 0, 'no page errors: ' + errors.join(' | '));
  await browser.close(); t.done();
})();
