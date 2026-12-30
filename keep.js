/* LDH Shift Tools: copies that last longer than the six rolling backups (2026-12-30).
   A. One backup per day for 7 days (every animal that was on the list that day, latest version of each), plus the list as it
      was just before each of the last 3 dashboard pick-ups.
   B. A copy of each registered note for 7 days, kept through Clear list or an overwrite (last 3 wordings per animal).
   All of it stays in this browser only; nothing is sent anywhere. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(globalThis);
  else root.Keep = factory(root);
})(typeof self !== 'undefined' ? self : this, function (g) {
  var DAYS = 7, PICKUPS = 3, VERSIONS = 3, DAY_MS = 86400000;
  function store() { return g.localStorage; }
  function read(key) { try { var v = JSON.parse(store().getItem(key) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  // Storage is shared by all the tools: when it is full, drop the oldest entries until it fits.
  function write(key, list) {
    while (true) {
      try { store().setItem(key, JSON.stringify(list)); return; }
      catch (e) { if (!list.length) return; list.shift(); }
    }
  }
  function dayOf(ms) { var d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function recent(list, now) { return list.filter(function (x) { return now - x.at < DAYS * DAY_MS; }); }
  // the Date/Vet line changes by itself, so it does not make a new wording
  function body(t) { return String(t).split('\n').filter(function (l) { return !/^Date: /.test(l.trim()); }).join('\n'); }

  function daily(base, animals, now) {
    if (!animals.length) return;
    var list = recent(read(base + '_daily'), now), today = dayOf(now), e = list.filter(function (x) { return x.day === today; })[0];
    if (!e) list.push(e = { day: today, at: now, data: [] });
    var at = {}; e.data.forEach(function (a, i) { at[a.id] = i; });
    animals.forEach(function (a) { if (a.id in at) e.data[at[a.id]] = a; else e.data.push(a); });
    e.at = now;
    write(base + '_daily', list);
  }
  function notes(base, animals, noteOf, now) {
    var list = read(base + '_notes'), changed = false, byId = {};
    list.forEach(function (x) { byId[x.id] = x; });
    animals.forEach(function (a) {
      if (!a.registered) return;
      var text = ''; try { text = String(noteOf(a) || ''); } catch (e) { return; }
      if (!text) return;
      var x = byId[a.id];
      if (!x) { x = { id: a.id, versions: [] }; list.push(x); byId[a.id] = x; }
      var last = x.versions[x.versions.length - 1];
      if (last && body(last.text) === body(text)) return;
      x.animalId = a.animalId || ''; x.location = a.location || ''; x.at = now;
      x.versions.push({ at: now, text: text });
      while (x.versions.length > VERSIONS) x.versions.shift();
      changed = true;
    });
    var kept = recent(list, now);
    if (changed || kept.length !== list.length) write(base + '_notes', kept.sort(function (p, q) { return p.at - q.at; }));
  }
  // Called on every save.
  function record(base, animals, noteOf, now) {
    now = now || Date.now();
    try { notes(base, animals, noteOf, now); daily(base, animals, now); } catch (e) { /* a copy must never break the save */ }
  }
  function beforePickup(base, animals, now) {
    if (!animals.length) return;
    var list = read(base + '_prepick');
    list.push({ at: now || Date.now(), data: animals });
    while (list.length > PICKUPS) list.shift();
    write(base + '_prepick', list);
  }
  // Frees room for the list itself when storage is full (registered notes are kept: they are small).
  function free(base) { try { store().removeItem(base + '_daily'); store().removeItem(base + '_prepick'); } catch (e) { } }
  // Brings a backup back without ever dropping an animal that is only on the current list.
  function merged(backup, current) {
    var have = {}; backup.forEach(function (a) { have[a.id] = true; });
    return backup.concat(current.filter(function (a) { return !have[a.id]; }));
  }

  // o: { base, el, esc, current(): animals, restore(list) }
  function render(o) {
    if (!o.el) return;
    var now = Date.now(), esc = o.esc, when = function (ms) { return new Date(ms).toLocaleString(); };
    var days = recent(read(o.base + '_daily'), now).reverse(), picks = recent(read(o.base + '_prepick'), now).reverse(), ns = recent(read(o.base + '_notes'), now).reverse();
    var row = function (label, button) { return '<div class="row-actions" style="justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--line)"><span style="font-size:12.5px">' + label + '</span>' + button + '</div>'; };
    var none = '<p style="font-size:12.5px;color:var(--ink-soft)">Nothing yet.</p>';
    var btn = function (kind, i) { return '<button type="button" class="btn small secondary" data-keep="' + kind + '" data-i="' + i + '">Restore</button>'; };
    var head = function (t) { return '<h3 style="font-size:13px;margin:14px 0 4px">' + t + '</h3>'; };
    o.el.innerHTML = head('Daily backups (last 7 days)') + (days.map(function (d, i) { return row(esc(new Date(d.at).toLocaleDateString()) + ' — ' + d.data.length + ' animal(s)', btn('day', i)); }).join('') || none) +
      head('Before the last dashboard pick-ups') + (picks.map(function (p, i) { return row(esc(when(p.at)) + ' — ' + p.data.length + ' animal(s)', btn('pick', i)); }).join('') || none) +
      head('Registered notes (last 7 days)') + (ns.map(function (n) {
        return '<details style="border-bottom:1px solid var(--line);padding:6px 0"><summary style="font-size:12.5px;cursor:pointer"><b>' + esc(n.animalId || '(no ID)') + '</b> — ' + esc(n.location || '-') + ' — ' + esc(when(n.at)) + '</summary>' +
          n.versions.slice().reverse().map(function (v, i) {
            return (i ? '<p style="font-size:11.5px;margin:8px 0 2px">Earlier wording, ' + esc(when(v.at)) + '</p>' : '') +
              '<textarea class="plain" readonly style="width:100%;min-height:140px;margin-top:6px">' + esc(v.text) + '</textarea><button type="button" class="btn small secondary" data-keepcopy>Copy</button>';
          }).join('') + '</details>';
      }).join('') || none);
    o.el.querySelectorAll('[data-keep]').forEach(function (b) {
      b.addEventListener('click', function () {
        var e = (b.dataset.keep === 'day' ? days : picks)[+b.dataset.i], cur = o.current();
        if (!g.confirm('Bring back the ' + e.data.length + ' animal(s) saved ' + when(e.at) + '?\n\nThose animals go back to how they were then. Animals added since stay on the list. Your current list is backed up first.')) return;
        o.restore(merged(e.data, cur));
        render(o);
        g.alert('Restored.');
      });
    });
    o.el.querySelectorAll('[data-keepcopy]').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = b.previousElementSibling; t.select();
        var done = function () { b.textContent = '✓ Copied'; };
        if (g.navigator.clipboard) g.navigator.clipboard.writeText(t.value).then(done, function () { if (g.document.execCommand('copy')) done(); });
        else if (g.document.execCommand('copy')) done();
      });
    });
  }
  return { record: record, beforePickup: beforePickup, free: free, merged: merged, render: render };
});
