// Register on a queen sends her note AND one note per neo; from 750 g the kitten intake can be chosen instead of a full PE. Fictional animals.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const t = require('./check')('processing-neo-send');
const ROOT = path.resolve(__dirname, '..'), ORIGIN = 'https://ldh.test';
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext();
  const sent = []; let failNeo = '';
  await ctx.route(ORIGIN + '/**', route => {
    const p = path.join(ROOT, decodeURIComponent(new URL(route.request().url()).pathname));
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) return route.fulfill({ status: 404, body: '' });
    route.fulfill({ status: 200, contentType: p.endsWith('.html') ? 'text/html' : 'application/javascript', body: fs.readFileSync(p) });
  });
  await ctx.route(r => !r.toString().startsWith(ORIGIN), route => {
    let b = null; try { b = JSON.parse(route.request().postData()); } catch (e) { /* no body */ }
    const bad = b && b.aa && b.aa.animal_id === failNeo;
    if (b && b.aa && !bad) sent.push(b.aa);
    route.fulfill({ status: bad ? 500 : 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: bad ? '{"error":"x"}' : '{"ok":true,"done":[],"pending":[]}' });
  });
  await ctx.addInitScript(() => { localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 't'); localStorage.setItem('ldh_processing_vetinit_v1', 'jx'); localStorage.setItem('ldh_processing_vetinit_v1_day', new Date().toLocaleDateString('en-CA')); });
  const page = await ctx.newPage(); const errs = []; const asked = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => { asked.push(d.message()); d.accept(); });
  const ids = () => sent.map(s => s.animal_id).sort().join();
  try {
    await page.goto(ORIGIN + '/processing.html'); await page.waitForTimeout(500);
    await page.evaluate(() => {
      document.querySelectorAll('#startShiftModal').forEach(e => e.remove()); AAShare.setOn(AA_TOOL, true);
      const a = makeAnimal({ animalId: '900100', species: 'cat', location: 'Cat transport' });
      a.checklist = 'queen'; a.kc = { litterAge: '3', neos: [{ id: '900101', colour: 'black', sex: 'F', health: 'Healthy', weight: '300 g' }, { id: '900102', colour: 'tabby', sex: 'M', health: 'Healthy', weight: '320 g' }, { id: '', colour: 'grey', health: 'Healthy' }] };
      a.nextStep = 'Awaiting sort'; state.animals.push(a); saveShift(); openExam(a.id);
    });
    failNeo = '900102';
    await page.click('#markDoneBtn'); await page.waitForTimeout(1500);
    t.ok(ids() === '900100,900101', 'Register sends the queen and each numbered neo: ' + ids());
    const neo = sent.find(s => s.animal_id === '900101');
    t.ok(neo && neo.kind === 'processing_note' && /KITTEN INTAKE \(processed with queen and litter\)/.test(neo.payload.text) && /Animal ID: 900101/.test(neo.payload.text) && !/900102/.test(neo.payload.text) && neo.location === 'Cat transport' && !!neo.payload.docx_b64, 'each neo goes with its own note and Word file: ' + JSON.stringify(neo && [neo.kind, neo.location, neo.payload.location, !!neo.payload.docx_b64, neo.payload.text.slice(0, 300)]));
    t.ok(asked.some(m => /no shelter number/.test(m) && /NOT be sent/.test(m)), 'a neo with no number is warned about');
    t.ok(/900102/.test(await page.textContent('#aaShareList')), 'a neo that did not go is listed as not sent');
    failNeo = ''; sent.length = 0;
    await page.evaluate(() => aaSendPending()); await page.waitForTimeout(1200);
    t.ok(ids() === '900102', 'Resend all sends only what is missing: ' + ids());
    sent.length = 0;
    await page.evaluate(() => aaSendPending()); await page.waitForTimeout(600);
    t.ok(sent.length === 0, 'nothing already sent goes again: ' + ids());
    const rows = await page.evaluate(() => aaEndCheckRows().map(r => r.id + ':' + r.state));
    t.ok(['900101', '900102'].every(i => rows.some(x => x === i + ':wait' || x === i + ':ok')) && rows.includes('neo 3:bad'), 'end-of-shift check covers each neo: ' + rows.join());

    // ---- neos of 6 weeks or older go to foster while the queen stays (2026-12-02) ----
    const litter = age => page.evaluate((age) => {
      state.animals = []; const a = makeAnimal({ animalId: '900300', species: 'cat', location: 'Cat transport' });
      a.checklist = 'queen'; a.nextStep = 'Awaiting sort'; a.kc = { litterAge: age, neos: [{ id: '900301', sex: 'F', health: 'Healthy', weight: '700 g' }, { id: '900302', sex: 'M', health: 'Unhealthy', euth: true, weight: '600 g' }] };
      state.animals.push(a); saveShift(); return { steps: allNextSteps(a), neos: neoNotesFor(a).map(n => n.text), queen: assembleNote(a) };
    }, age);
    let L6 = await litter('6');
    t.ok(/Next step in pathway: Awaiting foster\b/.test(L6.neos[0]) && !/Awaiting sort/.test(L6.neos[0]), '6 weeks: the neo note says Awaiting foster');
    t.ok(!/Next step in pathway/.test(L6.neos[1]) && /Humane euthanasia/.test(L6.neos[1]), 'a neo going for euthanasia keeps only that');
    t.ok(L6.steps.join() === 'Awaiting sort' && /Awaiting sort/.test(L6.queen), 'the queen stays Awaiting sort');
    L6 = await litter('5.9'); t.ok(/Next step in pathway: Awaiting sort/.test(L6.neos[0]) && !/Awaiting foster/.test(L6.neos[0]), 'under 6 weeks the neos stay with mum: Awaiting sort');
    L6 = await litter('8 weeks'); t.ok(/Next step in pathway: Awaiting sort/.test(L6.neos[0]) && /Awaiting foster for stray period/.test(L6.neos[0]), '8 weeks with one of two for euthanasia: the one left is a single');
    const table = (age, reason, n, id) => page.evaluate(([age, reason, n, id]) => { state.animals = []; const a = makeAnimal({ animalId: '900400', species: 'cat', location: 'Cat transport' }); a.checklist = 'queen'; a.nextStep = 'Awaiting sort';
      a.kc = { litterAge: age, reason, neos: Array.from({ length: n }, (_, i) => ({ id: '90041' + i, sex: 'F', health: 'Healthy', weight: '600 g' })) }; if(id) a.tt = 'YES'; state.animals.push(a); saveShift(); return neoNotesFor(a)[0].text; }, [age, reason, n, id]);
    for (const age of ['8', '10', '16']) {
      const x = await table(age, 'Stray (no ID)', 1);
      t.ok(/Next step in pathway: Awaiting sort/.test(x) && /Substatus: Awaiting foster for stray period/.test(x) && /Substatus: Physical exam at surgery/.test(x), age + ' weeks, a single stray neo: Awaiting sort with the stray-period substatus');
      const two = await table(age, 'Stray (no ID)', 2);
      t.ok(/Next step in pathway: Awaiting foster\b/.test(two) && !/stray period/.test(two), age + ' weeks, a stray pair: Awaiting foster');
    }
    const stray = await table('7', 'Stray (no ID)', 1);
    t.ok(/Next step in pathway: Awaiting foster\b/.test(stray) && !/stray period|quarantine/.test(stray), 'a single stray neo of 6-7 weeks: Awaiting foster');
    const oneSur = await table('10', 'Surrender', 1);
    t.ok(/Next step in pathway: Awaiting foster\b/.test(oneSur) && /quarantine period/.test(oneSur) && !/stray period/.test(oneSur), 'a single surrendered neo: quarantine period, never stray period');
    const left = await page.evaluate(() => { const a = state.animals[0]; a.kc = { litterAge: '10', reason: 'Stray (no ID)', neos: [{ id: '900421', health: 'Healthy' }, { id: '900422', health: 'Unhealthy', euth: true }] }; return neoNotesFor(a)[0].text; });
    t.ok(/Substatus: Awaiting foster for stray period/.test(left), 'one neo left after euthanasia counts as a single');
    const sur = await table('6', 'Surrender', 2);
    t.ok(/Next step in pathway: Awaiting foster/.test(sur) && /Substatus: Awaiting foster during quarantine period/.test(sur) && /Substatus: Physical exam at surgery/.test(sur), 'surrendered, 6 weeks or more: Awaiting foster with the quarantine substatus');
    for (const reason of ['Surrender', 'Stray (no ID)']) for (const age of ['1', '3', '5.5', '40 days']) {
      const x = await table(age, reason, 2);
      t.ok(/Next step in pathway: Awaiting sort/.test(x) && !/Awaiting foster|quarantine/.test(x), reason + ', ' + age + ': under 6 weeks never goes to foster');
    }
    const typed = await table('7', 'surrender - owner moving', 1);
    t.ok(/Substatus: Awaiting foster during quarantine period/.test(typed), 'a typed surrender history still counts as a surrender');
    const old = await table('20', 'Stray (no ID)', 2);
    t.ok(/Next step in pathway: Awaiting sort/.test(old) && /Physical exam at surgery/.test(old), 'over 16 weeks: Awaiting sort');
    const owned = await table('7', 'Stray (with ID)', 2);
    t.ok(/Next step in pathway: Awaiting sort/.test(owned) && /Confirm with management/.test(owned), 'mum has ID: stays onsite, confirm with management');
    const lamp = await page.evaluate(() => ['uvLamp', 'litterWood'].map(w => { const a = state.animals[0]; a.kc = { litterAge: '7', reason: 'Stray (no ID)', neos: [{ id: '900411', health: 'Healthy', weight: '600 g' }] }; a.tt = ''; a.uvLamp = ''; if (w === 'uvLamp') a.uvLamp = 'POSITIVE'; else a.kc.litterWood = 'POSITIVE'; return neoNotesFor(a)[0].text; }));
    t.ok(lamp.every(x => /Next step in pathway: Awaiting sort/.test(x) && !/Awaiting foster/.test(x)), "Wood's lamp positive (mum or litter): the neos stay with mum");
    sent.length = 0;
    await page.evaluate(() => { const a = state.animals[0]; a.uvLamp = ''; a.kc = { litterAge: '3', neos: [{ id: '900501', health: 'Healthy', weight: '300 g' }] }; a.registered = true; saveShift(); aaSendNeos(a); }); await page.waitForTimeout(1200);
    const yb = sent.find(x => x.animal_id === '900501');
    t.ok(yb && !yb.payload.priority, 'a neo under 6 weeks is not sent as PRIORITY: ' + JSON.stringify(yb && yb.payload.priority));
    L6 = await litter(''); t.ok(/Awaiting sort/.test(L6.neos[0]), 'no age typed: follows the queen');
    // a heavy neo (800 g) has no PE at the intake, so at 6 weeks or older it still carries the substatus
    const heavy = age => page.evaluate((age) => { const a = state.animals[0]; a.kc.litterAge = age; a.kc.neos = [{ id: '900301', sex: 'F', health: 'Healthy', weight: '800 g' }]; return neoNotesFor(a)[0].text; }, age);
    t.ok(/Substatus: Physical exam at surgery/.test(await heavy('6')), 'every neo carries the substatus, whatever its weight (6 weeks)');
    t.ok(/Substatus: Physical exam at surgery/.test(await heavy('3')), 'and at any age: a neo never has the full exam');
    sent.length = 0;
    await page.evaluate(() => { const a = state.animals[0]; a.kc.litterAge = '6'; a.registered = true; saveShift(); aaSendNeos(a); }); await page.waitForTimeout(1200);
    const nb = sent.find(x => x.animal_id === '900301');
    t.ok(nb && nb.payload.priority === true, 'a neo awaiting foster is sent as a PRIORITY card: ' + JSON.stringify(nb && nb.payload.priority));

    // ---- 750 g and over: kitten intake by choice ----
    const k = (age, reason, litter) => page.evaluate(({ age, reason, litter }) => {
      state.animals = []; const a = makeAnimal({ animalId: '900200', species: 'cat', location: 'Cat transport' });
      a.checklist = 'kitten'; a.weight = '900 g'; a.kc = { reason, health: 'healthy', age, litter }; state.animals.push(a); saveShift(); openExam(a.id);
    }, { age, reason, litter });
    const read = () => page.evaluate(() => { const a = state.animals[0]; return { intake: usesIntakeForm(a), step: a.nextStep, pe: peAtSxOn(a), plan: ongoingText(a), note: assembleNote(a), sub: kittenPathway(a).substatus }; });
    await k('12', 'Stray (no ID)', 'single');
    let r = await read();
    t.ok(!r.intake && await page.locator('#fld_shortIntake').count() === 1 && !(await page.isChecked('#fld_shortIntake')), 'from 750 g the full PE is still the default, with a tick offered');
    await page.check('#fld_shortIntake'); await page.waitForTimeout(300);
    r = await read();
    t.ok(r.intake && r.pe && /KITTEN INTAKE/.test(r.note) && /Physical exam at surgery/.test(r.note), 'ticked: kitten intake with the Physical exam at surgery substatus');
    t.ok(r.step === 'Awaiting sort' && r.sub === 'Awaiting foster for stray period' && /Full physical exam under GA at surgery\./.test(r.plan) && !/Desex at due out/.test(r.plan), '8-16 week single stray: foster for the stray period, not desex at due out: ' + r.plan);
    await k('12', 'Surrender', 'single'); await page.check('#fld_shortIntake'); r = await read();
    t.ok(r.step === 'Awaiting foster' && /quarantine period/.test(r.note) && !/Desex at due out/.test(r.plan), 'surrender: foster during quarantine');
    await k('20', 'Stray (no ID)', ''); await page.check('#fld_shortIntake'); r = await read();
    t.ok(r.step === 'Awaiting sort' && /Desex at due out\./.test(r.plan) && /Full physical exam under GA at surgery\./.test(r.plan), 'over 16 weeks: desex at due out: ' + r.plan);
    await page.uncheck('#fld_shortIntake'); await page.waitForTimeout(300); r = await read();
    t.ok(!r.intake && !/KITTEN INTAKE/.test(r.note) && r.step === '', 'unticking goes back to the full PE');
    t.ok(errs.length === 0, 'no page errors: ' + errs.join('; '));
  } finally { await browser.close(); }
  t.done();
})();
