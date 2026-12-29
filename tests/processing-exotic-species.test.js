// Processing: rabbits and other small animals in the In Care Inventory import are Exotic, never Dog or Cat.
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('processing-exotic-species');
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext();
  await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await ctx.addInitScript(() => { localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 'test'); });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
  await page.goto('file://' + path.resolve(__dirname, '../processing.html')); await page.waitForTimeout(500);
  // fictional export: a Dog section followed by small-animal sections
  const got = await page.evaluate(() => {
    const head = ['AnimalId', 'Shelter Loc. / Kennel', 'Age'];
    const out = parseInCareInventory([['Dog', '', ''], head, ['1000001', 'Cranbourne Pound 1', '2y'],
      ['Rabbit', '', ''], head, ['1000002', 'Cranbourne Rabbit Room', '1y'], ['1000003', 'Cranbourne Vet Clinic', '1y'],
      ['Guinea Pig', '', ''], head, ['1000004', 'Cranbourne Isolation', '1y'],
      ['Cranbourne Small Animal Room', '', ''], head, ['1000005', '', '1y'],
      ['Cat', '', ''], head, ['1000006', 'Cranbourne Cat Room 1', '1y']]);
    const rows = out.rows || out;
    return { species: rows.map(r => r.animalId + ':' + r.species).join(), loc: ['Rabbit Room 2', 'Exotics', 'Ferret Ward', 'Bird Room', 'Cat Room 1', 'Pound 2'].map(speciesFromLocation).join() };
  });
  t.ok(got.species === '1000001:dog,1000002:exotic,1000003:exotic,1000004:exotic,1000005:exotic,1000006:cat', 'sections: ' + got.species);
  t.ok(got.loc === 'exotic,exotic,exotic,exotic,cat,dog', 'locations: ' + got.loc);
  await page.goto('file://' + path.resolve(__dirname, '../sick-injured.html')); await page.waitForTimeout(500);
  const si = await page.evaluate(() => ({ loc: ['Rabbit Room 2', 'Cat Room 1', 'Pound 2'].map(speciesFromLocation).join(), select: speciesSelectHtml({ species: 'exotic' }), pe: peSpeciesOf({ species: 'exotic' }) }));
  t.ok(si.loc === 'exotic,cat,dog' && /value="exotic" selected/.test(si.select) && si.pe === 'exotic', 'Sick & Injured treats rabbits the same way: ' + si.loc + ' ' + si.pe);
  t.ok(!errs.length, 'no page errors ' + errs.join('; '));
  await browser.close(); t.done();
})();
