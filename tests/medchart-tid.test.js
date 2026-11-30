// Three times daily (TID): read from the plan, three rows per day on that chart only, all three doses on weekends. Fictional data.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const t = require('./check')('medchart-tid');
const ROOT = path.resolve(__dirname, '..');
(async () => {
  const template = execFileSync('unzip', ['-p', path.join(ROOT, 'template/medication-chart-template.xlsx'), 'xl/worksheets/sheet1.xml']).toString();
  const browser = await chromium.launch(); const ctx = await browser.newContext();
  await ctx.addInitScript(() => localStorage.setItem('ldhGateOk_v2', '1'));
  await ctx.route('**/*', r => { const u = new URL(r.request().url()); if (u.protocol === 'file:') return r.continue(); const p = path.join(ROOT, decodeURIComponent(u.pathname)); if (u.host !== 'ldh.test' || !fs.existsSync(p)) return r.abort(); r.fulfill({ status: 200, contentType: p.endsWith('.html') ? 'text/html' : p.endsWith('.js') ? 'application/javascript' : 'application/octet-stream', body: fs.readFileSync(p) }); });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('https://ldh.test/medication-charts.html'); await page.waitForTimeout(300);

  for (const s of ['gabapentin 0.3ml PO TID for 3 days', 'gabapentin 0.3ml t.i.d. for 3 days', 'gabapentin 0.3ml three times daily for 3 days', 'gabapentin 0.3ml three times a day x 3 days', 'gabapentin 0.3ml q8h for 3 days', 'gabapentin 0.3ml every 8 hours for 3 days', 'gabapentin 0.3ml TDS for 3 days']) {
    const r = await page.evaluate(x => { const m = MedChart.parseMedPlan(x)[0]; return [m.freq, m.labelText, m.warnings.join()]; }, s);
    t.ok(r[0] === 'TID' && !/Frequency/.test(r[2]) && (/three times daily|TID|t\.i\.d|three times|q8h|8 hours|TDS/i.test(r[1])), 'TID: ' + s + ' -> ' + r[0]);
  }
  t.ok(await page.evaluate(() => /three times daily/.test(MedChart.parseMedPlan('gabapentin 0.3ml PO TID for 3 days')[0].labelText)), 'the label says three times daily');
  t.ok(await page.evaluate(() => ['meloxicam 0.1ml PO TID for 3 days', 'fluoxetine 1 tablet PO TID for 3 days'].every(s => { const m = MedChart.parseMedPlan(s, 'dog')[0]; return m.freq === 'SID' && /once daily only/.test(m.warnings.join()); })), 'meloxicam and fluoxetine stay once daily, with the warning');
  const g = await page.evaluate(() => MedChart.computeGrid({ freq: 'TID', days: 2, startSlot: 'AM' }, 0));
  t.ok([g.am, g.mid, g.pm].every(x => x.slice(0, 4).join('|') === '◯|◯|R/C|'), 'TID is charted AM, midday and PM, recheck after: ' + JSON.stringify(g));

  // exported sheet. 28 Nov 2026 is a Saturday.
  const sheet = meds => page.evaluate(([x, meds]) => MedChart.patchSheetXml(x, { animalId: 'FICT-1', createdAt: '2026-11-28T09:00:00', startOption: 'today', meds }), [template, meds]);
  const cell = (xml, ref) => { const m = xml.match(new RegExp('<c r="' + ref + '"[^>]*?(?:/>|>([\\s\\S]*?)</c>)')); return !m || !m[1] ? '' : m[1].replace(/<[^>]+>/g, ''); };
  const med = (freq) => ({ drugLabel: freq + ' drug', doseText: '1ml', freq, route: 'PO', days: 14, startSlot: 'AM' });
  const x = await sheet([med('TID'), med('BID')]);
  t.ok([16, 17, 18].map(r => cell(x, 'D' + r)).join('|') === '◯|◯|◯', 'Saturday: all three TID doses');
  t.ok([16, 17, 18].map(r => cell(x, 'G' + r)).join('|') === '◯||—', 'Saturday: the twice-daily drug is unchanged, midday blank');
  t.ok([22, 23, 24].map(r => cell(x, 'G' + r)).join('|') === '◯||◯', 'Monday: twice daily in AM and PM');
  t.ok(cell(x, 'A16') && cell(x, 'A19') === String(Number(cell(x, 'A16')) + 1) && cell(x, 'A55') === String(Number(cell(x, 'A16')) + 13), 'one date every three rows, 14 days');
  t.ok(cell(x, 'B16') === 'AM\nMID\nPM' && cell(x, 'C13') === 'Freq: three times daily', 'rows are labelled and the box says three times daily');
  t.ok(x.includes('<mergeCell ref="A16:A18"/>') && x.includes('<mergeCell ref="U55:U57"/>') && !x.includes('<mergeCell ref="A16:A17"/>'), 'date and sign columns span the three rows');
  const rows = [...x.matchAll(/<row r="(\d+)"/g)].map(m => +m[1]);
  t.ok(rows.every((r, i) => !i || r > rows[i - 1]) && rows.includes(57), 'rows stay in order, grid ends at 57');
  t.ok([...x.matchAll(/<c r="[A-Z]+(\d+)"/g)].length === new Set([...x.matchAll(/<c r="([A-Z]+\d+)"/g)].map(m => m[1])).size, 'no cell address is used twice');
  t.ok(!/<row r="(1[6-9]|[2-5]\d)"[^>]*>(?:(?!<\/row>).)*<f>/s.test(x), 'no leftover formulas in the grid');
  t.ok(x.includes('sqref="D19"'), 'recheck highlighting follows the AM rows');
  const y = await sheet([med('BID')]);
  t.ok(y.includes('<mergeCell ref="A16:A17"/>') && !y.includes('<row r="57"') && cell(y, 'B16') === 'AM\nPM', 'charts without TID keep the two-row layout');
  // whole workbook, with the print area following each sheet
  const areas = await page.evaluate(async ([meds1, meds2]) => {
    const blob = await MedChart.buildWorkbook([{ animalId: 'A', meds: meds1 }, { animalId: 'B', meds: meds2 }]);
    const zip = await JSZip.loadAsync(blob); return (await zip.file('xl/workbook.xml').async('string')).match(/\$U\$\d+/g).join();
  }, [[med('TID')], [med('SID')]]);
  t.ok(areas === '$U$57,$U$43', 'print area: ' + areas);
  // the frequency picker offers TID
  await page.evaluate(() => { const meds = MedChart.parseMedPlan('gabapentin 0.25ml po TID for 4 days'); MedChart.saveCharts([{ id: 'c1', sourceAnimalId: 'x', sourceTool: 'surgery', createdAt: new Date().toISOString(), animalId: 'FICT', meds }]); });
  await page.reload(); await page.waitForSelector('[data-chartid="c1"]'); await page.click('[data-edit="c1"]');
  t.ok(await page.isChecked('input[name="ec_freq_0"][value="TID"]'), 'the Edit form shows TID ticked');
  for (const f of ['medication-charts.html', 'sick-injured.html', 'processing.html']) {
    const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
    t.ok((s.match(/value="TID"/g) || []).length === (s.match(/value="EOD" \$\{m\.freq/g) || []).length, f + ': every frequency picker has TID');
  }
  t.ok(errs.length === 0, 'no page errors: ' + errs.join('; '));
  await browser.close(); t.done();
})();
