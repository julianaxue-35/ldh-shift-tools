// A medication instruction broken mid-sentence by the reminder import is rejoined; separate medications stay on separate lines.
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('med-line-wrap');
(async () => {
  const browser = await chromium.launch();
  for (const file of ['sick-injured.html', 'processing.html']) {
    const L = file + ': ', ctx = await browser.newContext();
    await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    const p = await ctx.newPage(); p.on('dialog', d => d.accept());
    await p.goto('file://' + path.resolve(__dirname, '..', file)); await p.waitForTimeout(500);
    const join = (s) => p.evaluate((x) => reflowMedText(x), s);
    const photo = await join('1. start on doxy 100mg: give 4\ntablets orally once daily, review in 5 days\n2. added prokolin 7ml PO BID for 3d (recheck\n29/12)');
    t.ok(photo === '1. start on doxy 100mg: give 4 tablets orally once daily, review in 5 days\n2. added prokolin 7ml PO BID for 3d (recheck 29/12)', L + 'the two broken lines from her photo are rejoined: ' + JSON.stringify(photo));
    for (const [a, b] of [['meloxicam 1.5mg/ml: give', '2ml PO SID'], ['gabapentin 100mg: give 1', 'capsule PO BID'], ['clavulox 250mg PO BID (start', 'tomorrow)'], ['doxy 100mg PO SID, recheck', '29/12']]) {
      const out = await join(a + '\n' + b);
      t.ok(out === a + ' ' + b, L + 'rejoined: ' + JSON.stringify(out));
    }
    for (const s of ['Gabapentin 100mg PO BID\nMeloxicam 1ml PO SID', '1. doxy 100mg SID (recheck 29/12)\n2. prokolin 7ml BID', 'Drontal 2 tablets\n3. Frontline']) {
      t.ok((await join(s)) === s, L + 'separate medications stay apart: ' + JSON.stringify(s));
    }
    const mgkg = await p.evaluate(() => MedChart.annotateMgPerKg(reflowMedText('doxy 100mg: give 4\ntablets orally once daily'), '39', 'dog'));
    t.ok(/10\.\d+mg\/kg/.test(mgkg), L + 'mg/kg counts all 4 tablets once rejoined: ' + mgkg);
    await ctx.close();
  }
  await browser.close();
  t.done();
})();
