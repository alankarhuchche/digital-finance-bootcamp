import { cr, dr, change, event, journal, marker, money, recordTransfer, route, state } from './model.ts';
import type { Lesson } from './model.ts';

// Physical custody points. The customer's notes and the teller drawer are not GL accounts.
export const cashMap = [
  marker('person', 'Customer', 'person', 'wallet'),
  marker('drawer', 'Teller 01 drawer', 'drawer', 'till'),
];
export const cashLocations = ['till'];
export const cashNotes: [string, string][] = [
  [
    'Asset and liability',
    'An asset is a resource the bank controls. The notes in the drawer can fund the next withdrawal. A liability is an obligation. Customer can ask for her balance in cash or tell the bank to pay someone, so her balance is her asset and the bank’s liability.',
  ],
  [
    'How can two accounts both go up?',
    'Debit is the left side of an account and credit the right. Assets increase on the left. Liabilities, equity and income increase on the right. The bank receives an asset and takes on an equal debt, so cash on hand takes a debit and customer deposits take a credit. Neither is income.',
  ],
  [
    'Journal, general ledger and subledger',
    'A journal records one event in debit and credit lines. The general ledger (GL) collects those lines by account. The customer subledger lists each person’s balance, and its total must equal the deposit control in the GL. Adding the subledger to the GL would count the same debt twice.',
  ],
  [
    'How would a ledger API book this?',
    'A posting engine needs a valid debit account and credit account. Here the debit account is teller cash and the credit account is customer deposits. If a separate core sends Finance a summary, each customer entry still needs a traceable link to the GL journal.',
  ],
  [
    'Does a vault handover need a GL entry?',
    'If the bank keeps separate cash accounts for tills and the vault, a £200 handover debits vault cash and credits teller cash. A bank with one pooled cash GL moves the amount between location registers with no GL change. Both designs need a signed handover record and a count at each location.',
  ],
  [
    'What happens to a shortage?',
    'A count below the register is the bank’s difference to investigate, not the customer’s. This lab’s day ends before the drawer is balanced, so it keeps the difference open as an exception and posts nothing. When a bank balances the drawer, it books the difference to a cash shortage account that day, so the GL matches the count while the investigation runs. Customer’s balance does not change while the bank investigates.',
  ],
];
export function cashCounter(n: bigint): Lesson {
  const out = n / 5n;
  return {
    id: 'cash',
    name: 'Cash deposit and withdrawal',
    title: 'Cash across the counter',
    unit: 'GBP',
    default: 100000n,
    min: 100n,
    max: 100000n,
    intro:
      'Customer pays ' +
      money(n) +
      ' in notes into a new account, then takes ' +
      money(out) +
      ' back out. Follow each event through the teller drawer, her account and the bank’s general ledger.',
    assumptions:
      'Account names and the single posting per event are this lab’s design. A bank may first credit an unallocated cash account and allocate later. The closing books are the same.',
    opening: state(
      { tellerCash: 0n, deposits: 0n },
      { wallet: 100000n, till: 0n, maya: 0n }
    ),
    pairs: [],
    markers: cashMap,
    cashLocations,
    openingText:
      'Customer holds £1,000 in notes. The bank has no record of her, and Teller 01’s drawer is empty.',
    proofs: {
      refs: [
        ['D01', 'D01 · deposit ' + money(n)],
        ['W01', 'W01 · withdrawal ' + money(out)],
      ],
      stages: [
        ['voucher', 'Voucher'],
        ['posting', 'Customer posting'],
        ['match', 'Matched'],
      ],
    },
    stages: [
      event(
        'D01-open',
        'Open account',
        'The teller opens an account for Customer. Nothing has changed hands, so nothing posts.',
        'Account opening record with Customer’s identifier.',
        { changed: 'A customer record and an account number now exist. Every balance is unchanged.' }
      ),
      event(
        'D01-post',
        'Accept cash',
        'Customer hands over ' +
          money(n) +
          '. The bank now holds the notes and owes her the same amount on demand.',
        'Counter receipt D01 names Customer, Teller 01, ' + money(n) + ' and the direction.',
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
          route: route('person', 'drawer', 'till', 'Notes handed over'),
          marks: [
            ['D01', 'voucher', 'Counter receipt D01'],
            ['D01', 'posting', 'Credit to Customer’s account'],
          ],
        }
      ),
      event(
        'D01-match',
        'Reconcile deposit',
        'Two separate checks. Does receipt D01 match the account that was credited? Does the drawer hold what its register expects? Try a count of £980.',
        'Receipt D01 against the customer posting, and a physical count of the drawer.',
        {
          changed: 'Evidence only. The receipt is compared with the posting and the drawer can be counted.',
          task: 'count',
          marks: [['D01', 'match', 'Receipt matches Customer’s account']],
        }
      ),
      event(
        'W01',
        'Withdraw cash',
        'Customer takes ' +
          money(out) +
          ' in notes. The bank’s cash and its debt to her fall by the same amount.',
        'Withdrawal voucher W01 names Customer, Teller 01 and ' + money(out) + '.',
        {
          journals: [journal('alder', dr('deposits', out), cr('tellerCash', out))],
          changes: [change('maya', -out), change('till', -out), change('wallet', out)],
          cashReceipt: {
            ref: 'W01',
            kind: 'out',
            amount: out,
            wallet: 'wallet',
            till: 'till',
            customer: 'maya',
          },
          mandate: recordTransfer('W01', 'till', 'wallet', out),
          route: route('drawer', 'person', 'till', 'Notes paid out'),
          marks: [
            ['W01', 'voucher', 'Withdrawal voucher W01'],
            ['W01', 'posting', 'Debit to Customer’s account'],
          ],
        }
      ),
    ],
    question:
      'The drawer counts £980 against a register of £1,000. Which record stays at £1,000 while the bank investigates?',
    choices: ['Customer’s account', 'Cash on hand in the GL', 'The notes in the drawer'],
    answer: 0,
    why: 'Receipt D01 records the £1,000 the bank accepted from Customer, so the £20 is the bank’s difference to explain. This lab’s day ends before the drawer is balanced, so the GL stays as posted and the exception stays open.',
    notes: cashNotes,
    sources: ['flexcube', 'mambu', 'transferApi', 'cashControls', 'tellerCash', 'bookShortage', 'ias32', 'framework', 'trial'],
  };
}
