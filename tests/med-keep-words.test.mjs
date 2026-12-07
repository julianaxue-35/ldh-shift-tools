// Saving a med chart must never erase words the vet typed; a "recheck in 2 days" is a vet review, not the course length.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
globalThis.localStorage = { getItem: () => null, setItem() {} };
require('../medchart.js');
const M = globalThis.MedChart;
const base = new Date('2026-12-07T09:00:00');
const save = (text) => {
  const meds = M.parseMedPlan(text);
  const chart = { createdAt: base.toISOString(), startOption: 'tomorrow', meds };
  return { meds, note: M.annotateRecheck(M.putLabelsInNote(M.annotateRecheck(text, base), chart), base) };
};

for (const line of [
  'doxybrom 0.2ml BID PO for 7 days recheck in 2 days',
  'doxybrom 0.2ml BID PO for 7 days review with vet in 2 days',
  'doxybrom 0.2ml BID PO for 7 days. Recheck with vet in 2 days',
  'doxybrom 0.2ml BID PO for 7 days - vet to review in 2 days',
  'doxybrom 0.2ml BID PO for 7 days then reassess eyes',
  'doxybrom 0.2ml BID PO for 7 days monitor appetite',
  'doxybrom 0.2ml into left eye if still sneezing BID for 7 days',
]) {
  test('keeps every word: ' + line, () => {
    const { meds, note } = save(line);
    assert.ok(note.startsWith(line.replace(/[.\s]+$/, '')), note);
    assert.ok(meds[0].labelText.startsWith(line), meds[0].labelText);
    assert.equal(meds[0].days, 7);
    assert.equal(M.reviewDateText(meds[0], base), '15/12');   // the chart follows the 7-day course, not "2 days"
  });
}

test('a plain line is still rebuilt into the tidy label', () => {
  assert.equal(save('start on doxybrom 0.2ml po bid for 7 days').note, 'Doxybrom 0.2ml orally twice daily, review due 15/12');
  assert.equal(save('1. Amoxyclav 250mg: 1 tablet PO BID x 5 days').meds[0].labelEdited, false);
});

test('"recheck in 2 days" with no course length is not read as a 2-day course', () => {
  const m = M.parseMedPlan('doxybrom 0.2ml bid po recheck in 2 days')[0];
  assert.notEqual(m.days, 2);
  assert.ok(m.warnings.some((w) => /^Duration unclear/.test(w)));
});

test('a recheck on its own line is not a medication and is not erased or doubled', () => {
  for (const sep of ['\n', '; ']) {
    const { meds, note } = save('doxybrom 0.2ml BID PO for 7 days' + sep + 'recheck with vet in 2 days');
    assert.equal(meds.length, 1);
    assert.match(meds[0].labelText, /recheck with vet in 2 days/);
    assert.equal(note.match(/recheck with vet in 2 days/g).length, 1, note);
  }
});

test('meloxicam keeps her words and still carries the food warning', () => {
  const m = M.parseMedPlan('meloxicam 0.1ml po sid for 3 days recheck in 2 days')[0];
  assert.match(m.labelText, /recheck in 2 days/);
  assert.match(m.labelText, /with food/i);
});

test('mirtazapine: 1 click = 1.88mg', () => {
  const m = M.parseMedPlan('mirtazapine 1 click EOD for 6 days')[0];
  assert.equal(m.doseText, '1 click (1.88mg)');
  assert.equal(m.route, 'Transdermal');
  assert.equal(M.parseMedPlan('mirtazapine 2 clicks transdermal sid for 3 days')[0].doseText, '2 clicks (3.76mg)');
});

test('mirtazapine: "one click" and the shorthand "mirtaz" are read the same way', () => {
  for (const l of ['mirtazapine one click EOD for 6 days', 'mirtaz 1 click EOD for 6 days']) {
    const m = M.parseMedPlan(l)[0];
    assert.equal(m.drugLabel, 'Mirtazapine', l);
    assert.equal(m.doseText, '1 click (1.88mg)', l);
    assert.equal(m.route, 'Transdermal', l);
    assert.equal(m.labelEdited, false, l);
  }
});

test('noroclav is amoxyclav', () => {
  const m = M.parseMedPlan('noroclav 250mg 1 tablet PO BID for 5 days')[0];
  assert.equal(m.drugKey, 'amoxyclav');
  assert.equal(m.drugLabel, 'Amoxyclav 250mg');
  assert.deepEqual(m.warnings, []);
});
