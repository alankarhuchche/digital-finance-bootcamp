import { cr, dr, change, event, journal, marker, money, recordTransfer, route, state } from './model.ts';
import type { Lesson } from './model.ts';

export const cashMap = [
  marker('person', 'Maya', 'person', 'wallet'),
  marker('vault', 'Bank vault', 'vault', 'vault'),
  marker('account', 'Maya’s account', 'book', 'maya'),
];
export const fundamentals: [string, string][] = [
  [
    'Asset and liability',
    'An asset is a resource the bank controls. Cash on hand can fund a withdrawal. A liability is an obligation. Maya can require the bank to pay her or someone she names. Her positive balance is her asset and the bank’s liability.',
  ],
  [
    'Equity, income and expenses',
    'Equity is what remains for owners after liabilities. Income increases equity through performance, and expenses reduce it. A £1 fee earned can raise profit. Accepting £1 with a promise to repay £1 leaves profit unchanged.',
  ],
  [
    'Debit and credit',
    'Debit is the left side of an account and credit the right. Assets and expenses increase on the left. Liabilities, equity and income increase on the right. A credit on Maya’s statement increases what her bank owes her.',
  ],
  [
    'Journal, general ledger and subledger',
    'A journal records one event in debit and credit lines. The general ledger (GL) collects those lines by account. A customer subledger lists each person’s balance. Adding the subledger again to its GL control would count the same obligation twice.',
  ],
  [
    'Trial balance and balance sheet',
    'A trial balance lists closing debit and credit balances for all GL accounts, including income and expenses. The balance sheet groups assets, liabilities and equity at a point in time. Equal totals can still hide a payment booked to the wrong customer.',
  ],
];
export function firstDeposit(n: bigint): Lesson {
  return {
    id: 'fundamentals',
    name: 'Accounting fundamentals',
    title: 'The first deposit',
    unit: 'GBP',
    default: 100000n,
    min: 1n,
    max: 100000n,
    intro:
      'Maya walks into Alder Bank with £1,000 in cash. She opens her first account. Follow the cash and the promise the bank makes in return.',
    opening: state({ vault: 0n, deposits: 0n }, { wallet: 100000n, till: 0n, maya: 0n }),
    pairs: [],
    markers: cashMap,
    openingText:
      'Maya owns the cash in her hand. The branch has received nothing. The two bank balances shown start at zero.',
    stages: [
      event(
        'D01-open',
        'Open account',
        'The teller creates Maya’s customer record. Opening an empty account changes neither the bank’s assets nor its obligations.',
        'Account application and customer identifier recorded. No value posted.'
      ),
      event(
        'D01-post',
        'Accept cash',
        'The teller accepts ' +
          money(n) +
          '. Alder now controls that cash and owes Maya the same amount on demand. Both journal lines take effect together.',
        'A counted cash receipt identifies Maya, the branch and the deposit amount.',
        {
          journals: [journal('alder', dr('vault', n), cr('deposits', n))],
          changes: [change('wallet', -n), change('till', n), change('maya', n)],
          cashReceipt: {
            ref: 'D01',
            kind: 'in',
            amount: n,
            wallet: 'wallet',
            till: 'till',
            customer: 'maya',
          },
          mandate: recordTransfer('D01', 'wallet', 'till', n),
          route: route('person', 'vault', 'vault', 'Cash accepted'),
        }
      ),
      event(
        'D01-match',
        'Match receipt',
        'The teller checks the receipt against the cash count and Maya’s account. The GL contains one cash asset and one deposit liability. The customer record identifies who can claim it.',
        'Receipt, customer allocation, till count and deposit control agree. Maya can withdraw or instruct a payment.'
      ),
    ],
    question: 'After the deposit, how much profit has Alder earned?',
    choices: ['The amount deposited', '£0', 'Half the deposit'],
    answer: 1,
    why: 'Alder controls more cash and owes exactly as much to Maya. There is no fee or interest in this transaction.',
    notes: fundamentals,
    sources: ['framework', 'ias32', 'm4', 'trial'],
  };
}
