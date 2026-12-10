import { accounts, details, definition, roleClass, normalSide, reporting, value } from './model.ts';
import { verifyCashReceipt } from './contracts.ts';
import type { Book, Event, Item, Lesson, Line, Operation, Rail, RailLeg, State, Status } from './model.ts';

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
  pending: ['unknown', 'settled', 'rejected', 'cancelled'],
  unknown: ['settled', 'rejected', 'cancelled'],
  rejected: ['pending', 'refunded'],
  cancelled: ['pending', 'refunded'],
  settled: [],
  refunded: [],
};
const sameItem = (a: Item, b: Item) =>
  a.ref === b.ref &&
  a.amount === b.amount &&
  a.from === b.from &&
  a.to === b.to &&
  a.currency === b.currency &&
  a.source?.amount === b.source?.amount &&
  a.source?.currency === b.source?.currency;
// Each expected leg must be used exactly once, and nothing else may post.
function fulfils(lines: Line[], legs: RailLeg[]) {
  const left = [...legs];
  for (const l of lines) {
    const i = left.findIndex((x) => x.account === l.account && x.side === l.side && x.amount === l.amount);
    if (i < 0) return false;
    left.splice(i, 1);
  }
  return left.length === 0;
}
function controlOperation(s: State, e: Event, op: Operation, rail?: Rail) {
  if (!rail) fail('Settlement accounts have not been configured.');
  const prior = s.ops[op.ref];
  if (!transitions[prior?.status ?? 'new'].includes(op.status)) fail('Unsafe settlement transition.');
  const expectedAttempt = prior
    ? prior.attempt + ((prior.status === 'rejected' || prior.status === 'cancelled') && op.status === 'pending' ? 1 : 0)
    : 1;
  if (op.attempt !== expectedAttempt) fail('Wrong settlement attempt.');
  if (op.status === 'settled' || op.status === 'rejected' || op.status === 'cancelled') {
    if (
      e.proof?.outcome !== op.status ||
      e.proof.ref !== op.ref ||
      e.proof.attempt !== op.attempt ||
      !(rail.proofs[op.status] ?? []).includes(e.proof.source)
    )
      fail('Definitive linked settlement evidence is required.');
  }
  const instruction = e.mandate?.instruction;
  const original = prior
    ? s.history.find((x) => x.operation?.ref === op.ref)?.mandate?.instruction
    : instruction;
  if (!original || original.ref !== op.ref || original.amount <= 0n)
    fail('Payment instruction missing.');
  if (instruction && !sameItem(instruction, original)) fail('Instruction changed during recovery.');
  const payer = details[rail.payer],
    payee = details[rail.payee];
  const debit = original.source ?? { amount: original.amount, currency: original.currency };
  if (
    !payer?.control ||
    !payee?.control ||
    original.from !== payer.owner ||
    original.to !== payee.owner ||
    payer.currency !== debit.currency ||
    payee.currency !== original.currency
  )
    fail('Incorrect settlement parties or currency.');
  // The contract itself must pay this instruction: debit the payer, credit the payee, refund the payer.
  const has = (legs: RailLeg[], account: string, side: 'Dr' | 'Cr', amount: bigint) =>
    legs.some((l) => l.account === account && l.side === side && l.amount === amount);
  if (
    !has(rail.debit, payer.control, 'Dr', debit.amount) ||
    !has(rail.settled, payee.control, 'Cr', original.amount) ||
    !has(rail.refunded, payer.control, 'Cr', debit.amount)
  )
    fail('Settlement contract does not fulfil the instruction.');
  // A retry can release the original payable once. It cannot create a second customer debit.
  const expected = !prior
    ? rail.debit
    : op.status === 'settled'
      ? rail.settled
      : op.status === 'refunded'
        ? rail.refunded
        : [];
  if (!fulfils(e.journals.flatMap((j) => j.lines), expected))
    fail('Settlement postings do not fulfil the instruction.');
  const record = !prior
    ? rail.payer
    : op.status === 'settled'
      ? rail.payee
      : op.status === 'refunded'
        ? rail.payer
        : '';
  const amount = !prior ? -debit.amount : op.status === 'settled' ? original.amount : debit.amount;
  if (
    e.changes.length !== (record ? 1 : 0) ||
    (record && (e.changes[0].record !== record || e.changes[0].amount !== amount))
  )
    fail('Wrong payment party or amount.');
}
// A camt.056 only asks. The correspondent's camt.029 answers it, and only a confirmed cancellation
// changes the payment. A request needs a payment that can still be stopped or refunded by the
// beneficiary's bank, and an answer needs a request on file.
function controlCancellation(s: State, e: Event) {
  const c = e.cancellation;
  if (!c) fail('A cancellation needs the correspondent’s answer to a request.');
  const op = s.ops[c.ref];
  const asked = s.history.some((h) => h.cancellation?.ref === c.ref && h.cancellation.status === 'requested');
  if (c.status === 'requested') {
    if (!op || !['pending', 'unknown', 'settled'].includes(op.status))
      fail('Nothing is left to cancel for this payment.');
    if (asked) fail('Duplicate cancellation request.');
  } else if (!asked) fail('No cancellation request is on file.');
  if ((c.status === 'cancelled') !== (e.operation?.ref === c.ref && e.operation.status === 'cancelled'))
    fail('A cancellation answer must match the payment status.');
}
export function apply(s: State, e: Event, pairs: Lesson['pairs'] = [], rail?: Rail): State {
  if (!e.id || s.history.some((h) => h.id === e.id)) fail('Duplicate event reference.');
  verifyCashReceipt(e);
  if (e.cashReceipt && s.history.some((h) => h.cashReceipt?.ref === e.cashReceipt!.ref))
    fail('Duplicate counter receipt reference.');
  if (e.operation) controlOperation(s, e, e.operation, rail);
  if (e.cancellation || e.operation?.status === 'cancelled') controlCancellation(s, e);
  if (e.mandate) {
    const { instruction, allocations } = e.mandate;
    if (!instruction.ref || instruction.amount <= 0n) fail('Invalid instruction amount.');
    for (const leg of allocations) {
      const d = details[leg.record];
      // The payer side may be in another currency when the instruction carries a source amount.
      const side = leg.sign < 0 && instruction.source ? instruction.source : instruction;
      const rows = e.changes.filter((row) => row.record === leg.record);
      if (
        !d ||
        d.currency !== side.currency ||
        d.owner !== (leg.sign < 0 ? instruction.from : instruction.to) ||
        rows.length !== 1 ||
        rows[0].amount !== BigInt(leg.sign) * side.amount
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
    if ('statement' in next.records && value(next, 'statement') !== value(next, 'nostro'))
      fail('Statement closing balance disagrees with the Nostro.');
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
