import { accounts, details, definition, roleClass, normalSide, reporting, value } from './model.ts';
import { verifyCashReceipt } from './contracts.ts';
import type { Book, Event, Item, Lesson, Operation, Rail, State, Status } from './model.ts';

function fail(message: string): never {
  throw Error(message);
}
export function report(s: State, book: Book) {
  const totals = { asset: 0n, liability: 0n, equity: 0n, income: 0n, expense: 0n };
  for (const [id, n] of Object.entries(s.gl)) {
    const account = accounts[id];
    if (account.book === book) totals[roleClass[account.role]] += reporting(n, account.currency);
  }
  const profit = totals.income - totals.expense;
  return { ...totals, profit, closingEquity: totals.equity + profit };
}
export function checkState(s: State, pairs: Lesson['pairs'] = []): void {
  const books = new Set<Book>();
  const allocated: Record<string, bigint> = {};
  for (const [id, n] of Object.entries(s.gl)) {
    const a = accounts[id];
    if (!a || typeof n !== 'bigint') fail('Unknown or inexact GL balance: ' + id);
    if (n < 0n) fail('Insufficient funds or an unmodelled overdraft: ' + a.name);
    books.add(a.book);
  }
  for (const [id, n] of Object.entries(s.records)) {
    const d = details[id];
    if (!d || typeof n !== 'bigint' || n < 0n) fail('Invalid detail balance: ' + id);
    if (d.control) {
      if (!(d.control in s.gl) || accounts[d.control].currency !== d.currency)
        fail('Invalid control for ' + id);
      allocated[d.control] = (allocated[d.control] ?? 0n) + n;
    }
  }
  for (const id of Object.keys(s.gl)) {
    if (Object.values(details).some((d) => d.control === id) && allocated[id] !== s.gl[id])
      fail('Detail does not reconcile to ' + id);
  }
  for (const book of books) {
    const p = report(s, book);
    if (p.asset !== p.liability + p.closingEquity) fail('Balance sheet does not balance: ' + book);
  }
  for (const [internal, external] of pairs) {
    if (
      !(internal in s.gl) ||
      !(external in s.gl || external in s.records) ||
      s.gl[internal] !== value(s, external) ||
      accounts[internal].currency !== definition(external).currency
    )
      fail('Counterparty position mismatch: ' + internal);
  }
}
const transitions: Record<'new' | Status, Status[]> = {
  new: ['pending'],
  pending: ['unknown', 'settled', 'rejected'],
  unknown: ['settled', 'rejected'],
  rejected: ['pending', 'refunded'],
  settled: [],
  refunded: [],
};
function controlOperation(s: State, e: Event, op: Operation, rail?: Rail) {
  if (!rail) fail('Settlement accounts have not been configured.');
  const prior = s.ops[op.ref];
  if (!transitions[prior?.status ?? 'new'].includes(op.status)) fail('Unsafe settlement transition.');
  const expectedAttempt = prior
    ? prior.attempt + (prior.status === 'rejected' && op.status === 'pending' ? 1 : 0)
    : 1;
  if (op.attempt !== expectedAttempt) fail('Wrong settlement attempt.');
  if (op.status === 'settled' || op.status === 'rejected') {
    if (
      e.proof?.outcome !== op.status ||
      e.proof.ref !== op.ref ||
      e.proof.attempt !== op.attempt ||
      e.proof.source !== 'settlement ledger'
    )
      fail('Definitive linked settlement evidence is required.');
  }
  const instruction = e.mandate?.instruction;
  const original = prior
    ? s.history.find((x) => x.operation?.ref === op.ref)?.mandate?.instruction
    : instruction;
  if (!original || original.ref !== op.ref || original.amount <= 0n)
    fail('Payment instruction missing.');
  if (
    instruction &&
    (instruction.ref !== original.ref ||
      instruction.amount !== original.amount ||
      instruction.from !== original.from ||
      instruction.to !== original.to ||
      instruction.currency !== original.currency)
  )
    fail('Instruction changed during recovery.');
  const n = original.amount;
  const payer = details[rail.payer],
    payee = details[rail.payee];
  if (
    !payer?.control ||
    !payee?.control ||
    original.from !== payer.owner ||
    original.to !== payee.owner ||
    payer.currency !== original.currency ||
    payee.currency !== original.currency
  )
    fail('Incorrect settlement parties or currency.');
  // A retry can release the original payable once. It cannot create a second customer debit.
  const expected: [string, string][] = !prior
    ? [
        [payer.control, 'Dr'],
        [rail.payable, 'Cr'],
      ]
    : op.status === 'settled'
      ? [
          [rail.payable, 'Dr'],
          [rail.senderReserve, 'Cr'],
          [rail.receiverReserve, 'Dr'],
          [payee.control, 'Cr'],
          [rail.centralSender, 'Dr'],
          [rail.centralReceiver, 'Cr'],
        ]
      : op.status === 'refunded'
        ? [
            [rail.payable, 'Dr'],
            [payer.control, 'Cr'],
          ]
        : [];
  const lines = e.journals.flatMap((j) => j.lines);
  if (
    lines.length !== expected.length ||
    expected.some(([a, d]) => !lines.some((l) => l.account === a && l.side === d && l.amount === n))
  )
    fail('Settlement postings do not fulfil the instruction.');
  const record = !prior
    ? rail.payer
    : op.status === 'settled'
      ? rail.payee
      : op.status === 'refunded'
        ? rail.payer
        : '';
  if (
    e.changes.length !== (record ? 1 : 0) ||
    (record && (e.changes[0].record !== record || e.changes[0].amount !== (!prior ? -n : n)))
  )
    fail('Wrong payment party or amount.');
}
export function apply(s: State, e: Event, pairs: Lesson['pairs'] = [], rail?: Rail): State {
  if (!e.id || s.history.some((h) => h.id === e.id)) fail('Duplicate event reference.');
  verifyCashReceipt(e);
  if (e.cashReceipt && s.history.some((h) => h.cashReceipt?.ref === e.cashReceipt!.ref))
    fail('Duplicate counter receipt reference.');
  if (e.operation) controlOperation(s, e, e.operation, rail);
  if (e.mandate) {
    const { instruction, allocations } = e.mandate;
    if (!instruction.ref || instruction.amount <= 0n) fail('Invalid instruction amount.');
    for (const leg of allocations) {
      const d = details[leg.record];
      const rows = e.changes.filter((row) => row.record === leg.record);
      if (
        !d ||
        d.currency !== instruction.currency ||
        d.owner !== (leg.sign < 0 ? instruction.from : instruction.to) ||
        rows.length !== 1 ||
        rows[0].amount !== BigInt(leg.sign) * instruction.amount
      )
        fail('Instruction owner or amount mismatch.');
    }
  }
  const next: State = {
    gl: { ...s.gl },
    records: { ...s.records },
    ops: { ...s.ops },
    history: [...s.history, e],
  };
  for (const j of e.journals) {
    let debit = 0n,
      credit = 0n;
    if (j.lines.length < 2) fail('A journal needs at least two lines.');
    for (const l of j.lines) {
      const a = accounts[l.account];
      if (!a || !(l.account in next.gl) || a.book !== j.book)
        fail('Account belongs to the wrong book or is closed.');
      if (typeof l.amount !== 'bigint' || l.amount <= 0n || !['Dr', 'Cr'].includes(l.side))
        fail('Invalid posting line.');
      const gbp = reporting(l.amount, a.currency);
      if (l.side === 'Dr') debit += gbp;
      else credit += gbp;
      next.gl[l.account] += (l.side === normalSide(roleClass[a.role]) ? 1n : -1n) * l.amount;
    }
    if (debit !== credit) fail('Unbalanced journal in ' + j.book);
  }
  for (const r of e.changes) {
    if (!(r.record in s.records) || typeof r.amount !== 'bigint') fail('Invalid detail posting.');
    next.records[r.record] += r.amount;
  }
  if (e.operation) next.ops[e.operation.ref] = { ...e.operation };
  if (e.statementItems) {
    const issues = reconcile(
      next.history.flatMap((h) => (h.advice ? [h.advice] : [])),
      next.history.flatMap((h) => h.statementItems ?? [])
    );
    if (issues.length) fail('Statement mismatch: ' + issues.join(', '));
    if (
      value(next, 'statement') !== value(next, 'nostro') ||
      value(next, 'fundStmt') !== value(next, 'funding')
    )
      fail('Statement closing balances disagree.');
  }
  checkState(next, pairs);
  return next;
}
export function replay(l: Lesson, cursor: number): State {
  if (!Number.isInteger(cursor) || cursor < 0 || cursor > l.stages.length)
    fail('Invalid playback step.');
  if (
    l.requiredIds &&
    (l.stages.length !== l.requiredIds.length || l.stages.some((e, i) => e.id !== l.requiredIds![i]))
  )
    fail('Missing, repeated or out-of-order transaction reference.');
  checkState(l.opening, l.pairs);
  return l.stages.slice(0, cursor).reduce((s, e) => apply(s, e, l.pairs, l.rail), l.opening);
}
export function movement(before: State, after: State, e?: Event) {
  if (!e?.route) return undefined;
  const { ref } = e.route;
  if (!(ref in before.gl || ref in before.records)) fail('Invalid movement reference.');
  const delta = value(after, ref) - value(before, ref);
  return { ...e.route, amount: delta < 0n ? -delta : delta };
}
export function reconcile(expected: Item[], reported: Item[]): string[] {
  const issues: string[] = [];
  const keys = new Set([...expected, ...reported].map((row) => row.ref));
  for (const ref of keys) {
    const a = expected.filter((row) => row.ref === ref),
      b = reported.filter((row) => row.ref === ref);
    if (a.length !== 1 || b.length !== 1) {
      issues.push(
        ref +
          ' · ' +
          (!a.length ? 'unexpected reference' : !b.length ? 'missing entry' : 'duplicate reference')
      );
      continue;
    }
    for (const key of ['from', 'to', 'amount', 'currency'] as const) {
      if (a[0][key] !== b[0][key])
        issues.push(
          ref +
            ' · ' +
            {
              from: 'wrong payer',
              to: 'wrong beneficiary',
              amount: 'wrong amount',
              currency: 'wrong currency',
            }[key]
        );
    }
  }
  return issues;
}
