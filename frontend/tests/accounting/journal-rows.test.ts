import test from 'node:test';
import assert from 'node:assert/strict';
import { course } from '../../src/accounting/course.ts';
import { replay } from '../../src/accounting/engine.ts';
import { parseAmount, value } from '../../src/accounting/model.ts';
import { cashCounter } from '../../src/accounting/foundations.ts';
import { countResult, openItems } from '../../src/accounting/views.ts';
import { journalRows } from '../../src/accounting/views.ts';

// The journal table, the balances and the engine read the same events. For every chapter, variant
// and posting step, each account's first row opens at the engine's prior balance and its last row
// results in the engine's new balance.
test('journal rows agree with the engine at every posting step of every chapter', () => {
  let checked = 0;
  for (const c of course)
    for (const variant of c.variants) {
      const l = c.build(c.start, variant);
      for (let i = 1; i <= l.stages.length; i++) {
        const e = l.stages[i - 1];
        if (!e.journals.length) continue;
        const before = replay(l, i - 1),
          now = replay(l, i);
        const rows = journalRows(l, e, before);
        assert.equal(rows.length, e.journals.reduce((n, j) => n + j.lines.length, 0));
        for (const id of new Set(rows.map((r) => r.accountId))) {
          const mine = rows.filter((r) => r.accountId === id);
          assert.equal(mine[0].opening, value(before, id), c.id + ' ' + e.id + ' ' + id + ' opening');
          assert.equal(mine.at(-1)!.resulting, value(now, id), c.id + ' ' + e.id + ' ' + id + ' resulting');
          checked++;
        }
        for (const r of rows) assert.ok(r.entity && !r.entity.includes('{'), 'entity named');
      }
    }
  assert.ok(checked > 60, 'checked ' + checked + ' account movements');
});

test('pence stay exact on a £732.17 deposit and its £146.43 withdrawal', () => {
  const l = cashCounter(parseAmount('732.17'));
  const deposit = journalRows(l, l.stages[1], replay(l, 1));
  assert.deepEqual(
    deposit.map((r) => [r.amount, r.opening, r.resulting]),
    [
      [73217n, 0n, 73217n],
      [73217n, 0n, 73217n],
    ]
  );
  const withdrawal = journalRows(l, l.stages[3], replay(l, 3));
  assert.deepEqual(
    withdrawal.map((r) => [r.amount, r.resulting]),
    [
      [14643n, 58574n],
      [14643n, 58574n],
    ]
  );
});

test('a shortage is one open exception and the booked customer balance stays visible', () => {
  assert.equal(countResult(-2000n, 'GBP'), '£20 short. Exception open.');
  assert.equal(countResult(150n, 'GBP'), '£1.50 over. Exception open.');
  assert.equal(countResult(0n, 'GBP'), 'Count matches the register.');
  assert.equal(countResult(undefined, 'GBP'), 'No count entered.');
  const l = cashCounter(100000n);
  // Counted at the reconcile step, then the reader moves on to the withdrawal: the exception stays open.
  const s = replay(l, 4),
    b = replay(l, 3);
  const { open } = openItems(l, b, s, l.stages[3], {
    counts: [{ at: 'Reconcile deposit', location: 'till', difference: -2000n }],
    sample: '',
    wrongCustomer: false,
  });
  assert.equal(open.length, 1);
  assert.match(open[0].text, /£20 short at the count after Reconcile deposit/);
  assert.match(open[0].note!, /Customer’s account shows £800/);
  assert.equal(s.records.maya, 80000n);
});
