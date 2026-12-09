import test from 'node:test';
import assert from 'node:assert/strict';
import { cashCount, cashItems, matchCashItem } from '../../src/accounting/cash-controls.ts';
import { cashCounter } from '../../src/accounting/foundations.ts';
import { apply, checkState, replay, report } from '../../src/accounting/engine.ts';
import { parseAmount, money, quote, roleClass, normalSide } from '../../src/accounting/model.ts';

test('cash oracle, including the opening and account-creation step', () => {
  const l = cashCounter(100000n);
  for (const [step, wallet, deposit] of [
    [0, 100000n, 0n],
    [1, 100000n, 0n],
    [2, 0n, 100000n],
    [3, 0n, 100000n],
    [4, 20000n, 80000n],
  ] as const) {
    const s = replay(l, step);
    assert.deepEqual(s.gl, { tellerCash: deposit, deposits: deposit });
    assert.deepEqual(s.records, { wallet, till: deposit, maya: deposit });
    assert.equal(report(s, 'alder').profit, 0n);
    assert.equal(s.records.wallet + s.records.maya, 100000n);
  }
  assert.deepEqual(replay(l, 0), l.opening);
});
test('pence remain exact on a partial deposit and rewind', () => {
  const l = cashCounter(parseAmount('732.17'));
  assert.equal(replay(l, 3).records.wallet, 26783n);
  assert.equal(replay(l, 1).gl.tellerCash, 0n);
  assert.equal(money(73217n), '£732.17');
  assert.equal(quote(101n, 'market'), 126n);
  assert.equal(quote(2n, 'market'), 3n);
  for (const bad of ['-1', '0.001', '1e3', 'Infinity', '3,400']) assert.throws(() => parseAmount(bad));
});
test('corrupt openings, wrong book, wrong classification, and unallocated cash are detected atomically', () => {
  const l = cashCounter(100000n);
  assert.throws(() => checkState({ ...l.opening, gl: { tellerCash: 1n, deposits: 0n } }));
  const good = l.stages[1];
  const bad = structuredClone(good);
  bad.journals[0].book = 'beacon';
  assert.throws(() => apply(l.opening, bad));
  const missing = structuredClone(good);
  missing.changes.pop();
  assert.throws(() => apply(l.opening, missing), /reconcile/);
  const wrong = structuredClone(good);
  wrong.journals[0].lines[1].account = 'interest';
  assert.throws(() => apply({ ...l.opening, gl: { ...l.opening.gl, interest: 0n } }, wrong));
  assert.equal(l.opening.gl.tellerCash, 0n);
  const s = apply(l.opening, good);
  assert.throws(() => apply(s, good), /Duplicate/);
});
test('five account classes have the intended normal side', () => {
  assert.deepEqual(
    [roleClass.cash, roleClass.deposit, roleClass.capital, roleClass.interest, roleClass.serviceCost],
    ['asset', 'liability', 'equity', 'income', 'expense']
  );
  assert.deepEqual(['asset', 'liability', 'equity', 'income', 'expense'].map(normalSide), [
    'Dr',
    'Cr',
    'Cr',
    'Cr',
    'Dr',
  ]);
});

test('only physical custody points can appear in the cash route', () => {
  const l = cashCounter(100000n);
  assert.deepEqual(
    l.markers.map((m) => m.ref),
    ['wallet', 'till']
  );
  assert.deepEqual(l.stages[1].route, {
    from: 'person',
    to: 'drawer',
    ref: 'till',
    label: 'Notes handed over',
  });
  assert.deepEqual(l.stages[1].journals[0].lines, [
    { account: 'tellerCash', side: 'Dr', amount: 100000n },
    { account: 'deposits', side: 'Cr', amount: 100000n },
  ]);
  assert.deepEqual(l.stages[3].route, { from: 'drawer', to: 'person', ref: 'till', label: 'Notes paid out' });
});

test('a withdrawal voucher must pay out notes, reduce the register and debit the named customer', () => {
  const l = cashCounter(100000n);
  const s = replay(l, 3);
  const reversed = structuredClone(l.stages[3]);
  reversed.changes = reversed.changes.map((c) => ({ ...c, amount: -c.amount }));
  assert.throws(() => apply(s, reversed), /reconcile/);
  const credited = structuredClone(l.stages[3]);
  credited.journals[0].lines.reverse();
  credited.journals[0].lines = credited.journals[0].lines.map((x) => ({ ...x, side: x.side === 'Dr' ? 'Cr' : 'Dr' }));
  assert.throws(() => apply(s, credited), /face value/);
  assert.equal(apply(s, l.stages[3]).records.maya, 80000n);
});

test('a physically observed count can be absent, exact, short, over or zero independently of the GL', () => {
  const l = cashCounter(100000n);
  const s = replay(l, 3);
  const books = structuredClone(s);
  for (const [actual, difference] of [
    [undefined, undefined],
    [100000n, 0n],
    [98000n, -2000n],
    [101275n, 1275n],
    [0n, -100000n],
  ] as const) {
    assert.deepEqual(cashCount(l, s, 'till', actual), {
      opening: 0n,
      movement: 100000n,
      expected: 100000n,
      observed: actual,
      difference,
    });
  }
  assert.deepEqual(s, books);
  assert.throws(() => cashCount(l, s, 'maya', 100000n), /location/);
  assert.throws(() => cashCount(l, s, 'till', -1n), /negative/);
});

test('the voucher identifies a misallocated credit even with perfectly balanced GL and physical proof', () => {
  const l = cashCounter(100000n);
  const wrong = structuredClone(l.stages[1]);
  wrong.changes.find((c) => c.record === 'maya')!.record = 'leo';
  const { voucher, entry } = cashItems(wrong)!;
  assert.equal(voucher.customer, 'maya');
  assert.equal(entry.customer, 'leo');
  assert.equal(voucher.customerChange, 100000n);
  assert.deepEqual(matchCashItem(voucher, entry), ['Wrong customer']);
  const accepted = replay(l, 2);
  const misallocated = { ...accepted, records: { ...accepted.records, maya: 0n, leo: 100000n } };
  checkState(misallocated);
  assert.equal(cashCount(l, misallocated, 'till', 100000n).difference, 0n);
  assert.throws(
    () => apply({ ...l.opening, records: { ...l.opening.records, leo: 0n } }, wrong),
    /named customer/
  );
  assert.deepEqual(
    matchCashItem(voucher, {
      ...voucher,
      ref: 'D02',
      location: 'vaultRegister',
      currency: 'USD',
      customerChange: -100000n,
    }),
    ['Reference differs', 'Wrong till', 'Wrong currency', 'Amount or direction differs']
  );
});

test('a second system event cannot post the same counter voucher again', () => {
  const l = cashCounter(25000n);
  const s = replay(l, 2);
  const retried = { ...l.stages[1], id: 'D01-import-again' };
  assert.throws(() => apply(s, retried), /Duplicate counter receipt/);
});
