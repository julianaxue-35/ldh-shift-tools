// A case picked up on the dashboard keeps its urgency: Emergency on top, Urgent next, routine and revisits by room. Fictional data.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const t = require('./check')('si-pickup-urgency');
const ROOT = path.resolve(__dirname, '..'), ORIGIN = 'https://ldh.test';
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext();
  await ctx.route(ORIGIN + '/**', route => {
    const p = path.join(ROOT, decodeURIComponent(new URL(route.request().url()).pathname));
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) return route.fulfill({ status: 404, body: '' });
    route.fulfill({ status: 200, contentType: p.endsWith('.html') ? 'text/html' : 'application/javascript', body: fs.readFileSync(p) });
  });
  await ctx.route(r => !r.toString().startsWith(ORIGIN), route => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{"ok":true,"done":[]}' }));
  await ctx.addInitScript(() => { localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 't'); });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
  const url = items => ORIGIN + '/sick-injured.html?items=' + encodeURIComponent(JSON.stringify(items));
  const groups = () => page.$$eval('#animalList .room-group', gs => gs.map(g => g.querySelector('.room-group-hdr span').textContent + ': ' + [...g.querySelectorAll('.animal-card .info b')].map(b => (b.textContent.match(/F-\w+/) || [''])[0]).join(' ')));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const it = (id, location, tier) => Object.assign({ id, location, problem: 'test ' + id + (tier || '') }, tier ? { tier } : {});

  // an animal already on the revisit list, saved before this change (no tier)
  await page.goto(ORIGIN + '/sick-injured.html');
  await page.evaluate(() => { state.animals.push(makeAnimal({ animalId: 'F-OLD', location: 'Cat Room/1' }), makeAnimal({ animalId: 'F-REV', location: 'Cat Room/2' })); saveShift(); });
  await page.goto(url([it('F-R', 'Annex/1', 'routine'), it('F-U2', 'Dog Ward/2', 'urgent'), it('F-E', 'Dog Ward/9', 'red_flag'), it('F-U1', 'Annex/3', 'urgent'), it('F-REV', 'Cat Room/2', 'urgent'), it('F-NOTIER', 'Annex/4')]));
  await page.waitForTimeout(500);
  let g = await groups();
  t.ok(same(g, ['🔴 Emergency: F-E', '🟠 Urgent: F-U1 F-REV F-U2', 'Annex: F-R F-NOTIER', 'Cat Room: F-OLD']) || same(g, ['🔴 Emergency: F-E', '🟠 Urgent: F-U1 F-REV F-U2', 'Annex: F-R F-NOTIER', 'Cat Room: F-OLD']), 'Emergency, then Urgent by room, then rooms; the revisit moved up, once: ' + JSON.stringify(g));

  // a higher level raises it, a lower or missing one never lowers it
  await page.goto(url([it('F-REV', 'Cat Room/2', 'red_flag'), it('F-E', 'Dog Ward/9', 'routine'), it('F-U1', 'Annex/3')]));
  await page.waitForTimeout(500);
  g = await groups();
  t.ok(g[0] === '🔴 Emergency: F-REV F-E' && g[1] === '🟠 Urgent: F-U1 F-U2', 'the higher level wins: ' + JSON.stringify(g));

  // registered animals leave their section
  await page.evaluate(() => { state.animals.find(a => a.animalId === 'F-E').registered = true; saveShift(); renderShiftList(); });
  g = await groups();
  t.ok(g[0] === '🔴 Emergency: F-REV', 'a registered animal is no longer under Emergency: ' + JSON.stringify(g));
  const done = await page.$$eval('#completedTabList .room-group-hdr span:first-child', s => s.map(x => x.textContent).join());
  t.ok(done === 'Dog Ward', 'Completed stays grouped by room: ' + done);
  t.ok(errs.length === 0, 'no page errors: ' + errs.join('; '));
  await browser.close(); t.done();
})();
