// 2026-12-09: drug amounts are shown to 3 decimal places and never rounded up to 2 (a 1 kg cat's ZMD is 0.045 mL, not 0.05).
// Whether to round is the vet's or nurse's call. Capsule counts stay whole.
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('dose-decimals');
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext();
  await ctx.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await ctx.addInitScript(() => { localStorage.setItem('ldhGateOk_v2', '1'); });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  try {
    await page.goto('file://' + path.resolve(__dirname, '..', 'surgery.html')); await page.waitForTimeout(500);
    const r = await page.evaluate(() => {
      const c = calcDoses('1'), c3 = calcDoses('3.3'), a = x => normalizeAnimal(Object.assign({ animalId: 'T1', species: 'cat' }, x));
      return { zml: c.zml, zml3: c3.zml, bupren: c.bupren, melox: meloxSCDose(3.3, 'cat', false), oral: meloxOralDoseVal(4, 'dog'), atip: zmdAtipMl(a({ weight: '3' })),
        dogAtip: dogAtipMl(a({ species: 'dog', weight: '7' })), range: dogPremedRange('5.5'), propofol: propofolRange(1.7), premix: premixDoses('3.33').premix,
        mmm: mmmDoses('3.3', 'IM'), rab: rabMl(2.15, 0.1), gaba: gabaInfo(a({ weight: '4.55', gabaOn: true, gabaForm: 'liquid' })).doseText };
    });
    const is = (name, got, want) => t.ok(got === want, name + ' = ' + got + ' (want ' + want + ')');
    is('ZMD 1 kg cat', r.zml, 0.045); is('ZMD 3.3 kg', r.zml3, 0.148); is('buprenorphine 1 kg', r.bupren, 0.067);
    is('meloxicam SC cat 3.3 kg', r.melox, 0.132); is('oral meloxicam dog 4 kg', r.oral, 0.267);
    is('ZMD atipamezole 3 kg (half of 0.135)', r.atip, 0.068); is('dog atipamezole 7 kg stays as the printed chart', r.dogAtip, 0.04);
    is('dog premix low 5.5 kg', r.range.lo, 0.412); is('propofol 1.7 kg', r.propofol, '0.34–1.02'); is('cat premix 3.33 kg', r.premix, 0.333);
    is('methadone 3.3 kg', r.mmm.meth, 0.132); is('midazolam 3.3 kg', r.mmm.mida, 0.132); is('rabbit 2.15 kg', r.rab, 0.215);
    is('gabapentin liquid 4.55 kg', r.gaba, '0.228mL');
    const mgkg = await page.evaluate(() => [MedChart.annotateMgPerKg('Meloxicam 0.5mg/mL 0.3mL PO SID', '3', 'cat'), MedChart.annotateMgPerKg('Gabapentin 100mg PO BID', '4.5', 'cat')].join(' | '));
    t.ok(/\(0\.05mg\/kg\)/.test(mgkg) && /\(22\.22mg\/kg\)/.test(mgkg), 'mg/kg shown to 2 decimals: ' + mgkg);
    t.ok(errors.length === 0, 'no page errors: ' + errors.join('; '));
  } finally { await browser.close(); }
  t.done();
})();
