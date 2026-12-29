// A label or chart that failed to reach the nurses (no internet) is listed in the Share card and End-of-shift check, with Resend.
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('nurse-resend-list');
(async () => {
  const browser = await chromium.launch();
  for (const tool of ['processing', 'sick-injured', 'surgery']) {
    const src = tool;
    const ctx = await browser.newContext(); let down = true; const posts = [];
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, GET, OPTIONS' };
    await ctx.route('**/*', async route => {
      const url = route.request().url();
      if (url.startsWith('file:')) return route.continue();
      if (!url.includes('/functions/v1/clever-endpoint')) return route.abort();
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (down) return route.abort();
      let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
      if (b.nurse_label) posts.push(b.nurse_label);
      route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"ok":true,"pending":[]}' });
    });
    await ctx.addInitScript(() => { localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 'test'); });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
    await page.goto('file://' + path.resolve(__dirname, '../' + tool + '.html')); await page.waitForTimeout(500);
    // fictional animals: one saved chart, one "label only" send that was never saved; sharing with the AA is off
    await page.evaluate(async src => {
      const meds = () => MedChart.parseMedPlan('gabapentin 0.25ml po bid for 4 days').map(m => Object.assign(m, { nurseSend: true }));
      const base = { sourceTool: src, createdAt: new Date().toISOString(), location: 'Cat Room 1', vetInCharge: 'JX', startOption: 'tomorrow' };
      MedChart.addChart(Object.assign({ id: 'c1', sourceAnimalId: 'x', animalId: 'FICT-1', meds: meds() }, base));
      await MedChart.sendLabelsToNurse(MedChart.loadCharts()[0]);
      await MedChart.sendLabelsToNurse(Object.assign({ id: 'tmp', animalId: 'FICT-2', meds: meds() }, base));
    }, src);
    await page.reload(); await page.waitForTimeout(500);
    const list = page.locator('#nursePendingList');
    const text = async () => (await list.textContent()) || '';
    t.ok(/FICT-1/.test(await text()) && /FICT-2/.test(await text()), tool + ': both failed labels are listed after a reload: ' + await text());
    if (tool !== 'surgery') {
      const end = await page.evaluate(() => aaEndCheckHtml());
      t.ok(/FICT-1/.test(end) && /FICT-2/.test(end), tool + ': End-of-shift check names them');
    }
    down = false;
    for (let i = 0; i < 2; i++) { await list.locator('button:has-text("Resend")').first().evaluate(b => b.click()); await page.waitForTimeout(400); }
    t.ok(posts.map(p => p.animal_id).sort().join() === 'FICT-1,FICT-2', tool + ': Resend sends each one: ' + posts.map(p => p.animal_id));
    t.ok((await text()).trim() === '', tool + ': the list clears once sent: ' + await text());
    t.ok(!errs.length, tool + ': no page errors ' + errs.join('; '));
    await ctx.close();
  }
  await browser.close(); t.done();
})();
