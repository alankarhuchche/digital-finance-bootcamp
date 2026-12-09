import test from 'node:test';
import assert from 'node:assert/strict';
import { course } from '../../src/accounting/course.ts';
import { replay, report, apply, movement, reconcile, checkState } from '../../src/accounting/engine.ts';
import { accounts, change, cr, dr, event, journal, state, value } from '../../src/accounting/model.ts';
import type { Event, Item, Lesson, State } from '../../src/accounting/model.ts';

const lesson = (id: string, variant = 'retry') => {
  const c = course.find((x) => x.id === id)!;
  return c.build(c.start, variant);
};
const close = (l: Lesson) => replay(l, l.stages.length);
function positions(s: State, expected: Record<string, bigint>) {
  for (const [id, n] of Object.entries(expected)) {
    assert.ok(id in s.records || id in s.gl, id);
    assert.equal(value(s, id), n, id);
  }
}
test('withdrawal and redeposit are separately evidenced even when closing equals opening', () => {
  const l = lesson('cash');
  positions(replay(l, 1), {
    maya: 80000n,
    wallet: 20000n,
    tellerCash: 80000n,
    vaultCash: 0n,
    deposits: 80000n,
  });
  const s = close(l);
  positions(replay(l, 2), { tellerCash: 100000n, vaultCash: 0n, maya: 100000n });
  positions(s, {
    wallet: 0n,
    maya: 100000n,
    deposits: 100000n,
    tellerCash: 80000n,
    till: 80000n,
    vaultCash: 20000n,
    vaultRegister: 20000n,
  });
  assert.deepEqual(report(s, 'alder'), report(l.opening, 'alder'));
  assert.deepEqual(
    s.history.map((e) => e.id),
    ['W01', 'D02', 'V01']
  );
});
test('one bank owes different people but its balance sheet and cash do not change', () => {
  const l = lesson('on-us');
  const s = close(l);
  positions(s, { maya: 90000n, leo: 10000n, tellerCash: 80000n, vaultCash: 20000n, deposits: 100000n });
  assert.deepEqual(report(s, 'alder'), report(l.opening, 'alder'));
  assert.equal(s.history.at(-1)!.journals.length, 1);
});
test('between banks, clearance and final settlement have distinct balances', () => {
  const l = lesson('interbank');
  for (const i of [1, 2])
    positions(replay(l, i), { maya: 80000n, pending: 10000n, aRes: 50000n, bRes: 20000n, leoB: 0n });
  const s = close(l);
  positions(s, {
    maya: 80000n,
    pending: 0n,
    aRes: 40000n,
    bRes: 30000n,
    rA: 40000n,
    rB: 30000n,
    leoB: 10000n,
  });
  assert.equal(report(s, 'alder').asset, 140000n);
  assert.equal(report(s, 'beacon').asset, 30000n);
  assert.equal(report(s, 'central').liability, 70000n);
});
test('lending changes deposits, spending consumes liquidity, repayment destroys principal and interest is earned once', () => {
  const l = lesson('lending');
  positions(replay(l, 1), { loan: 1000000n, maya: 1005000n, aRes: 1200000n, interest: 0n });
  positions(replay(l, 2), {
    loan: 1000000n,
    maya: 5000n,
    leoB: 1000000n,
    aRes: 200000n,
    bRes: 1020000n,
  });
  positions(replay(l, 3), { maya: 1005000n, leoB: 0n, aRes: 1200000n });
  positions(replay(l, 4), { interestDue: 5000n, interest: 5000n, maya: 1005000n });
  positions(replay(l, 5), { loan: 0n, maya: 5000n, interestDue: 5000n });
  const s = close(l);
  positions(s, { loan: 0n, maya: 0n, interestDue: 0n, interest: 5000n });
  assert.equal(report(s, 'alder').profit, 5000n);
});
test('customer, internal desk and market prices are distinct and internally allocated margin is counted once', () => {
  const l = lesson('fx', 'standard');
  const booked = replay(l, 2);
  positions(booked, {
    gbpFunds: 150000n,
    usdFunds: 0n,
    maya: 0n,
    mayaUSD: 120000n,
    fxIncome: 4000n,
    usdBridge: 0n,
    gbpBridge: 0n,
  });
  assert.deepEqual(replay(l, 3).gl, booked.gl);
  assert.match(l.stages[2].text, /£24/);
  assert.match(l.stages[2].text, /£16/);
  const s = close(l);
  positions(s, { gbpFunds: 54000n, usdFunds: 120000n, usdDeposits: 120000n });
  assert.equal(report(s, 'alder').profit, 4000n);
});
test('an approved preferential quote can make a loss and reduce closing equity', () => {
  const l = lesson('fx', 'preferential'),
    s = close(l);
  positions(s, { gbpFunds: 46000n, usdFunds: 130000n, mayaUSD: 130000n, fxIncome: 0n, fxLoss: 4000n });
  assert.equal(report(s, 'alder').profit, -4000n);
  assert.equal(report(s, 'alder').closingEquity, 46000n);
});
test('a delayed statement and an external Vostro explain one funded account', () => {
  const l = lesson('correspondent');
  positions(replay(l, 1), {
    funding: 120000n,
    nostro: 80000n,
    vFunding: 120000n,
    vostro: 80000n,
    statement: 0n,
  });
  positions(replay(l, 2), { statement: 80000n, fundStmt: 120000n });
  positions(replay(l, 3), { nostro: 80000n, vostro: 80000n, usdRemittancePayable: 40000n, mayaUSD: 60000n, leoUSD: 0n });
  positions(replay(l, 4), {
    nostro: 40000n,
    usdRemittancePayable: 0n,
    vostro: 40000n,
    mayaUSD: 60000n,
    leoUSD: 40000n,
    statement: 80000n,
  });
  const s = close(l);
  positions(s, {
    funding: 160000n,
    nostro: 0n,
    vFunding: 160000n,
    vostro: 0n,
    statement: 0n,
    fundStmt: 160000n,
    leoUSD: 40000n,
  });
  assert.equal(report(s, 'alder').asset, 128000n);
  assert.equal(report(s, 'beacon').asset, 160000n);
});
test('timeout, definitive rejection, retry and late confirmation each preserve the original obligation', () => {
  for (const variant of ['retry', 'refund', 'late']) {
    const l = lesson('exceptions', variant);
    positions(replay(l, 2), { maya: 80000n, pending: 10000n, aRes: 50000n, leoB: 0n });
    let s = close(l);
    if (variant === 'refund') positions(s, { maya: 90000n, pending: 0n, aRes: 50000n, leoB: 0n });
    else positions(s, { maya: 80000n, pending: 0n, aRes: 40000n, leoB: 10000n });
    assert.equal(s.ops['P-104'].attempt, variant === 'retry' ? 2 : 1);
  }
});
test('issuer and bank obligations separate on mint, transfer, burn and external coin purchase', () => {
  const l = lesson('digital');
  positions(replay(l, 1), { maya: 90000n, tMaya: 10000n, tokens: 10000n, deposits: 90000n });
  const moved = replay(l, 2);
  positions(moved, { tMaya: 0n, tLeo: 10000n, tokens: 10000n });
  assert.equal(moved.history.at(-1)!.journals.length, 0);
  positions(replay(l, 3), { leo: 10000n, tLeo: 0n, tokens: 0n, deposits: 100000n });
  const issued = replay(l, 4);
  positions(issued, { leo: 0n, sLeo: 10000n, issuerDeposit: 10000n, backing: 10000n, coins: 10000n });
  assert.equal(report(issued, 'alder').liability, 100000n);
  assert.equal(report(issued, 'issuer').liability, 10000n);
  positions(close(l), { leo: 10000n, backing: 0n, coins: 0n, sLeo: 0n, issuerDeposit: 0n });
});
test('incorrect but balanced events are rejected against receipt identity and amount', () => {
  const l = lesson('fundamentals');
  const origin = { ...l.opening, records: { ...l.opening.records, leo: 0n } };
  const wrong = structuredClone(l.stages[1]);
  wrong.changes.find((r) => r.record === 'maya')!.record = 'leo';
  assert.throws(() => apply(origin, wrong), /named customer/);
  const short = structuredClone(l.stages[1]);
  short.journals[0].lines.forEach((line) => (line.amount -= 100n));
  assert.throws(() => apply(origin, short), /face value/);
  const fee = structuredClone(l.stages[1]);
  fee.journals[0].lines[1].account = 'interest';
  assert.throws(() => apply({ ...origin, gl: { ...origin.gl, interest: 0n } }, fee), /customer deposit/);
  assert.equal(origin.records.leo, 0n);
});
test('invalid settlement routes, stale proof and a second finalisation are refused without a partial posting', () => {
  const l = lesson('exceptions', 'retry'),
    refund = lesson('exceptions', 'refund').stages.at(-1)!,
    settled = l.stages.at(-1)!;
  const unknown = replay(l, 2),
    rejected = replay(l, 3),
    retry = replay(l, 4);
  const attempt = (s: State, e: Event) => apply(s, e, l.pairs, l.rail);
  assert.throws(() => attempt(unknown, refund), /Unsafe/);
  assert.throws(() => attempt(unknown, l.stages[3]), /Unsafe/);
  const falseProof = structuredClone(settled);
  falseProof.proof!.attempt = 1;
  assert.throws(() => attempt(retry, falseProof), /evidence/);
  const missing = structuredClone(settled);
  delete missing.proof;
  assert.throws(() => attempt(retry, missing), /evidence/);
  const wrong = structuredClone(settled);
  wrong.changes[0].record = 'leo';
  assert.throws(() => attempt(retry, wrong), /party/);
  const repeated = structuredClone(l.stages[3]);
  repeated.journals = l.stages[0].journals;
  assert.throws(() => attempt(rejected, repeated), /postings/);
  const final = attempt(retry, settled);
  assert.throws(() => attempt(final, { ...settled, id: 'new-event-id' }), /Unsafe/);
  assert.equal(unknown.gl.pending, 10000n);
  assert.equal(unknown.gl.aRes, 50000n);
});
test('omission, duplicate, wrong order and extra GL mirrors cannot hide behind a balanced close', () => {
  const l = lesson('fundamentals');
  for (const stages of [
    l.stages.slice(1),
    [l.stages[0], l.stages[1], l.stages[1]],
    [...l.stages].reverse(),
  ]) {
    assert.throws(() => replay({ ...l, stages }, 0), /reference/);
  }
  const c = lesson('correspondent'),
    s = close(c);
  assert.throws(() => checkState({ ...s, gl: { ...s.gl, statement: 0n } }), /Unknown/);
  assert.throws(
    () => checkState({ ...s, gl: { ...s.gl, vostro: 1n, vFunding: 159999n } }, c.pairs),
    /Counterparty/
  );
  const discrepancy = structuredClone(c.stages.at(-1)!);
  discrepancy.statementItems![0].to = 'Someone else';
  assert.throws(() => apply(replay(c, 5), discrepancy, c.pairs), /wrong beneficiary/);
});
test('equal totals conceal offsetting amounts, wrong payees, wrong currency and duplicate plus missing IDs', () => {
  const rows: Item[] = [
    { ref: 'A', from: 'M', to: 'L', currency: 'GBP', amount: 4000n },
    { ref: 'B', from: 'M', to: 'N', currency: 'GBP', amount: 6000n },
  ];
  assert.deepEqual(reconcile(rows, rows), []);
  assert.deepEqual(
    reconcile(rows, [
      { ...rows[0], amount: 6000n },
      { ...rows[1], amount: 4000n },
    ]),
    ['A · wrong amount', 'B · wrong amount']
  );
  assert.deepEqual(reconcile(rows, [rows[0], { ...rows[1], ref: 'A' }]), [
    'A · duplicate reference',
    'B · missing entry',
  ]);
  assert.equal(reconcile(rows, [{ ...rows[0], to: 'N', currency: 'USD' }, rows[1]]).length, 2);
});
test('an expense payment requires funding and bank-level debits and credits must balance separately', () => {
  const o = state({ tellerCash: 200n, aCap: 200n, fee: 0n }, { till: 200n });
  const cost = event('fee', 'Pay service cost', '', '', {
    journals: [journal('alder', dr('fee', 100n), cr('tellerCash', 100n))],
    changes: [change('till', -100n)],
  });
  assert.equal(report(apply(o, cost), 'alder').profit, -100n);
  assert.throws(
    () => apply(o, { ...cost, journals: [journal('alder', dr('fee', 300n), cr('tellerCash', 300n))] }),
    /Insufficient/
  );
  const swapped = structuredClone(cost);
  swapped.journals[0].lines[1].amount = 50n;
  assert.throws(() => apply(o, swapped), /Unbalanced/);
});
test('every step and movement replays at exact-penny limits and at interior values', () => {
  for (const c of course)
    for (const variant of c.id === 'exceptions'
      ? ['retry', 'refund', 'late']
      : c.id === 'fx'
        ? ['standard', 'preferential']
        : ['retry']) {
      const baseline = c.build(c.start, variant);
      for (const n of [
        baseline.min,
        baseline.max,
        c.start - 1n,
        baseline.min + 1n,
        73717n,
        10005n,
      ].filter((x) => x >= baseline.min && x <= baseline.max)) {
        const l = c.build(n, variant);
        for (let i = 0; i <= l.stages.length; i++) {
          const s = replay(l, i);
          checkState(s, l.pairs);
          if (i) {
            const e = l.stages[i - 1],
              m = movement(replay(l, i - 1), s, e);
            if (m) {
              const nodes = s.history.findLast((x) => x.scene)?.scene ?? l.markers;
              assert.ok(m.amount > 0n);
              assert.ok(nodes.some((x) => x.id === m.from) && nodes.some((x) => x.id === m.to));
            }
          }
          for (const [id, v] of Object.entries(s.gl)) {
            assert.ok(accounts[id]);
            assert.equal(typeof v, 'bigint');
          }
        }
        assert.deepEqual(replay(l, 0), l.opening);
      }
    }
});

test('Faster Payments customer credit precedes net reserve settlement', () => {
  const l = lesson('faster-payments');
  positions(replay(l, 1), { maya: 80000n, leoB: 10000n, pending: 10000n, bClearingReceivable: 10000n, aRes: 50000n, bRes: 20000n });
  positions(replay(l, 2), { maya: 85000n, leoB: 5000n, aClearingReceivable: 5000n, bClearingPayable: 5000n, aRes: 50000n, bRes: 20000n });
  positions(close(l), { maya: 85000n, leoB: 5000n, pending: 0n, aClearingReceivable: 0n, bClearingReceivable: 0n, bClearingPayable: 0n, aRes: 45000n, bRes: 25000n, rA: 45000n, rB: 25000n });
});
