import test from 'node:test';
import assert from 'node:assert/strict';
import { course } from '../../src/accounting/course.ts';
import { replay, report, apply, movement, reconcile, checkState } from '../../src/accounting/engine.ts';
import { accounts, change, cr, dr, event, journal, state, value } from '../../src/accounting/model.ts';
import type { Event, Item, Lesson, State } from '../../src/accounting/model.ts';

const lesson = (id: string, variant?: string) => {
  const c = course.find((x) => x.id === id)!;
  return c.build(c.start, variant ?? c.variants[0]);
};
const close = (l: Lesson) => replay(l, l.stages.length);
function positions(s: State, expected: Record<string, bigint>) {
  for (const [id, n] of Object.entries(expected)) {
    assert.ok(id in s.records || id in s.gl, id);
    assert.equal(value(s, id), n, id);
  }
}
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
    positions(replay(l, i), { maya: 90000n, pending: 10000n, aRes: 50000n, bRes: 20000n, leoB: 0n });
  const s = close(l);
  positions(s, { maya: 90000n, pending: 0n, aRes: 40000n, bRes: 30000n, rA: 40000n, rB: 30000n, leoB: 10000n });
  assert.equal(report(s, 'alder').asset, 140000n);
  assert.equal(report(s, 'beacon').asset, 30000n);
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
test('a lagging statement is explained by unreported items, and an agreeing balance can still hide two', () => {
  const l = lesson('international');
  const settled = replay(l, 3);
  positions(settled, { nostro: 180000n, vostro: 180000n, statement: 300000n });
  const unreported = (s: State) => s.history.flatMap((h) => (h.advice ? [h.advice] : []));
  assert.deepEqual(
    unreported(settled).map((x) => [x.ref, x.amount]),
    [['P-205', 120000n]]
  );
  // After the cover the statement and the Nostro agree at $3,000, yet neither entry has been reported.
  const covered = replay(l, 5);
  positions(covered, { nostro: 300000n, statement: 300000n });
  assert.deepEqual(
    reconcile(unreported(covered), []),
    ['P-205 · missing entry', 'FX-311 · missing entry']
  );
  positions(close(l), { nostro: 300000n, vostro: 300000n, statement: 300000n, leoUSD: 120000n });
});
test('silence, rejection, cancellation, retry and late confirmation each preserve the original obligation', () => {
  for (const variant of ['late', 'refund', 'retry', 'cancel', 'recall']) {
    const l = lesson('exceptions', variant);
    positions(replay(l, 3), { maya: 100000n, usdRemittancePayable: 120000n, nostro: 300000n, leoUSD: 0n });
    const s = close(l);
    if (variant === 'refund' || variant === 'cancel')
      positions(s, { maya: 200000n, usdRemittancePayable: 0n, nostro: 300000n, leoUSD: 0n });
    else positions(s, { maya: 100000n, usdRemittancePayable: 0n, nostro: 180000n, vostro: 180000n, leoUSD: 120000n });
    assert.equal(s.ops['P-205'].attempt, variant === 'retry' ? 2 : 1);
  }
});
test('a cancellation answer needs a request on file, and a request needs a payment left to cancel', () => {
  const cancel = lesson('exceptions', 'cancel');
  const recall = lesson('exceptions', 'recall');
  const refund = lesson('exceptions', 'refund');
  const ev = (l: Lesson, id: string) => l.stages.find((e) => e.id === id)!;
  const at = (l: Lesson, id: string) => replay(l, l.stages.indexOf(ev(l, id)) + 1);
  const attempt = (s: State, e: Event) => () => apply(s, e, cancel.pairs, cancel.rail);
  const silent = at(cancel, 'P-205-silent');
  const asked = at(cancel, 'P-205-request');
  const answer = ev(cancel, 'P-205-cancel');
  // An answer with no request on file.
  assert.throws(attempt(silent, answer), /No cancellation request is on file/);
  assert.throws(attempt(silent, ev(recall, 'P-205-pending')), /No cancellation request is on file/);
  // A cancellation proven by the wrong message, or an answer that does not match the payment.
  assert.throws(
    attempt(asked, { ...answer, proof: { ...answer.proof!, source: 'payment status report' } }),
    /Definitive linked settlement evidence/
  );
  assert.throws(attempt(asked, { ...answer, operation: undefined, proof: undefined }), /must match the payment status/);
  assert.throws(attempt(asked, { ...answer, cancellation: undefined }), /answer to a request/);
  // A second request, and a request once nothing is left to cancel.
  const again = { ...ev(cancel, 'P-205-request'), id: 'P-205-request-2' };
  assert.throws(attempt(asked, again), /Duplicate cancellation request/);
  assert.throws(attempt(at(refund, 'P-205-reject'), again), /Nothing is left to cancel/);
  // Once the correspondent has paid, it cannot confirm a cancellation.
  assert.throws(attempt(at(recall, 'P-205-settle-1'), answer), /Unsafe/);
  // A confirmed cancellation allows a corrected resend as attempt 2, as a rejection does.
  const s = apply(at(cancel, 'P-205-cancel'), ev(lesson('exceptions', 'retry'), 'P-205-retry'), cancel.pairs, cancel.rail);
  assert.deepEqual([s.ops['P-205'].status, s.ops['P-205'].attempt], ['pending', 2]);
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
  const l = lesson('cash');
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
    refundPath = lesson('exceptions', 'refund');
  const step = (x: Lesson, id: string) => x.stages.find((e) => e.id === id)!;
  const refund = step(refundPath, 'P-205-refund'),
    resend = step(l, 'P-205-retry'),
    settled = step(l, 'P-205-settle-2');
  const unknown = replay(l, 3),
    rejected = replay(l, 4),
    retried = replay(l, 5);
  const attempt = (s: State, e: Event) => apply(s, e, l.pairs, l.rail);
  assert.throws(() => attempt(unknown, refund), /Unsafe/);
  assert.throws(() => attempt(unknown, resend), /Unsafe/);
  const falseProof = structuredClone(settled);
  falseProof.proof!.attempt = 1;
  assert.throws(() => attempt(retried, falseProof), /evidence/);
  const missing = structuredClone(settled);
  delete missing.proof;
  assert.throws(() => attempt(retried, missing), /evidence/);
  const acknowledgement = structuredClone(settled);
  acknowledgement.proof!.source = 'delivery acknowledgement';
  assert.throws(() => attempt(retried, acknowledgement), /evidence/);
  const wrong = structuredClone(settled);
  wrong.changes[0].record = 'maya';
  assert.throws(() => attempt(retried, wrong), /party/);
  const repeated = structuredClone(resend);
  repeated.journals = l.stages[0].journals;
  repeated.changes = l.stages[0].changes;
  assert.throws(() => attempt(rejected, repeated), /postings/);
  const altered = structuredClone(resend);
  altered.mandate = { instruction: { ...l.stages[0].mandate!.instruction, amount: 125000n }, allocations: [] };
  assert.throws(() => attempt(rejected, altered), /changed/);
  const final = attempt(retried, settled);
  assert.throws(() => attempt(final, { ...settled, id: 'new-event-id' }), /Unsafe/);
  assert.equal(unknown.gl.usdRemittancePayable, 120000n);
  assert.equal(unknown.gl.nostro, 300000n);
  const domestic = lesson('interbank');
  const settledOnce = close(domestic);
  assert.throws(
    () => apply(settledOnce, { ...domestic.stages.at(-1)!, id: 'P-104-settle-again' }, domestic.pairs, domestic.rail),
    /Unsafe/
  );
});
test('omission, duplicate, wrong order and extra GL mirrors cannot hide behind a balanced close', () => {
  const l = lesson('cash');
  for (const stages of [
    l.stages.slice(1),
    [l.stages[0], l.stages[1], l.stages[1], l.stages[3]],
    [...l.stages].reverse(),
  ]) {
    assert.throws(() => replay({ ...l, stages }, 0), /reference/);
  }
  const c = lesson('international'),
    s = close(c);
  assert.throws(() => checkState({ ...s, gl: { ...s.gl, statement: 0n } }), /Unknown/);
  assert.throws(
    () => checkState({ ...s, gl: { ...s.gl, vostro: s.gl.vostro - 100n, bFunds: s.gl.bFunds - 100n } }, c.pairs),
    /Counterparty/
  );
  const discrepancy = structuredClone(c.stages.at(-1)!);
  discrepancy.statementItems![0].to = 'Someone else';
  assert.throws(() => apply(replay(c, c.stages.length - 1), discrepancy, c.pairs), /wrong beneficiary/);
  const late = lesson('exceptions', 'late');
  const unbalanced = structuredClone(late.stages.at(-1)!);
  unbalanced.changes = [];
  assert.throws(() => apply(replay(late, late.stages.length - 1), unbalanced, late.pairs, late.rail), /Nostro/);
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
    for (const variant of c.variants) {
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
  positions(replay(l, 1), { maya: 80000n, leoB: 10000n, aClearingPayable: 10000n, bClearingReceivable: 10000n, aRes: 50000n, bRes: 20000n });
  positions(replay(l, 2), { maya: 85000n, leoB: 5000n, aClearingReceivable: 5000n, bClearingPayable: 5000n, aRes: 50000n, bRes: 20000n });
  assert.deepEqual(replay(l, 3).gl, replay(l, 2).gl);
  positions(close(l), { maya: 85000n, leoB: 5000n, aClearingPayable: 0n, aClearingReceivable: 0n, bClearingReceivable: 0n, bClearingPayable: 0n, aRes: 45000n, bRes: 25000n, rA: 45000n, rB: 25000n });
});

test('the outline, chapter order and old links follow the course', async () => {
  const { outline } = await import('../../src/accounting/outline.ts');
  const { aliases, chapterIndex } = await import('../../src/accounting/course.ts');
  assert.deepEqual(
    outline.map(([id, name]) => [id, name]),
    course.map((c) => [c.id, c.name])
  );
  assert.deepEqual(
    course.filter((c) => c.group === 'core').map((c) => c.id),
    ['cash', 'on-us', 'faster-payments', 'international', 'exceptions']
  );
  assert.equal(course[chapterIndex('fundamentals')].id, 'cash');
  assert.equal(course[chapterIndex('correspondent')].id, 'international');
  assert.equal(chapterIndex('no-such-chapter'), -1);
  for (const id of Object.values(aliases)) assert.ok(chapterIndex(id) >= 0);
});
