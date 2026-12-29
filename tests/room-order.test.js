// Lists and exports run by room then kennel number, however the location was spelled (dashboard, flag log or typed).
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('room-order');
(async () => {
  const browser = await chromium.launch();
  for (const tool of ['sick-injured', 'processing']) {
    const ctx = await browser.newContext();
    await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await ctx.addInitScript(() => { localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 'test'); });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
    await page.goto('file://' + path.resolve(__dirname, '../' + tool + '.html')); await page.waitForTimeout(500);
    // fictional animals, deliberately out of order and spelled differently
    const locs = ['Pound 3 162', 'P3/145', 'Pound 1 / 4', 'pound 3', 'Pound 3 / 150', 'p3-9', 'Pound 2 / 30', 'CR1-12', 'Cat Room 1 / 3', 'Pound 10 / 1'];
    const got = await page.evaluate(locs => {
      state.animals = locs.map((l, i) => ({ id: 'a' + i, animalId: 'F' + i, location: l }));
      return { order: sortedAnimals().map(a => a.location), rooms: [...new Set(sortedAnimals().map(a => parseLocation(a.location).room))], odd: ['Offsite — Jo', 'Rabbit Room - 1', 'Cranbourne Cat Room 1', ''].map(l => parseLocation(l).room) };
    }, locs);
    const want = ['Cat Room 1 / 3', 'CR1-12', 'Pound 1 / 4', 'Pound 2 / 30', 'p3-9', 'P3/145', 'Pound 3 / 150', 'Pound 3 162', 'pound 3', 'Pound 10 / 1'];
    t.ok(got.order.join('|') === want.join('|'), tool + ': ' + got.order.join(' · '));
    t.ok(got.rooms.join() === 'Cat Room 1,Pound 1,Pound 2,Pound 3,Pound 10', tool + ': one group per room: ' + got.rooms);
    t.ok(got.odd.join() === 'Offsite — Jo,Rabbit Room,Cat Room 1,No location', tool + ': other spellings: ' + got.odd);
    if (tool === 'sick-injured') {
      // urgent cases picked up from the dashboard sit on top, in the same order
      const urgent = await page.evaluate(() => {
        state.animals = ['Pound 3 162', 'Pound 1 / 4', 'P3/145'].map((l, i) => normalizeAnimal(Object.assign(makeAnimal({ animalId: 'U' + i, location: l, noteText: '', otherReminders: [] }), { tier: 'urgent' })));
        renderShiftList();
        return [...document.querySelector('#animalList .room-group').querySelectorAll('.sub')].map(e => e.textContent.split(' · ')[0].trim()).join('|');
      });
      t.ok(urgent === 'Pound 1 / 4|P3/145|Pound 3 162', 'urgent section: ' + urgent);
    }
    t.ok(!errs.length, tool + ': no page errors ' + errs.join('; '));
    await ctx.close();
  }
  await browser.close(); t.done();
})();
