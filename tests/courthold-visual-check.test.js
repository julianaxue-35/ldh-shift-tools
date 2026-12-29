// Court hold 28-day visual check: heart says not auscultated and lungs say breathing looked normal, not "normal heart sounds" / NSF.
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('courthold-visual-check');
(async () => {
  const browser = await chromium.launch();
  for (const tool of ['processing', 'sick-injured']) {
    const ctx = await browser.newContext();
    await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    await ctx.addInitScript(() => { localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 'test'); });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
    await page.goto('file://' + path.resolve(__dirname, '../' + tool + '.html')); await page.waitForTimeout(500);
    // fictional dog
    const r = await page.evaluate(() => {
      const m = document.getElementById('startShiftModal'); if (m) m.remove();
      let a;
      if (typeof add28DayAnimal === 'function') a = add28DayAnimal();
      else { a = makeAnimal({ animalId: '', location: '', noteText: '', otherReminders: [] }); a.template = '28day'; normalizeAnimal(a); state.animals.push(a); }
      a.animalId = 'ABC123'; a.species = 'dog'; a.visualOnly = true; saveShift(); openExam(a.id);
      const visual = assembleNote(a), form = document.getElementById('examBody').innerText;
      const notes = a.peNotes || a.notes; notes.lungs = 'occasional cough seen'; a.nsf.lungs = false;
      const noted = assembleNote(a);
      notes.lungs = ''; a.nsf.lungs = true; a.visualOnly = false;
      return { visual, form, noted, full: assembleNote(a) };
    });
    const line = (s, k) => (s.match(new RegExp('^' + k + ':.*$', 'm')) || [''])[0];
    t.ok(line(r.visual, 'Heart') === 'Heart: Auscultation not performed (visual check only)', tool + ': ' + line(r.visual, 'Heart'));
    t.ok(line(r.visual, 'Lungs') === 'Lungs: Breathing visually appeared normal', tool + ': ' + line(r.visual, 'Lungs'));
    t.ok(/Not auscultated/i.test(r.form) && !/Normal heart sounds/i.test(r.form), tool + ': the form buttons say the same');
    t.ok(line(r.noted, 'Lungs') === 'Lungs: occasional cough seen', tool + ': her own lung note wins: ' + line(r.noted, 'Lungs'));
    t.ok(line(r.full, 'Heart') === 'Heart: Normal heart sounds' && line(r.full, 'Lungs') === 'Lungs: NSF', tool + ': a full exam is unchanged');
    if (tool === 'processing') {
      await page.evaluate(() => { const a = state.animals[0]; a.visualOnly = true; openExam(a.id); });
      const click = sel => page.locator('#examBody ' + sel).evaluate(b => b.click());
      const note = () => page.evaluate(() => assembleNote(state.animals[0]));
      let n = await note();
      const want = ['Eyes: No discharge or redness seen', 'Ears: No head shaking, scratching, redness or discharge noted in the outer pinna', 'Teeth: Not examined', 'Abdomen: Not palpated; no visible distension', 'Ortho: Walking normally, no visible lameness', 'Demeanour: -'];
      t.ok(want.every(w => n.includes(w)) && !/NSF|Grade 0/.test(n), 'visual defaults claim nothing that needs handling: ' + n);
      await click('[data-x28="demeanour"][data-val="QAR"]'); await click('[data-x28="eating"][data-val="2"]'); await click('[data-x28="urinating"][data-val="Yes"]');
      await page.selectOption('#fld_defecating28', '4'); await page.fill('#fld_behaviour28', 'growls when approached');
      await page.fill('#examBody textarea[data-noteskey="ears"]', 'left ear discharge');
      await click('[data-dentalgrade="2"]'); await page.fill('#fld_bcs28', '4/5');
      n = await note();
      // a record saved earlier with a typed finding while NSF was still ticked
      t.ok((await page.evaluate(() => { const a = state.animals[0]; a.visualOnly = false; a.notes.eyes = 'left eye discharge'; a.nsf.eyes = true; const x = assembleNote(a); a.visualOnly = true; a.notes.eyes = ''; return x; })).includes('Eyes: left eye discharge'), 'full exam: a typed finding is never replaced by NSF');
      for (const w of ['Demeanour: QAR', 'Behaviour comments: growls when approached', 'Eating 2/3, Urinating: Yes, Defecating 4/7', 'Ears: left ear discharge', 'Teeth: Dental Grade 2/4', 'BCS: 4/5 (visual estimate)']) t.ok(n.includes(w), 'entered: ' + w);
      await click('[data-dentalgrade="2"]');
      t.ok((await note()).includes('Teeth: Not examined'), 'tapping the grade again goes back to Not examined');
    }
    t.ok(!errs.length, tool + ': no page errors ' + errs.join('; '));
    await ctx.close();
  }
  await browser.close(); t.done();
})();
