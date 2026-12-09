// Expected values are written by hand from the scenario, not read back from the engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { firstDeposit } from '../../src/accounting/foundations.ts';
import { replay } from '../../src/accounting/engine.ts';
import { journalRows, countResult } from '../../src/accounting/views.ts';
import { cashCount } from '../../src/accounting/cash-controls.ts';
import { journal, parseAmount, state } from '../../src/accounting/model.ts';
import type { Event } from '../../src/accounting/model.ts';

const postingStep = (l: ReturnType<typeof firstDeposit>) => l.stages.findIndex((e) => e.journals.length > 0);

test('a £1,000 deposit posts Dr teller cash and Cr customer deposits, each from zero to £1,000', () => {
  const l = firstDeposit(100000n);
  const k = postingStep(l);
  const [book] = journalRows(l.stages[k], replay(l, k), replay(l, k + 1));
  const row = Object.fromEntries(book.rows.map((r) => [r.accountId, r]));
  assert.deepEqual(
    [row.tellerCash.side, row.tellerCash.amount, row.tellerCash.opening, row.tellerCash.resulting],
    ['Dr', 100000n, 0n, 100000n]
  );
  assert.deepEqual(
    [row.deposits.side, row.deposits.amount, row.deposits.opening, row.deposits.resulting],
    ['Cr', 100000n, 0n, 100000n]
  );
  assert.equal(row.tellerCash.entity, 'Sending bank');
});

test('a partial deposit of £732.17 keeps pence exact on both postings', () => {
  const l = firstDeposit(parseAmount('732.17'));
  const k = postingStep(l);
  const [book] = journalRows(l.stages[k], replay(l, k), replay(l, k + 1));
  for (const row of book.rows) {
    assert.equal(row.amount, 73217n);
    assert.equal(row.resulting, 73217n);
  }
});

test('a repeated account in one journal carries its running balance from line to line', () => {
  const j = journal('alder', { account: 'tellerCash', side: 'Dr', amount: 10000n }, { account: 'tellerCash', side: 'Cr', amount: 4000n });
  const before = state({ tellerCash: 0n }, {});
  const e = { id: 'synthetic', journals: [j], changes: [] } as unknown as Event;
  const [book] = journalRows(e, before);
  assert.deepEqual(
    book.rows.map((r) => [r.side, r.opening, r.resulting]),
    [
      ['Dr', 0n, 10000n],
      ['Cr', 10000n, 6000n],
    ]
  );
});

test('a £20 short count is an open exception and the booked balances are unchanged', () => {
  const l = firstDeposit(100000n);
  const k = postingStep(l);
  const after = replay(l, k + 1);
  const proof = cashCount(l, after, 'till', 98000n);
  assert.equal(proof.difference, -2000n);
  assert.equal(
    countResult(proof.difference, 'GBP'),
    '£20 short. Exception open: booked balances stay as recorded until the difference is explained.'
  );
  assert.equal(after.gl.deposits, 100000n, 'the customer deposit is still £1,000');
});

test('a matching or missing count gives the plain result', () => {
  assert.equal(countResult(0n, 'GBP'), 'Count matches the register.');
  assert.equal(countResult(undefined, 'GBP'), 'Awaiting a physical count.');
});
