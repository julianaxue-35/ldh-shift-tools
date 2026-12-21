// Sick & Injured: a dog in the Vet Reminder Report is listed by its Tag Number, not the 7-digit ShelterMate ID. Fictional animals only.
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('si-dog-tag-import');
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext();
  await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await ctx.addInitScript(() => { localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 'test'); });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
  await page.goto('file://' + path.resolve(__dirname, '../sick-injured.html')); await page.waitForTimeout(500);
  const out = await page.evaluate(() => {
    const m = document.getElementById('startShiftModal'); if (m) m.remove();
    const head = ['Edit Consult', 'Reminder', 'Animal ID', 'Shelter / Kennel', 'Weight', 'Tag Number'];
    const rows = parseVetReminderReport([head,
      ['Edit Consult', 'Reason / History:\ncough', '1000001', 'Pound 1 / 116', '30 kg', 'zzz111'],
      ['Edit Consult', 'Reason / History:\nitch', '1000002', 'Isolation / 70', '20 kg', 'ZZZ 222'],
      ['Edit Consult', 'Reason / History:\nsneeze', '1000003', 'Cat Room 1 / 01', '4 kg', 'c72000']]);
    // one dog is already on the list under its 7-digit ID (imported before this change), with a note typed
    const a = makeAnimal({ animalId: '1000001', location: 'Pound 1 / 116', noteText: '' }); a.plan = 'typed already'; state.animals.push(a);
    rows.forEach(addOrMergeFromRecheck);
    addOrMergeFromFlag({ animalId: '1000002', location: 'Isolation / 70', problem: 'limping' });
    return { ids: state.animals.map(x => x.animalId), first: state.animals[0], species: state.animals.map(x => x.species) };
  });
  t.ok(JSON.stringify(out.ids) === '["ZZZ111","ZZZ222","1000003"]', 'dogs are listed by tag, cats by ID, nothing doubled: ' + out.ids.join(', '));
  t.ok(out.first.plan === 'typed already', 'the dog already on the list keeps what was typed and changes to its tag');
  t.ok(out.species[0] === 'dog' && out.species[1] === 'dog', 'tagged animals are dogs, wherever they are housed');
  t.ok(!errs.length, 'no page errors ' + errs.join('; '));
  await browser.close(); t.done();
})();
