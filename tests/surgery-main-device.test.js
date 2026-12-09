// Surgery with sharing on: ONE main device (the one that loaded the booking spreadsheet) does all the sending to the Admission AA.
// Two stations on a fake shared cloud and a fake dashboard. Fictional animals only.
const { chromium } = require('playwright');
const path = require('path');
const t = require('./check')('surgery-main-device');
const FILE = 'file://' + path.resolve(__dirname, '..', 'surgery.html');
const FAKE = () => {   // replaces the supabase library: every call goes to the shared store in the test runner
  const call = (op, args) => window.__cloud(op, JSON.parse(JSON.stringify(args || {})));
  window.supabase = { createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'x' } } } }), signInWithPassword: async () => ({ error: null }), signOut: async () => ({}) },
    channel: () => { const ch = { on: () => ch, subscribe: () => ch }; return ch; }, removeChannel: () => {},
    rpc: (name, args) => call('rpc', Object.assign({ name }, args)).then(r => r),
    from: (table) => { const q = { _op: 'select', _f: {} };
      const api = { select: () => { q._op = 'select'; return api; }, delete: () => { q._op = 'delete'; return api; }, update: (v) => { q._op = 'update'; q._v = v; return api; },
        eq: (k, v) => { q._f[k] = v; return api; }, lt: () => api,
        then: (res, rej) => call('from', { op: q._op, f: q._f, v: q._v }).then(res, rej) };
      return api; }
  }) };
};
(async () => {
  const cloud = new Map();   // id -> { id, shift_date, data }
  const deepMerge = (target, patch) => { Object.keys(patch).forEach(k => { const v = patch[k]; if (v === null) delete target[k]; else if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object' && !Array.isArray(target[k])) deepMerge(target[k], v); else target[k] = JSON.parse(JSON.stringify(v)); }); return target; };
  const handler = async (op, a) => {
    if (op === 'rpc') { const row = cloud.get(a.p_id) || { id: a.p_id, shift_date: a.p_shift_date, data: {} }; deepMerge(row.data, a.p_patch || {}); cloud.set(a.p_id, row); return { data: null, error: null }; }
    if (op === 'from') {
      if (a.op === 'select') return { data: [...cloud.values()].filter(r => Object.keys(a.f).every(k => r[k] === a.f[k])).map(r => JSON.parse(JSON.stringify(r))), error: null };
      if (a.op === 'delete') { if (a.f.id) cloud.delete(a.f.id); return { error: null }; }
      if (a.op === 'update') { const r = cloud.get(a.f.id); if (r) r.data = a.v.data; return { error: null }; }
    }
    return { error: null };
  };
  const browser = await chromium.launch(); const sent = [], entered = new Set(); let failSends = false;
  const station = async (name) => {
    const ctx = await browser.newContext();
    await ctx.route('**/*', r => {
      if (r.request().url().startsWith('file:')) return r.continue();
      let b = null; try { b = JSON.parse(r.request().postData()); } catch (e) { /* no body */ }
      let status = 200, body = { ok: true, done: [], pending: [] };
      if (b && b.aa) { if (failSends) { status = 500; body = { error: 'down' }; } else sent.push({ from: name, id: b.aa.animal_id, text: b.aa.payload.text, by: b.aa.sent_by }); }
      if (b && b.aa_check) body.pending = b.aa_check.items.filter(i => !entered.has(i.animal_id)).map(i => i.kind + '|' + i.animal_id.toUpperCase());
      return r.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(body) });
    });
    await ctx.exposeFunction('__cloud', handler);
    await ctx.addInitScript(() => { localStorage.setItem('ldhGateOk_v2', '1'); localStorage.setItem('ldh_sync_code_v1', 'test');  });
    await ctx.addInitScript(FAKE);
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('dialog', d => d.accept());
    await page.goto(FILE); await page.waitForTimeout(500);
    await page.evaluate(() => { const m = document.getElementById('startShiftModal'); if (m) m.remove(); });
    return { name, ctx, page, errs };
  };
  const sync = async (s) => { await s.page.evaluate(async () => { await sharePush(); await sharePull(); }); };
  const get = (s, key) => s.page.evaluate((key) => { const a = state.animals.find(x => x.id === 'fict1'); return a ? (key.split('.').reduce((o, k) => o && o[k], a)) : undefined; }, key);
  const A = await station('main computer'), B = await station('tablet'), all = [A, B];
  const run = (s, fn, arg) => s.page.evaluate(fn, arg);
  const settle = async () => { for (let i = 0; i < 2; i++) { await sync(B); await sync(A); } await A.page.waitForTimeout(600); };
  const tick = async () => { await run(A, () => aaAutoRun()); await A.page.waitForTimeout(700); await run(A, () => aaAutoRun()); await A.page.waitForTimeout(700); await settle(); };
  const box = s => run(s, () => { const e = document.getElementById('aaMainBox'); return e && !e.classList.contains('hidden') ? e.textContent.replace(/\s+/g, ' ') : ''; });
  const shown = (s, sel) => run(s, sel => { const e = document.querySelector(sel); return !!e && !e.closest('.hidden'); }, sel);
  const bar = s => run(s, () => { const e = document.getElementById('aaRedBar'); return e.classList.contains('hidden') ? '' : e.textContent; });
  const card = (s, id) => run(s, id => { const a = state.animals.find(x => x.animalId === id); return aaBadgeHtml(a).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); }, id);
  const reg = (s, id) => run(s, id => { openExam(state.animals.find(x => x.animalId === id).id); document.getElementById('markDoneBtn').click(); }, id);
  const readings = (s, id, temp) => run(s, ([id, temp]) => { const a = state.animals.find(x => x.animalId === id); a.postopVitals.push({ id: 'pv' + temp, time: '10:15', hr: '96', temp, mm: 'Pink', crt: '<2s', mentation: 'Recumbent' }); saveShift(); }, [id, temp]);
  const loadSheet = async (s, ids) => {
    const b64 = await run(s, ids => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Shelter ID', 'Type', 'Species', 'Location', 'Age', 'Weight', 'Sex', 'Procedure', 'Tasks', 'Notes', 'CPR']].concat(ids.map(i => [i, 'Shelter', 'Cat', 'CR2-1', '2y', '3.2', 'F', 'Spey', '', '', '']))), 'Bookings'); return XLSX.write(wb, { bookType: 'xlsx', type: 'base64' }); }, ids);
    await s.page.setInputFiles('#bookingXlsxInput', { name: 'list.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(b64, 'base64') });
    await run(s, () => document.getElementById('parseBookingBtn').click()); await s.page.waitForTimeout(500);
    await run(s, () => document.getElementById('confirmBookingAddBtn').click()); await s.page.waitForTimeout(500);
  };
  try {
    await run(A, () => { AA_AUTO.settleMs = 400; AA_AUTO.quietMs = 400; vetInitEl.value = 'AA'; });
    await run(B, () => { AA_AUTO.settleMs = 400; AA_AUTO.quietMs = 400; vetInitEl.value = 'BB'; });
    for (const s of all) await run(s, () => shareStart('a@b.c', 'x'));
    await loadSheet(A, ['1000001', '1000002', '1000003', '1000004']);
    await settle();
    t.ok(/This is the MAIN device/.test(await box(A)), 'loading the spreadsheet makes that device the main one: ' + await box(A));
    t.ok(/sent by the main device/.test(await box(B)) && /OFF on the main device/.test(await box(B)), 'the tablet knows, and that AA sharing is not on yet: ' + await box(B));
    t.ok(await shown(A, '#aaShareToggle') && !(await shown(B, '#aaShareToggle')), 'only the main device has the AA switch');
    await run(A, () => document.getElementById('aaShareToggle').click()); await settle();
    t.ok(!/OFF on the main/.test(await box(B)), 'switching it on is seen on the tablet');

    // registered on the tablet: the main device sends it, once
    await readings(B, '1000001', '37.1'); await reg(B, '1000001'); await B.page.waitForTimeout(500);
    t.ok(sent.length === 0, 'the tablet does not send');
    await settle(); await tick();
    t.ok(sent.length === 1 && sent[0].from === 'main computer' && sent[0].id === '1000001' && /37\.1/.test(sent[0].text), 'the main device sends it once, with the tablet\'s readings: ' + sent.map(x => x.from + ' ' + x.id).join());
    t.ok(sent[0] && sent[0].by === 'AA', 'under the initials on the animal, not the sender\'s guess: ' + (sent[0] && sent[0].by));
    await tick(); t.ok(sent.length === 1, 'it is not sent again');
    t.ok(/Sent to AA/.test(await card(B, '1000001')) && !/Resend/.test(await card(B, '1000001')) && await bar(B) === '', 'the tablet shows Sent to AA, no buttons, no red bar: ' + await card(B, '1000001'));

    // readings added after sending, AA has not entered it: the card is updated by itself
    sent.length = 0; await readings(B, '1000001', '37.2'); await settle(); await tick();
    t.ok(sent.length === 1 && sent[0].from === 'main computer' && /37\.2/.test(sent[0].text), 'later readings update the card by itself: ' + sent.length);
    t.ok(!/Resend/.test(await card(A, '1000001')) && await bar(A) === '', 'no button and no red bar for that');

    // after the AA has entered it: a Resend button, only on the main device
    sent.length = 0; entered.add('1000001'); await readings(B, '1000001', '37.3'); await settle(); await tick();
    t.ok(sent.length === 0, 'once entered, nothing goes by itself');
    t.ok(/Resend/.test(await card(A, '1000001')), 'the main device offers Resend: ' + await card(A, '1000001'));
    t.ok(!/Resend/.test(await card(B, '1000001')) && /Entered in ShelterMate/.test(await card(B, '1000001')) && await bar(B) === '', 'the tablet does not: ' + await card(B, '1000001'));

    // registered on the main device: goes straight away
    sent.length = 0; await reg(A, '1000002'); await A.page.waitForTimeout(900);
    t.ok(sent.length === 1 && sent[0].id === '1000002', 'Register on the main device sends at once');
    await settle(); await tick(); t.ok(sent.length === 1, 'and only once');

    // a failed send: Resend on the main device only, no repeated attempts
    sent.length = 0; failSends = true; await reg(B, '1000003'); await settle(); await tick(); await tick();
    t.ok(/Resend/.test(await card(A, '1000003')) && /not sent/.test(await bar(A)) && !/Resend/.test(await card(B, '1000003')), 'a failed send shows on the main device only: ' + await card(B, '1000003'));
    failSends = false; await tick(); t.ok(sent.length === 0, 'it waits for her Resend');

    // another device takes over: the old one stops, nothing is sent twice
    await settle(); sent.length = 0;
    await run(B, () => document.getElementById('aaMakeMain').click()); await settle();
    t.ok(/This is the MAIN device/.test(await box(B)) && /sent by the main device/.test(await box(A)), 'the button moves the main device');
    await run(B, () => document.getElementById('aaShareToggle').click()); await B.page.waitForTimeout(700);
    for (let i = 0; i < 2; i++) { await run(B, () => aaAutoRun()); await B.page.waitForTimeout(700); }
    t.ok(sent.length === 1 && sent[0].from === 'tablet' && sent[0].id === '1000003', 'the new main sends only what never went: ' + sent.map(x => x.from + ' ' + x.id).join());
    sent.length = 0; await settle(); await reg(A, '1000004'); await A.page.waitForTimeout(900);
    t.ok(sent.length === 0, 'the old main no longer sends');

    // sharing on and no main device at all
    const C = await station('third'); await run(C, () => { localStorage.removeItem('ldh_surgery_main_v1'); state.animals.push(normalizeAnimal({ animalId: '1000009', species: 'cat' })); share.on = true; renderShiftList(); });
    t.ok(/No main device/.test(await box(C)) && /No main device/.test(await bar(C)), 'with no main device every tablet is warned: ' + await bar(C));
    // sharing off: as before, each device sends its own
    sent.length = 0; await run(C, () => { share.on = false; renderShiftList(); document.getElementById('aaShareToggle').click(); });
    await reg(C, '1000009'); await C.page.waitForTimeout(900);
    t.ok(sent.length === 1 && sent[0].from === 'third' && await box(C) === '', 'with sharing off a device sends its own notes');
    for (const s of [A, B, C]) t.ok(s.errs.length === 0, s.name + ': no page errors: ' + s.errs.join('; '));
  } finally { await browser.close(); }
  t.done();
})();
