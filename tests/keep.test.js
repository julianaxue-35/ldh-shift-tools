// Longer-lasting copies (daily backups, before-pick-up backups, registered note history). Fictional animals only.
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('keep');
const TOOLS = [
  { name: 'S&I', file: 'sick-injured.html', ls: 'ldh_sickinjured_shift_v1', handoff: true },
  { name: 'Processing', file: 'processing.html', ls: 'ldh_processing_shift_v1' },
  { name: 'Surgery', file: 'surgery.html', ls: 'ldh_surgery_shift_v1' }
];
async function run(tool) {
  const L = tool.name + ': ', FILE = 'file://' + path.resolve(__dirname, '..', tool.file);
  const browser = await chromium.launch(); const ctx = await browser.newContext();
  await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await ctx.addInitScript(() => { if (!localStorage.getItem('__seeded')) { localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 'test'); localStorage.setItem('ldh_processing_vetinit_v1', 'ZZ'); localStorage.setItem('__seeded', '1'); } });
  const errs = [];
  const open = async (url) => {
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.goto(url); await p.waitForTimeout(600);
    await p.evaluate(() => { const m = document.getElementById('startShiftModal'); if (m) m.remove(); });
    return p;
  };
  const key = (p, suffix) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), tool.ls + suffix);
  try {
    const p = await open(FILE);
    await p.evaluate(() => {
      const mk = (o) => typeof makeAnimal === 'function' ? Object.assign(makeAnimal(o), { id: o.id }) : normalizeAnimal(o);
      state.animals.push(mk({ id: 'fict1', animalId: 'FICT-1', species: 'dog', weight: '25', location: 'Pound 1' }),
        mk({ id: 'fict2', animalId: 'FICT-2', species: 'cat', weight: '4', location: 'Cat Room 1' }));
      state.animals[0].registered = true; state.animals[0].noteEdited = 'Date: 30/12/26\nFIRST WORDING'; saveShift();
    });
    let notes = await key(p, '_notes');
    t.ok(notes.length === 1 && notes[0].animalId === 'FICT-1' && notes[0].versions[0].text.includes('FIRST WORDING'), L + 'only the registered note is copied');
    await p.evaluate(() => { state.animals[0].noteEdited = 'Date: 31/12/26\nFIRST WORDING'; saveShift(); });
    t.ok((await key(p, '_notes'))[0].versions.length === 1, L + 'a change of date alone is not a new wording');
    await p.evaluate(() => { state.animals[0].noteEdited = 'SECOND WORDING'; saveShift(); });
    // Clear list, then look: the note and the day's animals are still there
    await p.evaluate(() => { state.animals = []; saveShift(); renderShiftList(); });
    notes = await key(p, '_notes');
    t.ok(notes.length === 1 && notes[0].versions.map(v => v.text).join('|').includes('FIRST WORDING') && notes[0].versions.length === 2, L + 'the note and its earlier wording survive clearing the list');
    let days = await key(p, '_daily');
    t.ok(days.length === 1 && days[0].data.map(a => a.animalId).join() === 'FICT-1,FICT-2', L + 'the daily backup still holds the cleared animals');
    // restore from the Export tab, keeping an animal added since
    await p.evaluate(() => {
      const mk = (o) => typeof makeAnimal === 'function' ? Object.assign(makeAnimal(o), { id: o.id }) : normalizeAnimal(o);
      state.animals.push(mk({ id: 'fict3', animalId: 'FICT-3', species: 'cat', weight: '3', location: 'Cat Room 2' })); saveShift();
    });
    await p.click('[data-tab="export"]');
    const box = await p.innerText('#keepBox');
    t.ok(/Daily backups/.test(box) && /Registered notes/.test(box) && /FICT-1/.test(box), L + 'the Export tab lists them');
    await p.click('#keepBox [data-keep="day"]');
    const ids = await p.evaluate(() => state.animals.map(a => a.animalId).sort().join());
    t.ok(ids === 'FICT-1,FICT-2,FICT-3', L + 'restoring brings them back and keeps the new one (' + ids + ')');
    // a note saved since the list was last redrawn still shows when the Export tab is opened
    await p.click('[data-tab="faq"]');
    await p.evaluate(() => { const a = state.animals.find(x => x.animalId === 'FICT-2'); a.registered = true; a.noteEdited = 'JUST SAVED'; saveShift(); });
    await p.click('[data-tab="export"]');
    t.ok(/FICT-2/.test(await p.locator('#keepBox details summary').allInnerTexts().then(x => x.join())), L + 'a just-saved note shows on the Export tab');
    // eight days later the old copies are gone
    await p.evaluate((ls) => { Keep.record(ls, [], () => '', Date.now() + 8 * 86400000); }, tool.ls);
    t.ok((await key(p, '_notes')).length === 0, L + 'notes older than 7 days are dropped');
    if (tool.handoff) {
      const before = (await key(p, '')).length;
      await open(FILE + '?items=' + encodeURIComponent(JSON.stringify([{ id: 'FICT-9', location: 'Pound 2', problem: 'cough' }])));
      const picks = await key(p, '_prepick');
      t.ok(picks.length === 1 && picks[0].data.length === before && !picks[0].data.some(a => a.animalId === 'FICT-9'), L + 'the list is backed up just before a dashboard pick-up');
    }
    t.ok(errs.length === 0, L + 'no page errors: ' + errs.join('; '));
  } finally { await browser.close(); }
}
(async () => { for (const tool of TOOLS) await run(tool); t.done(); })();
