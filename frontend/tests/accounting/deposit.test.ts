import test from 'node:test';
import assert from 'node:assert/strict';
import { firstDeposit } from '../../src/accounting/foundations.ts';
import { apply, checkState, replay, report } from '../../src/accounting/engine.ts';
import { parseAmount, money, quote, roleClass, normalSide } from '../../src/accounting/model.ts';

test('cash oracle, including the opening and account-creation step', () => {
  const l = firstDeposit(100000n);
  for (const [step, wallet, deposit] of [
    [0, 100000n, 0n],
    [1, 100000n, 0n],
    [2, 0n, 100000n],
    [3, 0n, 100000n],
  ] as const) {
    const s = replay(l, step);
    assert.deepEqual(s.gl, { vault: deposit, deposits: deposit });
    assert.deepEqual(s.records, { wallet, till: deposit, maya: deposit });
    assert.equal(report(s, 'alder').profit, 0n);
    assert.equal(s.records.wallet + s.records.maya, 100000n);
  }
  assert.deepEqual(replay(l, 0), l.opening);
});
test('pence remain exact on a partial deposit and rewind', () => {
  const l = firstDeposit(parseAmount('732.17'));
  assert.equal(replay(l, 3).records.wallet, 26783n);
  assert.equal(replay(l, 1).gl.vault, 0n);
  assert.equal(money(73217n), '£732.17');
  assert.equal(quote(101n, 'market'), 126n);
  assert.equal(quote(2n, 'market'), 3n);
  for (const bad of ['-1', '0.001', '1e3', 'Infinity', '3,400']) assert.throws(() => parseAmount(bad));
});
test('corrupt openings, wrong book, wrong classification, and unallocated cash are detected atomically', () => {
  const l = firstDeposit(100000n);
  assert.throws(() => checkState({ ...l.opening, gl: { vault: 1n, deposits: 0n } }));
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
  assert.equal(l.opening.gl.vault, 0n);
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
