import { accounts, details } from './model.ts';
import type { Currency, Event, Lesson, State } from './model.ts';

export function cashCount(lesson: Lesson, state: State, location: string, observed?: bigint) {
  if (!lesson.cashLocations?.includes(location)) throw Error('Unknown cash location.');
  if (observed !== undefined && observed < 0n) throw Error('A cash count cannot be negative.');
  const opening = lesson.opening.records[location];
  const movement = state.history
    .flatMap((e) => e.changes)
    .filter((c) => c.record === location)
    .reduce((sum, c) => sum + c.amount, 0n);
  const expected = opening + movement;
  if (expected !== state.records[location]) throw Error('Location register differs from its history.');
  return {
    opening,
    movement,
    expected,
    observed,
    difference: observed === undefined ? undefined : observed - expected,
  };
}

export interface CashItem {
  ref: string;
  customer: string;
  location: string;
  currency: Currency;
  customerChange: bigint;
}

export function matchCashItem(voucher: CashItem, entry: CashItem): string[] {
  const errors: string[] = [];
  if (voucher.ref !== entry.ref) errors.push('Reference differs');
  if (voucher.customer !== entry.customer) errors.push('Wrong customer');
  if (voucher.location !== entry.location) errors.push('Wrong till');
  if (voucher.currency !== entry.currency) errors.push('Wrong currency');
  if (voucher.customerChange !== entry.customerChange) errors.push('Amount or direction differs');
  return errors;
}

// The voucher and the posted customer detail are distinct inputs. A GL total identifies neither customer.
export function cashItems(e: Event): { voucher: CashItem; entry: CashItem } | undefined {
  const receipt = e.cashReceipt;
  if (!receipt) return;
  const allocation = e.changes.find((c) => {
    const control = details[c.record].control;
    return control && accounts[control].role === 'deposit';
  });
  const custody = e.changes.find((c) => {
    const control = details[c.record].control;
    return control && accounts[control].role === 'cash';
  });
  if (!allocation || !custody || !e.mandate) throw Error('Missing linked cash posting.');
  return {
    voucher: {
      ref: receipt.ref,
      customer: receipt.customer,
      location: receipt.till,
      currency: details[receipt.wallet].currency,
      customerChange: receipt.kind === 'in' ? receipt.amount : -receipt.amount,
    },
    entry: {
      ref: e.mandate.instruction.ref,
      customer: allocation.record,
      location: custody.record,
      currency: details[allocation.record].currency,
      customerChange: allocation.amount,
    },
  };
}
