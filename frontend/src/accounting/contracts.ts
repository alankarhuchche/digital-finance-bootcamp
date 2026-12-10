import { accounts, details } from './model.ts';
import type { Event } from './model.ts';

// The simulated counter voucher names the customer, till, direction and amount before posting.
export function verifyCashReceipt(e: Event): void {
  const r = e.cashReceipt;
  if (!r) return;
  const hand = details[r.wallet],
    till = details[r.till],
    customer = details[r.customer];
  const cash = till?.control,
    deposit = customer?.control;
  if (
    !r.ref ||
    !hand ||
    !['in', 'out'].includes(r.kind) ||
    r.ref !== e.mandate?.instruction.ref ||
    !cash ||
    !deposit ||
    r.amount <= 0n ||
    hand.owner !== customer.owner ||
    hand.currency !== customer.currency ||
    till.currency !== hand.currency ||
    accounts[cash].role !== 'cash' ||
    accounts[deposit].role !== 'deposit' ||
    accounts[cash].book !== accounts[deposit].book
  ) {
    throw Error('Cash receipt ownership or classification is invalid.');
  }
  const inward = r.kind === 'in';
  const sign = inward ? 1n : -1n;
  const required: [[string, bigint], [string, bigint], [string, bigint]] = [
    [r.wallet, -sign * r.amount],
    [r.till, sign * r.amount],
    [r.customer, sign * r.amount],
  ];
  if (
    e.changes.length !== required.length ||
    required.some(([id, amount]) => !e.changes.some((x) => x.record === id && x.amount === amount))
  ) {
    throw Error('Cash receipt does not reconcile to the named customer and custody records.');
  }
  const lines = e.journals.flatMap((j) => j.lines);
  const matches = (id: string, side: string) =>
    lines.some((l) => l.account === id && l.side === side && l.amount === r.amount);
  if (
    lines.length !== 2 ||
    !matches(cash, inward ? 'Dr' : 'Cr') ||
    !matches(deposit, inward ? 'Cr' : 'Dr')
  ) {
    throw Error(
      'Cash receipt requires the receiving or paying teller’s cash GL and customer deposits at face value.'
    );
  }
}

// Ordered references come from the lesson brief. A missing stage can leave a perfectly balanced GL.
export function expectedRefs(id: string, variant: string): string[] {
  const lists: Record<string, string> = {
    cash: 'D01-open D01-post D01-match W01',
    'on-us': 'P03-instruct P03-book',
    'faster-payments': 'FPS-out FPS-back FPS-cycle FPS-settle',
    international: 'P-205-debit P-205-send P-205-settle P-205-credit FX-311-cover P-205-stmt',
    interbank: 'P-104-debit P-104-clear P-104-settle-1',
    lending: 'L01-draw L01-spend L01-earn L01-accrue L01-principal L01-interest',
    fx: 'FX01-quote FX01-book FX01-price FX01-cover',
    digital: 'T-91-issue T-92-move T-93-redeem S-94-issue S-95-redeem',
  };
  if (id === 'exceptions') {
    const closes: Record<string, string> = {
      refund: 'P-205-reject P-205-refund',
      retry: 'P-205-reject P-205-retry P-205-settle-2 P-205-stmt',
      cancel: 'P-205-request P-205-cancel P-205-refund',
      recall: 'P-205-request P-205-settle-1 P-205-pending P-205-stmt',
    };
    const close = closes[variant] ?? 'P-205-settle-1 P-205-stmt';
    return ('P-205-debit P-205-send P-205-silent ' + close).split(' ');
  }
  return lists[id].split(' ');
}
