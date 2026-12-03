// Court hold in the shift tools: a dog opened from the dashboard, the next check scheduled on Register, and the ezyVet reminder. Fictional dogs.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const t = require('./check')('court-hold-tools');
const ROOT = path.resolve(__dirname, '..'), ORIGIN = 'https://ldh.test';
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext();
  const sent = []; let confirmAnswer = true; const asked = []; let failDone = false;
  await ctx.route(ORIGIN + '/**', route => {
    const p = path.join(ROOT, decodeURIComponent(new URL(route.request().url()).pathname));
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) return route.fulfill({ status: 404, body: '' });
    route.fulfill({ status: 200, contentType: p.endsWith('.html') ? 'text/html' : 'application/javascript', body: fs.readFileSync(p) });
  });
  await ctx.route(r => !r.toString().startsWith(ORIGIN), route => {
    let b = null; try { b = JSON.parse(route.request().postData()); } catch (e) { /* none */ }
    if (b && b.court_done) { if (failDone) return route.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{"error":"x"}' }); sent.push(b.court_done); }
    route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{"ok":true,"done":[],"pending":[]}' });
  });
  await ctx.addInitScript(() => { localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 't'); localStorage.setItem('ldh_processing_vetinit_v1', 'jx'); localStorage.setItem('ldh_processing_vetinit_v1_day', new Date().toLocaleDateString('en-CA'));
    localStorage.setItem('ldh_sickinjured_vetinit_v1', 'jx'); localStorage.setItem('ldh_sickinjured_vetinit_v1_day', new Date().toLocaleDateString('en-CA')); });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => { asked.push(d.message()); confirmAnswer ? d.accept() : d.dismiss(); });
  const items = [{ id: 'FICT1', location: '', problem: '', court: true, kind: 'visual' }, { id: 'FICT2', location: '', problem: '', court: true, kind: 'pe' }, { id: 'NOTCOURT', location: 'x', problem: 'y' }];
  const iso = new Date().toLocaleDateString('en-CA');
  try {
    // ---- hand-off into Processing ----
    await page.goto(ORIGIN + '/processing.html?items=' + encodeURIComponent(JSON.stringify(items))); await page.waitForTimeout(700);
    let animals = await page.evaluate(() => state.animals.map(a => ({ id: a.animalId, tpl: a.template, species: a.species, visualOnly: a.visualOnly })));
    t.ok(animals.length === 2 && animals.every(a => a.tpl === '28day' && a.species === 'dog') && animals.find(a => a.id === 'FICT1').visualOnly === true && animals.find(a => a.id === 'FICT2').visualOnly === false, 'the dogs arrive as 28-day checks (visual or full PE); other items are ignored: ' + JSON.stringify(animals));
    t.ok(!/items=/.test(page.url()), 'the address is cleared so a refresh does not add them again');
    await page.reload(); await page.waitForTimeout(500);
    t.ok(await page.evaluate(() => state.animals.length) === 2, 'a refresh keeps two, not four');
    await page.goto(ORIGIN + '/processing.html?items=' + encodeURIComponent(JSON.stringify(items.slice(0, 1)))); await page.waitForTimeout(600);
    t.ok(await page.evaluate(() => state.animals.filter(a => a.animalId === 'FICT1').length) === 1, 'a dog already on the list is not added twice');

    // ---- register: next check + ezyVet ----
    await page.evaluate(() => { document.querySelectorAll('#startShiftModal').forEach(e => e.remove()); const a = state.animals.find(x => x.animalId === 'FICT1'); openExam(a.id); });
    asked.length = 0; sent.length = 0;
    await page.click('#markDoneBtn'); await page.waitForTimeout(900);
    t.ok(sent.length === 1 && sent[0].tag === 'FICT1' && sent[0].done_date === iso, 'Register tells the dashboard the check was done today: ' + JSON.stringify(sent));
    t.ok(asked.some(m => /ezyVet/.test(m)) && await page.evaluate(() => state.animals.find(a => a.animalId === 'FICT1').ezyCharged) === true, 'it asks about ezyVet and OK records charged');
    t.ok(await page.locator('#ezyChargedChk').isChecked(), 'the Charged in ezyVet tick shows, ticked');
    await page.uncheck('#ezyChargedChk'); await page.waitForTimeout(200);
    t.ok(await page.evaluate(() => state.animals.find(a => a.animalId === 'FICT1').ezyCharged) === false, 'the tick can be undone');
    // second dog: say not charged
    confirmAnswer = false;
    await page.evaluate(() => { openExam(state.animals.find(x => x.animalId === 'FICT2').id); });
    await page.click('#markDoneBtn'); await page.waitForTimeout(900);
    t.ok(await page.evaluate(() => state.animals.find(a => a.animalId === 'FICT2').ezyCharged) === false, 'Cancel records not charged');
    const end = await page.evaluate(() => aaEndCheckHtml());
    t.ok(/Not charged in ezyVet yet/.test(end) && /FICT1/.test(end) && /FICT2/.test(end), 'the end-of-day check lists both: ' + end.replace(/<[^>]+>/g, ' ').slice(-160));
    // a send that fails is retried
    failDone = true; sent.length = 0;
    await page.evaluate(() => { const a = state.animals.find(x => x.animalId === 'FICT2'); a.registered = false; a.courtDoneFor = ''; saveShift(); openExam(a.id); });
    await page.click('#markDoneBtn'); await page.waitForTimeout(900);
    t.ok(await page.evaluate(() => state.animals.find(a => a.animalId === 'FICT2').courtDoneFor) !== iso, 'a failed send is not marked sent');
    failDone = false;
    await page.evaluate(() => CourtTools.catchUp(state.animals, saveShift)); await page.waitForTimeout(800);
    t.ok(sent.some(s => s.tag === 'FICT2') && await page.evaluate(() => state.animals.find(a => a.animalId === 'FICT2').courtDoneFor) === iso, 'catch-up sends it later');
    // old animals (no answer stored) are never listed
    t.ok(await page.evaluate(() => { const a = makeAnimal({ animalId: 'OLD1', species: 'dog' }); a.template = '28day'; a.registered = true; return CourtTools.ezyPending([a]).length; }) === 0, 'an animal registered before this existed is not listed');
    t.ok(errs.length === 0, 'Processing: no page errors: ' + errs.join('; '));

    // ---- Sick & Injured: Court Hold status and the 28-day template ----
    await page.goto(ORIGIN + '/sick-injured.html'); await page.waitForTimeout(500);
    confirmAnswer = false; asked.length = 0; sent.length = 0;
    await page.evaluate(() => { document.querySelectorAll('#startShiftModal').forEach(e => e.remove());
      const a = makeAnimal({ animalId: 'CZT945', location: 'Pound 4 / 13', status: 'Court Hold', species: 'dog' }); state.animals.push(a);
      const b = makeAnimal({ animalId: 'PLAIN1', location: 'Pound 1 / 1', status: 'Stray', species: 'dog' }); state.animals.push(b); saveShift(); openExam(a.id); });
    await page.click('#markDoneBtn'); await page.waitForTimeout(900);
    t.ok(asked.some(m => /ezyVet/.test(m)) && await page.evaluate(() => state.animals.find(a => a.animalId === 'CZT945').ezyCharged) === false, 'S&I: a Court Hold animal asks about ezyVet');
    t.ok(sent.length === 0, 'and a plain revisit does not schedule a court hold check');
    asked.length = 0;
    await page.evaluate(() => { openExam(state.animals.find(x => x.animalId === 'PLAIN1').id); });
    await page.click('#markDoneBtn'); await page.waitForTimeout(700);
    t.ok(!asked.some(m => /ezyVet/.test(m)), 'S&I: other animals are not asked');
    t.ok(/Not charged in ezyVet yet/.test(await page.evaluate(() => aaEndCheckHtml())) && /CZT945/.test(await page.evaluate(() => aaEndCheckHtml())), 'S&I end-of-day check lists the uncharged one');
    t.ok(errs.length === 0, 'S&I: no page errors: ' + errs.join('; '));
  } finally { await browser.close(); }
  t.done();
})();
