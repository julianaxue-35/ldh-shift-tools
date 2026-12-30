// Sick & Injured and Processing: a second tab (a dashboard pick-up opens one) must never put an older copy of an animal back
// over newer notes. Fictional animals only.
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('two-tab-notes');
const TOOLS = [
  { name: 'S&I', file: 'sick-injured.html', ls: 'ldh_sickinjured_shift_v1' },
  { name: 'Processing', file: 'processing.html', ls: 'ldh_processing_shift_v1' }
];
async function run(tool) {
  const L = tool.name + ': ', FILE = 'file://' + path.resolve(__dirname, '..', tool.file);
  const browser = await chromium.launch(); const ctx = await browser.newContext();
  await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await ctx.addInitScript(() => { if (!localStorage.getItem('__seeded')) { localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 'test'); localStorage.setItem('ldh_processing_vetinit_v1', 'ZZ'); localStorage.setItem('__seeded', '1'); } });
  const errs = [];
  const open = async () => {
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.goto(FILE); await p.waitForTimeout(500);
    await p.evaluate(() => { const m = document.getElementById('startShiftModal'); if (m) m.remove(); });
    return p;
  };
  const stored = (p, id) => p.evaluate(([ls, id]) => { const a = JSON.parse(localStorage.getItem(ls) || '[]').find(x => x.id === id); return a ? JSON.stringify(a) : ''; }, [tool.ls, id]);
  const type = async (p, text) => {
    const field = (await p.$$eval('#examBody textarea', els => els.filter(e => e.offsetParent !== null).map(e => e.id)))[0];
    await p.fill('#' + field, text); await p.locator('#' + field).blur(); await p.waitForTimeout(1500);
    return field;
  };
  try {
    const A = await open();
    await A.evaluate(() => {
      const mk = (o) => typeof makeAnimal === 'function' ? Object.assign(makeAnimal(o), { id: o.id }) : normalizeAnimal(o);
      state.animals.push(mk({ id: 'fict1', animalId: 'FICT-1', species: 'dog', weight: '25', location: 'Pound 1' }),
        mk({ id: 'fict2', animalId: 'FICT-2', species: 'cat', weight: '4', location: 'Cat Room 1' }));
      saveShift(); renderShiftList(); openExam('fict1');
    });
    await A.click('#closeExamBtn');                 // the old tab has looked at FICT-1 and gone back to the list
    const B = await open();
    await B.evaluate(() => openExam('fict1'));
    const field = await type(B, 'MY CONSULT NOTES');
    for (let i = 0; i < 4; i++) { await B.waitForTimeout(350); t.ok((await stored(B, 'fict1')).includes('MY CONSULT NOTES'), L + 'the notes stay saved while the old tab is open (' + i + ')'); }
    await A.evaluate(() => { saveShift(); });       // anything at all that makes the old tab save
    t.ok((await stored(A, 'fict1')).includes('MY CONSULT NOTES'), L + 'a save from the old tab keeps the notes');
    // the old tab now has the animal's page open while the other tab edits it
    await A.evaluate(() => openExam('fict1'));
    t.ok((await A.inputValue('#' + field)) === 'MY CONSULT NOTES', L + 'the old tab shows the newer notes');
    await type(B, 'MY CONSULT NOTES, updated');
    t.ok((await A.inputValue('#' + field)) === 'MY CONSULT NOTES, updated', L + 'an open page in the other tab refreshes to the newer notes');
    await type(A, 'finished in the first tab');     // and that refreshed page still saves what is typed into it
    t.ok((await stored(A, 'fict1')).includes('finished in the first tab'), L + 'typing into the refreshed page is saved');
    t.ok((await B.inputValue('#' + field)) === 'finished in the first tab', L + 'and reaches the second tab');
    t.ok(errs.length === 0, L + 'no page errors: ' + errs.join('; '));
  } finally { await browser.close(); }
}
(async () => { for (const tool of TOOLS) await run(tool); t.done(); })();
