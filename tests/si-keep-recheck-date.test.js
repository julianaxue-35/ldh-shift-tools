// Sick & Injured: a course carried over from the last consult keeps its recheck date; only new or changed lines are dated from today.
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('si-keep-recheck-date');
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext();
  await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await ctx.addInitScript(() => { localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 'test'); });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
  await page.goto('file://' + path.resolve(__dirname, '../sick-injured.html')); await page.waitForTimeout(500);
  // fictional animal; the old course was started a few days ago, so its date is earlier than a new 7-day course would be
  const old = await page.evaluate(() => {
    const d = new Date(); d.setDate(d.getDate() + 4); const due = d.getDate() + '/' + (d.getMonth() + 1);
    const line = 'doxybrom 0.1ml PO BID for 7 days (recheck ' + due + ')';
    const m = document.getElementById('startShiftModal'); if (m) m.remove();
    const a = makeAnimal({ animalId: 'FICT-1', location: 'Cat Room 1', weight: '4', noteText: 'Reason / History:\nsneezing\nAssessment:\nCIRDC\nTreatment / Fees:\n' + line + '\nPathway:\nHold' });
    a.id = 'fict1'; state.animals.push(a); saveShift(); renderShiftList(); openExam('fict1');
    return { line, due };
  });
  const box = page.locator('#fld_treatment');
  t.ok((await box.inputValue()).includes('(recheck ' + old.due + ')'), 'the imported line arrives with its date');
  const dated = async () => (await box.inputValue()).split('\n').find(l => /doxybrom/i.test(l)) || '';
  await box.fill((await box.inputValue()) + '\nmeloxicam 0.2ml PO SID for 3 days'); await box.blur();
  t.ok((await dated()).includes('(recheck ' + old.due + ')') && !/\(recheck.*\(recheck/.test(await dated()), 'adding another medication leaves the old date alone: ' + await dated());
  t.ok(/meloxicam.*\(recheck \d+\/\d+\)/i.test(await box.inputValue()), 'the new medication is dated');
  await box.fill((await box.inputValue()).replace(/ \(recheck \d+\/\d+\)/, '')); await box.blur();
  t.ok((await dated()).includes('(recheck ' + old.due + ')'), 'a carried line that lost its mark gets the original date back: ' + await dated());
  await box.fill((await box.inputValue()).replace('for 7 days', 'for 14 days')); await box.blur();
  t.ok(/\(recheck \d+\/\d+\)/.test(await dated()) && !(await dated()).includes('(recheck ' + old.due + ')'), 'a changed course is re-dated: ' + await dated());
  await box.fill(old.line); await box.blur();
  await page.locator('button:has-text("Register medication chart")').first().click();
  t.ok((await page.locator('[data-mfield="days"]').first().inputValue()) === '3', 'the chart covers only the days left (due in 4 days, starting tomorrow)');
  await page.click('#saveChartBtn');
  const after = await page.evaluate(() => state.animals.find(a => a.id === 'fict1').treatment);
  t.ok(after.includes(old.due) && !new RegExp('review due (?!' + old.due + ')').test(after), 'saving a chart does not move the note\'s date: ' + after);
  t.ok(!errs.length, 'no page errors ' + errs.join('; '));
  await browser.close(); t.done();
})();
