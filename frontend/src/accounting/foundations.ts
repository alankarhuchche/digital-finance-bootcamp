import { cr, dr, change, event, journal, marker, money, recordTransfer, route, state } from './model.ts';
import type { Lesson } from './model.ts';

export const cashMap = [
  marker('person', 'Customer', 'person', 'wallet'),
  marker('drawer', 'Teller drawer', 'drawer', 'till'),
  marker('safe', 'Branch vault', 'vault', 'vaultRegister'),
];
export const cashLocations = ['till', 'vaultRegister'];
export const fundamentals: [string, string][] = [
  [
    'Asset and liability',
    'An asset is a resource the bank controls. Cash on hand can fund a withdrawal. A liability is an obligation. Customer can require the bank to pay her or someone she names. Her positive balance is her asset and the bank’s liability.',
  ],
  [
    'Equity, income and expenses',
    'Equity is what remains for owners after liabilities. Income increases equity through performance, and expenses reduce it. A £1 fee earned can raise profit. Accepting £1 with a promise to repay £1 leaves profit unchanged.',
  ],
  [
    'Debit and credit',
    'Debit is the left side of an account and credit the right. Assets and expenses increase on the left. Liabilities, equity and income increase on the right. A credit on Customer’s statement increases what her bank owes her.',
  ],
  [
    'Journal, general ledger and subledger',
    'A journal records one event in debit and credit lines. The general ledger (GL) collects those lines by account. A customer subledger lists each person’s balance. Adding the subledger again to its GL control would count the same obligation twice.',
  ],
  [
    'How can two accounts both go up?',
    'Sending bank receives a physical asset and promises to repay Customer. The cash GL starts at zero and takes a debit. The deposit liability takes a credit. There is no earlier customer account to charge for the cash she brought in.',
  ],
  [
    'How would a ledger API book this?',
    'Both posting lines need valid account identifiers. In a ledger that calls this a transfer, the debit account is teller cash and the credit account is customer deposits. The debit increases the bank’s cash. The credit increases its debt to the customer. If a separate core sends a summary to Finance, the customer entry still needs a traceable link to the GL journal.',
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
      'A customer hands the teller £1,000. By the time she leaves, the drawer holds the cash and her account shows £1,000. What would you ask the branch to prove if those two records disagreed?',
    opening: state(
      { tellerCash: 0n, vaultCash: 0n, deposits: 0n },
      { wallet: 100000n, till: 0n, vaultRegister: 0n, maya: 0n }
    ),
    pairs: [],
    markers: cashMap,
    cashLocations,
    openingText:
      'Customer owns the cash in her hand. The branch has received nothing. The teller drawer, branch vault and bank accounts in this example start at zero.',
    stages: [
      event(
        'D01-open',
        'Open account',
        'The teller creates Customer’s customer record. Opening an empty account changes neither the bank’s assets nor its obligations.',
        'Account application and customer identifier recorded. No value posted.'
      ),
      event(
        'D01-post',
        'Accept cash',
        'The teller accepts ' +
          money(n) +
          ' into the drawer. Sending bank debits its teller cash asset and credits its deposit liability to the customer. The notes and coins stay in the drawer.',
        'Counter receipt D01 names Customer and Teller 01. Compare the receipt with the customer posting below.',
        {
          journals: [journal('alder', dr('tellerCash', n), cr('deposits', n))],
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
          route: route('person', 'drawer', 'till', 'Cash accepted'),
        }
      ),
      event(
        'D01-match',
        'Reconcile deposit',
        'Start with receipt D01. Check whose account was credited, then count the drawer. Try a count of £980 in Reconciliation and see which check fails.',
        'D01 can be traced to the customer posting. A cash count from the drawer is separate evidence.'
      ),
    ],
    question: 'Which balances rise when the bank accepts the cash?',
    choices: ['Cash on hand and customer deposits', 'Cash on hand and fee income', 'Customer deposits and central bank reserves'],
    answer: 0,
    why: 'The bank debits cash on hand and credits its liability to the customer. The customer subledger identifies whose balance increased.',
    notes: fundamentals,
    sources: ['flexcube', 'mambu', 'transferApi', 'cashControls', 'framework', 'ias32', 'm4', 'trial'],
  };
}
