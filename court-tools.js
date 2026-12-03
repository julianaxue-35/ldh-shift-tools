/* LDH Shift Tools: court hold helpers shared by Processing and Sick & Injured (2026-12-03).
   1. When a 28-day court hold check is registered, tell the dashboard so the dog's next check is scheduled (court_done).
      Safe to repeat; a send that did not get through is retried by catchUp().
   2. ezyVet reminder: ezyVet cannot be reached from here, so this only reminds. After Register on a court hold animal
      (a 28-day check, or Sick & Injured status "Court Hold") ask "Charged in ezyVet?"; anything not charged is listed in the
      end-of-day check. An animal registered before this existed has no answer stored and is never listed.
   3. Dogs opened from the dashboard's Court hold checks card arrive in the URL (?items= or #items=, items with court:true). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(globalThis);
  else root.CourtTools = factory(root);
})(typeof self !== 'undefined' ? self : this, function (g) {
  function localISO(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  var is28 = function (a) { return !!a && a.template === '28day'; };
  function ezyNeeded(a) { return !!a && (is28(a) || /court\s*hold/i.test(String(a.status || '') + ' ' + String(a.subStatus || ''))); }

  // ---- next check ----
  function tagOf(a) { return String((a && a.animalId) || '').trim().toUpperCase(); }
  function sendDone(a, fetcher) {
    if (!is28(a) || !a.registered || !a.courtDate || a.courtDoneFor === a.courtDate || !tagOf(a)) return Promise.resolve(false);
    var f = fetcher || function (o) { return g.LDHSync.fetch(o); }, date = a.courtDate;
    return Promise.resolve().then(function () { return f({ method: 'POST', body: JSON.stringify({ court_done: { tag: tagOf(a), done_date: date } }) }); })
      .then(function (res) {
        if (!res || !res.ok) return false;
        return res.json().then(function (j) { if (j && j.ok === true) { a.courtDoneFor = date; return true; } return false; }, function () { return false; });
      }).catch(function () { return false; });
  }
  function catchUp(animals, save, fetcher) {
    return Promise.all((animals || []).map(function (a) { return sendDone(a, fetcher); })).then(function (r) { var n = r.filter(Boolean).length; if (n && save) save(); return n; });
  }

  // ---- ezyVet ----
  var ASK = 'Charge this in ezyVet now.\n\nPress OK once you have charged it. Press Cancel and it will be listed in the end-of-day check.';
  // Called when an animal is registered (not when it is un-registered).
  function onRegister(a, ask) {
    if (is28(a)) { a.courtDate = localISO(); a.courtDoneFor = ''; }
    if (ezyNeeded(a) && a.ezyCharged !== true) a.ezyCharged = (ask || g.confirm)(ASK) === true;
  }
  function ezyPending(animals) { return (animals || []).filter(function (a) { return a.registered && ezyNeeded(a) && a.ezyCharged === false; }); }
  function ezyHtml(animals, esc) {
    var e = esc || function (s) { return String(s); }, list = ezyPending(animals);
    if (!list.length) return '';
    return '<p style="margin-top:12px;color:#c0392b"><b>Not charged in ezyVet yet:</b></p>' + list.map(function (a) {
      return '<div style="padding:6px 0;border-top:1px solid var(--line)">❌ <b>' + e(a.animalId || '(no ID)') + '</b> — charge in ezyVet, then tick <i>Charged in ezyVet</i> on its page</div>';
    }).join('');
  }
  // the tick on the animal's own page (shown once it is registered)
  function ezyTickHtml(a) {
    if (!a || !a.registered || !ezyNeeded(a)) return '';
    return '<label style="display:flex;gap:8px;align-items:center;margin-top:8px;font-size:13px;font-weight:600"><input type="checkbox" id="ezyChargedChk" ' + (a.ezyCharged === true ? 'checked' : '') + ' style="width:18px;height:18px;margin:0"> Charged in ezyVet</label>';
  }

  // ---- hand-off from the dashboard ----
  function readHandoff(loc) {
    loc = loc || g.location;
    var p = new URLSearchParams(loc.search || ''), h = new URLSearchParams(String(loc.hash || '').replace(/^#/, ''));
    var raw = p.get('items') || h.get('items'); if (!raw) return [];
    var items; try { items = JSON.parse(raw); } catch (e) { return []; }
    return (Array.isArray(items) ? items : []).filter(function (it) { return it && it.court === true && it.id; });
  }
  return { localISO: localISO, ezyNeeded: ezyNeeded, sendDone: sendDone, catchUp: catchUp, onRegister: onRegister, ezyPending: ezyPending, ezyHtml: ezyHtml, ezyTickHtml: ezyTickHtml, readHandoff: readHandoff, ASK: ASK };
});
