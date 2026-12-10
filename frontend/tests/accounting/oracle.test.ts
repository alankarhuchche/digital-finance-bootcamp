// Expected figures come from "Expected outcomes, written before implementation" in
// docs/bank-accounting/design.md. They are typed here by hand, not read back from the scenarios.
import test from 'node:test';
import assert from 'node:assert/strict';
import { course } from '../../src/accounting/course.ts';
import { apply, reconcile, replay, report } from '../../src/accounting/engine.ts';
import { cashCount, cashItems, matchCashItem } from '../../src/accounting/cash-controls.ts';
import { value } from '../../src/accounting/model.ts';
import type { Lesson, Side } from '../../src/accounting/model.ts';
import { decisions, evidenceTrail, journalRows, openItems, sampleCheck } from '../../src/accounting/views.ts';

const chapter = (id: string, variant?: string) => {
  const c = course.find((x) => x.id === id)!;
  return c.build(c.start, variant ?? c.variants[0]);
};
// The cursor after an event has been applied.
const after = (l: Lesson, id: string) => {
  const i = l.stages.findIndex((e) => e.id === id);
  assert.ok(i >= 0, 'missing event ' + id);
  return i + 1;
};
type Row = [entity: string, account: string, side: Side, amount: bigint, opening: bigint, resulting: bigint];
const key = (r: Row) => r.slice(0, 3).join('|');
function posts(l: Lesson, id: string, expected: Row[], ordered = false) {
  const i = after(l, id);
  const rows = journalRows(l, l.stages[i - 1], replay(l, i - 1)).map(
    (r): Row => [r.entity, r.accountId, r.side, r.amount, r.opening!, r.resulting!]
  );
  if (ordered) assert.deepEqual(rows, expected, id);
  else assert.deepEqual([...rows].sort((a, b) => key(a).localeCompare(key(b))), [...expected].sort((a, b) => key(a).localeCompare(key(b))), id);
}
function noPosting(l: Lesson, id: string) {
  const i = after(l, id);
  assert.equal(l.stages[i - 1].journals.length, 0, id);
  assert.deepEqual(replay(l, i).gl, replay(l, i - 1).gl, id);
}
function holds(l: Lesson, cursor: number, expected: Record<string, bigint>) {
  const s = replay(l, cursor);
  for (const [id, n] of Object.entries(expected)) assert.equal(value(s, id), n, id + ' at step ' + cursor);
}
const CB = 'Customer’s bank';
const BB = 'Beneficiary’s bank';
const UK = 'Sending bank (UK)';
const US = 'US correspondent';

test('1 · cash deposit and withdrawal: £1,000 in, £200 out', () => {
  const l = chapter('cash');
  holds(l, 0, { tellerCash: 0n, deposits: 0n, wallet: 100000n, maya: 0n, till: 0n });
  noPosting(l, 'D01-open');
  posts(l, 'D01-post', [
    [CB, 'tellerCash', 'Dr', 100000n, 0n, 100000n],
    [CB, 'deposits', 'Cr', 100000n, 0n, 100000n],
  ]);
  holds(l, after(l, 'D01-post'), { maya: 100000n, till: 100000n, wallet: 0n });
  noPosting(l, 'D01-match');
  posts(l, 'W01', [
    [CB, 'deposits', 'Dr', 20000n, 100000n, 80000n],
    [CB, 'tellerCash', 'Cr', 20000n, 100000n, 80000n],
  ]);
  holds(l, after(l, 'W01'), { maya: 80000n, till: 80000n, wallet: 20000n });
  for (let i = 0; i <= l.stages.length; i++) assert.equal(report(replay(l, i), 'alder').profit, 0n);
});

test('1 · a £980 count opens a £20 shortage and Customer’s account stays £1,000', () => {
  const l = chapter('cash');
  const s = replay(l, after(l, 'D01-match'));
  assert.equal(cashCount(l, s, 'till', 98000n).difference, -2000n);
  assert.equal(s.records.maya, 100000n);
  assert.equal(s.gl.tellerCash, 100000n);
  // A credit to Beneficiary fails the receipt match even when the drawer count is exact.
  const { voucher, entry } = cashItems(l.stages[after(l, 'D01-post') - 1])!;
  assert.deepEqual(matchCashItem(voucher, entry), []);
  assert.deepEqual(matchCashItem(voucher, { ...entry, customer: 'leo' }), ['Wrong customer']);
  assert.equal(cashCount(l, s, 'till', 100000n).difference, 0n);
});

test('2 · same-bank payment of £100 moves claims inside one deposit control', () => {
  const l = chapter('on-us');
  holds(l, 0, { maya: 100000n, leo: 0n, deposits: 100000n });
  noPosting(l, 'P03-instruct');
  posts(
    l,
    'P03-book',
    [
      [CB, 'deposits', 'Dr', 10000n, 100000n, 90000n],
      [CB, 'deposits', 'Cr', 10000n, 90000n, 100000n],
    ],
    true
  );
  const i = after(l, 'P03-book');
  assert.deepEqual(
    journalRows(l, l.stages[i - 1], replay(l, i - 1)).map((r) => r.allocation),
    ['Customer’s account', 'Beneficiary’s account']
  );
  holds(l, i, { maya: 90000n, leo: 10000n, deposits: 100000n, tellerCash: 80000n, vaultCash: 20000n });
});

test('3 · Faster Payments: £100 out, £50 back, £50 net settled in reserves', () => {
  const l = chapter('faster-payments');
  holds(l, 0, { aRes: 50000n, deposits: 90000n, maya: 90000n, bRes: 20000n, bDeposits: 0n, rA: 50000n, rB: 20000n });
  posts(l, 'FPS-out', [
    [CB, 'deposits', 'Dr', 10000n, 90000n, 80000n],
    [CB, 'aClearingPayable', 'Cr', 10000n, 0n, 10000n],
    [BB, 'bClearingReceivable', 'Dr', 10000n, 0n, 10000n],
    [BB, 'bDeposits', 'Cr', 10000n, 0n, 10000n],
  ]);
  holds(l, 1, { maya: 80000n, leoB: 10000n, rA: 50000n, rB: 20000n });
  posts(l, 'FPS-back', [
    [CB, 'aClearingReceivable', 'Dr', 5000n, 0n, 5000n],
    [CB, 'deposits', 'Cr', 5000n, 80000n, 85000n],
    [BB, 'bDeposits', 'Dr', 5000n, 10000n, 5000n],
    [BB, 'bClearingPayable', 'Cr', 5000n, 0n, 5000n],
  ]);
  holds(l, 2, { maya: 85000n, leoB: 5000n });
  noPosting(l, 'FPS-cycle');
  // The net position at the cut-off: Customer's bank owes £50, Beneficiary's bank is owed £50.
  const cycle = replay(l, after(l, 'FPS-cycle'));
  assert.equal(cycle.gl.aClearingPayable - cycle.gl.aClearingReceivable, 5000n);
  assert.equal(cycle.gl.bClearingReceivable - cycle.gl.bClearingPayable, 5000n);
  posts(l, 'FPS-settle', [
    [CB, 'aClearingPayable', 'Dr', 10000n, 10000n, 0n],
    [CB, 'aClearingReceivable', 'Cr', 5000n, 5000n, 0n],
    [CB, 'aRes', 'Cr', 5000n, 50000n, 45000n],
    [BB, 'bClearingPayable', 'Dr', 5000n, 5000n, 0n],
    [BB, 'bRes', 'Dr', 5000n, 20000n, 25000n],
    [BB, 'bClearingReceivable', 'Cr', 10000n, 10000n, 0n],
    ['Bank of England', 'rA', 'Dr', 5000n, 50000n, 45000n],
    ['Bank of England', 'rB', 'Cr', 5000n, 20000n, 25000n],
  ]);
});

test('4 · international payment: £1,000 debited, $1,200 credited, £40 FX income', () => {
  const l = chapter('international');
  holds(l, 0, { aRes: 200000n, nostro: 300000n, deposits: 200000n, aCap: 240000n, bFunds: 300000n, vostro: 300000n, leoUSD: 0n, statement: 300000n });
  assert.equal(report(l.opening, 'alder').asset, 440000n);
  posts(l, 'P-205-debit', [
    [UK, 'deposits', 'Dr', 100000n, 200000n, 100000n],
    [UK, 'usdRemittancePayable', 'Cr', 120000n, 0n, 120000n],
    [UK, 'fxIncome', 'Cr', 4000n, 0n, 4000n],
  ]);
  const debit = journalRows(l, l.stages[0], l.opening).find((r) => r.accountId === 'usdRemittancePayable')!;
  assert.equal(debit.currency, 'USD');
  assert.equal(debit.booked, 96000n);
  noPosting(l, 'P-205-send');
  holds(l, after(l, 'P-205-send'), { usdRemittancePayable: 120000n, nostro: 300000n, vostro: 300000n });
  posts(l, 'P-205-settle', [
    [UK, 'usdRemittancePayable', 'Dr', 120000n, 120000n, 0n],
    [UK, 'nostro', 'Cr', 120000n, 300000n, 180000n],
    [US, 'vostro', 'Dr', 120000n, 300000n, 180000n],
    [US, 'bIncoming', 'Cr', 120000n, 0n, 120000n],
  ]);
  posts(l, 'P-205-credit', [
    [US, 'bIncoming', 'Dr', 120000n, 120000n, 0n],
    [US, 'bUsdDeposits', 'Cr', 120000n, 0n, 120000n],
  ]);
  holds(l, after(l, 'P-205-credit'), { leoUSD: 120000n });
  posts(l, 'FX-311-cover', [
    [UK, 'nostro', 'Dr', 120000n, 180000n, 300000n],
    [UK, 'aRes', 'Cr', 96000n, 200000n, 104000n],
    [US, 'bFunds', 'Dr', 120000n, 300000n, 420000n],
    [US, 'vostro', 'Cr', 120000n, 180000n, 300000n],
  ]);
  noPosting(l, 'P-205-stmt');
  const close = replay(l, l.stages.length);
  assert.equal(close.records.statement, 300000n);
  assert.equal(close.gl.nostro, 300000n);
  assert.equal(report(close, 'alder').profit, 4000n);
  for (let i = 0; i <= l.stages.length; i++) {
    const s = replay(l, i);
    assert.equal(s.gl.nostro, s.gl.vostro, 'Nostro and Vostro agree at step ' + i);
  }
});

test('5 · the missing confirmation leaves the books unchanged and closes five ways', () => {
  const silent = chapter('exceptions', 'late');
  const cut = after(silent, 'P-205-silent');
  holds(silent, cut, { maya: 100000n, usdRemittancePayable: 120000n, nostro: 300000n, vostro: 300000n, leoUSD: 0n });
  assert.equal(replay(silent, cut).ops['P-205'].status, 'unknown');
  const closing: [string, Record<string, bigint>, number][] = [
    ['late', { maya: 100000n, usdRemittancePayable: 0n, nostro: 180000n, leoUSD: 120000n }, 1],
    ['refund', { maya: 200000n, usdRemittancePayable: 0n, fxIncome: 0n, nostro: 300000n, leoUSD: 0n }, 1],
    ['retry', { maya: 100000n, nostro: 180000n, leoUSD: 120000n }, 2],
    ['cancel', { maya: 200000n, usdRemittancePayable: 0n, fxIncome: 0n, nostro: 300000n, vostro: 300000n, leoUSD: 0n }, 1],
    ['recall', { maya: 100000n, usdRemittancePayable: 0n, nostro: 180000n, vostro: 180000n, leoUSD: 120000n }, 1],
  ];
  for (const [variant, expected, attempt] of closing) {
    const l = chapter('exceptions', variant);
    holds(l, l.stages.length, expected);
    assert.equal(replay(l, l.stages.length).ops['P-205'].attempt, attempt, variant);
  }
  const refund = chapter('exceptions', 'refund');
  posts(refund, 'P-205-refund', [
    [UK, 'usdRemittancePayable', 'Dr', 120000n, 120000n, 0n],
    [UK, 'fxIncome', 'Dr', 4000n, 4000n, 0n],
    [UK, 'deposits', 'Cr', 100000n, 100000n, 200000n],
  ]);
  // Retry and refund are refused until a definitive rejection of attempt 1 arrives.
  const retry = chapter('exceptions', 'retry');
  const s = replay(silent, cut);
  for (const e of [retry.stages[after(retry, 'P-205-retry') - 1], refund.stages[after(refund, 'P-205-refund') - 1]])
    assert.throws(() => apply(s, e, silent.pairs, silent.rail), /Unsafe/);
});

test('5 · a cancellation request allows nothing until the correspondent answers', () => {
  const cancel = chapter('exceptions', 'cancel');
  const recall = chapter('exceptions', 'recall');
  const refund = chapter('exceptions', 'refund');
  const retry = chapter('exceptions', 'retry');
  // The request and both answers move nothing. Only the refund posts, as in the rejection case.
  for (const [l, id] of [
    [cancel, 'P-205-request'],
    [cancel, 'P-205-cancel'],
    [recall, 'P-205-request'],
    [recall, 'P-205-pending'],
  ] as const)
    noPosting(l, id);
  posts(cancel, 'P-205-refund', [
    [UK, 'usdRemittancePayable', 'Dr', 120000n, 120000n, 0n],
    [UK, 'fxIncome', 'Dr', 4000n, 4000n, 0n],
    [UK, 'deposits', 'Cr', 100000n, 100000n, 200000n],
  ]);
  // Between the request and its answer, a refund and a resend are refused as at the cut-off.
  const asked = replay(cancel, after(cancel, 'P-205-request'));
  assert.equal(asked.ops['P-205'].status, 'unknown');
  for (const e of [retry.stages[after(retry, 'P-205-retry') - 1], refund.stages[after(refund, 'P-205-refund') - 1]])
    assert.throws(() => apply(asked, e, cancel.pairs, cancel.rail), /Unsafe/);
  assert.equal(replay(cancel, after(cancel, 'P-205-cancel')).ops['P-205'].status, 'cancelled');

  const step = (l: Lesson, id: string) => {
    const i = after(l, id);
    const [b, s, e] = [replay(l, i - 1), replay(l, i), l.stages[i - 1]];
    const { open, cleared } = openItems(l, b, s, e, { counts: [], sample: 'clean', wrongCustomer: false });
    return { open: open.map((x) => x.text), cleared: cleared.map((x) => x.text), trail: evidenceTrail(l, s, e), decide: decisions(l, s) };
  };
  // The Now cell of one action in the decision table.
  const now = (l: Lesson, id: string, action: string) => {
    const row = step(l, id).decide.split('</tr>').find((r) => r.replace(/<[^>]+>/g, '|').split('|').includes(action));
    return row?.replace(/<[^>]+>/g, '|').split('|').filter((x) => x.trim()).at(-1);
  };
  assert.equal(now(cancel, 'P-205-silent', 'Request cancellation'), 'Allowed');
  assert.equal(now(cancel, 'P-205-request', 'Request cancellation'), 'Sent · no answer yet');
  assert.equal(now(cancel, 'P-205-request', 'Refund'), 'Blocked · no rejection or cancellation on file');
  assert.equal(now(cancel, 'P-205-request', 'Close'), 'Blocked · outcome not proven');
  assert.equal(now(cancel, 'P-205-cancel', 'Request cancellation'), 'Answered · cancelled (CNCL)');
  assert.equal(now(cancel, 'P-205-cancel', 'Refund'), 'Allowed');
  assert.equal(now(cancel, 'P-205-refund', 'Refund'), 'Done');
  assert.equal(now(cancel, 'P-205-refund', 'Close'), 'Allowed');
  assert.ok(step(cancel, 'P-205-request').open.includes('Cancellation request for P-205 · sent, no answer yet'));
  assert.deepEqual(step(cancel, 'P-205-cancel').cleared, ['Cancellation request for P-205 · cancelled (camt.029 CNCL)']);

  // Too late: the payment closes on its own evidence and the request stays open beside it.
  assert.equal(now(recall, 'P-205-settle-1', 'Refund'), 'Not allowed · payment settled');
  assert.equal(now(recall, 'P-205-settle-1', 'Close'), 'Allowed · the cancellation request stays open on its own');
  assert.equal(now(recall, 'P-205-pending', 'Request cancellation'), 'Answered · pending (PDCR)');
  assert.equal(now(recall, 'P-205-pending', 'Close'), 'Allowed · the cancellation request stays open on its own');
  assert.ok(step(recall, 'P-205-pending').open.includes('Cancellation request for P-205 · pending (camt.029 PDCR)'));

  // A payment that will never settle says so, instead of waiting for a credit or a statement entry.
  const done = (l: Lesson) => step(l, l.stages.at(-1)!.id).trail;
  assert.match(done(cancel), /Cancelled \(camt\.029 CNCL\)/);
  assert.match(done(cancel), /None · payment cancelled/);
  assert.match(done(refund), /None · attempt 1 rejected/);
  assert.match(done(recall), /Pending \(camt\.029 PDCR\)/);
  for (const l of [cancel, refund, recall]) assert.doesNotMatch(done(l), /Not yet/, l.stages.at(-1)!.id);
  // The cancellation row appears only where a request is made.
  assert.doesNotMatch(done(refund), /Cancellation request/);
});

test('5 · statement samples balance to the Nostro yet fail item matching', () => {
  const l = chapter('exceptions', 'late');
  const i = after(l, 'P-205-stmt');
  const expected = replay(l, i).history.flatMap((h) => (h.advice ? [h.advice] : []));
  const opening = value(replay(l, i - 1), 'statement');
  const closingOf = (id: string) =>
    l.samples!.find((x) => x.id === id)!.items.reduce((n, x) => n + (x.to === 'Sending bank' ? x.amount : -x.amount), opening);
  assert.deepEqual(reconcile(expected, l.samples!.find((x) => x.id === 'clean')!.items), []);
  for (const [id, issues] of [
    ['reference', ['P-205 · missing entry', 'P-250 · unexpected reference']],
    ['offset', ['P-205 · wrong amount', 'C-77 · unexpected reference']],
  ] as const) {
    assert.equal(closingOf(id), 180000n, id + ' closes at $1,800');
    assert.equal(closingOf(id), replay(l, i).gl.nostro, id + ' agrees with the Nostro');
    assert.deepEqual(reconcile(expected, l.samples!.find((x) => x.id === id)!.items), [...issues]);
  }
});

test('5 · a failed statement sample is never shown as matched elsewhere on the page', () => {
  const views = (l: Lesson, sample: string) => {
    const i = after(l, l.stages.at(-1)!.id);
    const [b, s, e] = [replay(l, i - 1), replay(l, i), l.stages[i - 1]];
    const failed = sampleCheck(l, b, s, e, sample)!.failed;
    const { open, cleared } = openItems(l, b, s, e, { counts: [], sample, wrongCustomer: false });
    return { open: open.map((x) => x.text), cleared: cleared.map((x) => x.text), trail: evidenceTrail(l, s, e, failed), decide: decisions(l, s, failed) };
  };
  const intl = chapter('international');
  const clean = views(intl, 'clean');
  assert.deepEqual(clean.cleared, ['P-205 · matched on the statement', 'FX-311 · matched on the statement']);
  assert.equal(clean.trail.match(/camt\.053 entry matched/g)?.length, 2);
  // An FX trade has no beneficiary to credit, so that stage does not apply to FX-311.
  assert.equal(clean.trail.match(/Does not apply/g)?.length, 1);
  const missing = views(intl, 'missing');
  assert.deepEqual(missing.open, ['P-205 · missing entry', 'FX-311 · missing entry']);
  assert.deepEqual(missing.cleared, []);
  assert.doesNotMatch(missing.trail, /entry matched/);
  assert.equal(missing.trail.match(/camt\.053 · missing entry/g)?.length, 2);
  const moved = views(intl, 'reference');
  assert.deepEqual(moved.cleared, ['FX-311 · matched on the statement']);
  assert.deepEqual(moved.open, ['P-205 · missing entry', 'P-250 · unexpected reference']);

  const late = chapter('exceptions', 'late');
  assert.match(views(late, 'clean').decide, /Close<\/[^>]+>.*?Allowed/s);
  // A statement break is a reconciling item of its own. It does not hold a payment case that the
  // debit notification and the credit confirmation have already proven.
  const offset = views(late, 'offset');
  assert.match(offset.decide, /Allowed · the statement break stays open on its own/);
  assert.deepEqual(offset.open, ['P-205 · wrong amount', 'C-77 · unexpected reference']);
  assert.match(offset.trail, /camt\.053 · wrong amount/);
});
