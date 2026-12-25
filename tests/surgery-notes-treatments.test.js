// 2026-12-23: actual drug amounts, one Treatments block after waivers, FIV waiver, not-done reminder at Register.
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('surgery-notes-treatments');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  await ctx.addInitScript(() => {
    if (localStorage.getItem('__seeded')) return; localStorage.setItem('__seeded', '1');
    localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 'test');
    localStorage.setItem('ldh_processing_vetinit_v1', 'jx'); localStorage.setItem('ldh_processing_vetinit_v1_day', new Date().toLocaleDateString('en-CA'));
    localStorage.setItem('ldh_surgery_shift_v1', JSON.stringify([{ id: 'a1', animalId: 'T-FIV', species: 'cat', surgType: 'spey', weight: '4', location: 'CR1-7' }]));
    localStorage.setItem('ldh_surgery_shift_v1_date', new Date().toLocaleDateString('en-AU', { day: '2-digit', month: 'short', year: 'numeric' }));
  });
  await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  const dialogs = []; let answer = true; page.on('dialog', d => { dialogs.push(d.message()); answer ? d.accept() : d.dismiss(); });
  try {
    await page.goto('file://' + path.resolve(__dirname, '../surgery.html'));
    await page.waitForTimeout(500);
    const note = () => page.evaluate(() => assembleNote(state.animals[0]));
    await page.evaluate(() => openExam('a1'));
    await page.waitForSelector('#fld_location');
    t.ok(/Treatments given: No treatment is due/.test(await note()), 'nothing due');
    await page.evaluate(() => { const a = state.animals[0]; Object.assign(a.needs, {vacc:true, worm:true, fiv:true, chip:true, flea:true, hc:true});
      a.vaccGiven = true; a.wormGiven = true;
      ['bupi-ip','alfax-pre','alfax-intra','melox-sc','atipamezole','zmd'].forEach(k => a.ticks[k] = {done:true, time:'10:00'}); saveShift(); openExam('a1'); });
    let n = await note();
    t.ok(/Waivers: -\n\nTreatments given:\n- Vaccination: Tricat F3, given\n- Flea treatment: NOT DONE\n- Worming: given\n- FIV test: NOT DONE\n- Microchip: NOT DONE\n\nPaperwork by/.test(n), 'block sits between waivers and paperwork');
    t.ok(!/Desexing Status|WAIVERS:|\nTreatments: |Next step in pathway|Procedures required|REQUIRED —/.test(n) && /Rehoming category/.test(n), 'removed lines are gone');
    t.ok(await page.$$eval('#fld_hcDesexKnown,#fld_hcWaivers,#fld_hcTreatments,#fld_hcNextStep,#fld_hcProcedures', e => e.length) === 0, 'removed boxes are gone');
    t.ok(/Meloxicam SC \(10:00\) — 0\.16mL SC/.test(n), 'blank melox = calculated');
    t.ok(/Alfaxalone top-up \(10:00\) — amount NOT RECORDED/.test(n) && /Bupivacaine IP splash \(10:00\) — amount NOT RECORDED/.test(n), 'blank range drugs say not recorded');
    answer = false; dialogs.length = 0; await page.click('#markDoneBtn'); await page.waitForTimeout(200);
    t.ok(/Alfaxalone top-up — record the amount given/.test(dialogs[0] || '') && /Bupivacaine IP splash — record/.test(dialogs[0]), 'Register prompts to record them');
    for (const [f, v] of [['alfaxPreMl','0.35'],['alfaxIntraMl','0.2'],['bupiMl','0.9'],['meloxScMl','0.15'],['atipMl','0.18']]) {
      await page.evaluate(([f, v]) => { const el = document.getElementById('fld_' + f); el.value = v; el.dispatchEvent(new Event('change')); }, [f, v]);
    }
    n = await note();
    t.ok(/Alfaxalone IV \(if light\) \(10:00\) — 0\.35mL IV \(given\)/.test(n), 'alfax pre');
    t.ok(/Alfaxalone top-up \(10:00\) — 0\.2mL IV \(given\)/.test(n), 'alfax top-up');
    t.ok(/Bupivacaine IP splash \(10:00\) — 0\.9mL \(given\)/.test(n), 'bupivacaine');
    t.ok(/Meloxicam SC \(10:00\) — 0\.15mL SC \(given\)/.test(n), 'melox');
    t.ok(/Atipamezole IM \(reversal\) \(10:00\) — 0\.18mL IM \(given\)/.test(n) && !/Atipamezole given:|top-up given:/.test(n), 'atipamezole, no duplicate lines');
    await page.selectOption('#fld_fivResult', 'POSITIVE'); await page.waitForTimeout(200);
    n = await note();
    t.ok(/Waivers: .*Feline Immunodeficiency Virus/.test(n) && /FIV test: done — POSITIVE/.test(n), 'FIV waiver added');
    await page.selectOption('#fld_fivResult', 'NEGATIVE'); await page.waitForTimeout(200);
    t.ok(!/Feline Immunodeficiency Virus/.test(await note()), 'and removed when the result changes');
    answer = false; dialogs.length = 0; await page.click('#markDoneBtn'); await page.waitForTimeout(200);
    t.ok(/Microchip — NOT DONE/.test(dialogs[0] || '') && /Flea treatment — NOT DONE/.test(dialogs[0]) && !/Worming|record the amount/.test(dialogs[0]), 'Register warns about what is not done');
    t.ok(await page.evaluate(() => !state.animals[0].registered), 'Cancel keeps it unregistered');
    t.ok(errors.length === 0, 'no page errors: ' + errors.join('; '));
  } finally { await browser.close(); }
  t.done();
})().catch(e => { console.error(e); process.exit(1); });
