import { change, cr, dr, event, journal, leg, marker, money, recordTransfer, route, state } from './model.ts';
import type { Lesson, Rail } from './model.ts';

export function within(n: bigint): Lesson {
  return {
    id: 'on-us',
    name: 'Same-bank payment',
    title: 'One bank, two customers',
    unit: 'GBP',
    default: 10000n,
    min: 1n,
    max: 100000n,
    intro:
      'Customer pays Beneficiary ' +
      money(n) +
      '. Both bank at the same bank, so no other bank is involved. Watch the two customer accounts move while the bank’s total deposit liability stays where it was.',
    assumptions:
      'This example posts both customer legs to one deposit control. Some cores send the GL a net summary instead. The customer legs must still be traceable to it.',
    opening: state(
      { tellerCash: 80000n, vaultCash: 20000n, deposits: 100000n },
      { till: 80000n, vaultRegister: 20000n, maya: 100000n, leo: 0n }
    ),
    pairs: [],
    markers: [
      marker('maya', 'Customer', 'person', 'maya'),
      marker('bank', 'Customer deposits', 'bank', 'deposits'),
      marker('leo', 'Beneficiary', 'person', 'leo'),
    ],
    openingText:
      'The bank owes Customer £1,000. Beneficiary has an account with a zero balance.',
    proofs: {
      refs: [['P03', 'P03 · ' + money(n) + ' to Beneficiary']],
      stages: [
        ['instruction', 'Instruction'],
        ['posting', 'Customer postings'],
      ],
    },
    stages: [
      event(
        'P03-instruct',
        'Take instruction',
        'Customer asks the bank to pay Beneficiary ' +
          money(n) +
          '. The bank checks her balance and both account details.',
        'Instruction P03 naming both accounts.',
        {
          changed: 'The bank holds a checked instruction. No balance has moved.',
          marks: [['P03', 'instruction', 'Instruction naming both accounts']],
        }
      ),
      event(
        'P03-book',
        'Book the transfer',
        'The bank now owes Beneficiary ' +
          money(n) +
          ' more and Customer the same amount less. Its total debt to customers is unchanged.',
        'Both customer entries carry reference P03. No interbank settlement is needed.',
        {
          journals: [journal('alder', dr('deposits', n), cr('deposits', n))],
          changes: [change('maya', -n), change('leo', n)],
          mandate: recordTransfer('P03', 'maya', 'leo', n),
          route: route('maya', 'leo', 'leo', 'Claim moved to Beneficiary'),
          marks: [['P03', 'posting', 'Debit Customer, credit Beneficiary']],
        }
      ),
    ],
    question: 'How much central bank money must the bank pay out for this payment?',
    choices: ['The payment amount', '£0', 'Half the payment amount'],
    answer: 1,
    why: 'Both claims sit on the same bank’s books. Only the customer allocation inside the deposit control changes.',
    notes: [
      [
        'Why does the same GL account appear twice?',
        'Both subledger legs post to the deposit control, so the GL nets to zero. The two rows show the running balance falling by the payment and rising back to the same total.',
      ],
      [
        'Clearing versus settlement',
        'The bank completes an on-us payment by updating its own books. A payment to another bank creates a separate obligation between the banks, which the Faster Payments chapter follows.',
      ],
    ],
    sources: ['framework', 'money'],
  };
}
export const reservePairs: Lesson['pairs'] = [
  ['aRes', 'rA'],
  ['bRes', 'rB'],
];
// A funded gross payment between two direct participants, settled in central bank money.
export function reserveRail(n: bigint): Rail {
  return {
    payer: 'maya',
    payee: 'leoB',
    debit: [leg('deposits', 'Dr', n), leg('pending', 'Cr', n)],
    settled: [
      leg('pending', 'Dr', n),
      leg('aRes', 'Cr', n),
      leg('rA', 'Dr', n),
      leg('rB', 'Cr', n),
      leg('bRes', 'Dr', n),
      leg('bDeposits', 'Cr', n),
    ],
    refunded: [leg('pending', 'Dr', n), leg('deposits', 'Cr', n)],
    proofs: { settled: ['settlement ledger'], rejected: ['settlement ledger'] },
  };
}
export function between(n: bigint): Lesson {
  const ref = 'P-104';
  return {
    id: 'interbank',
    name: 'Gross settlement',
    title: 'Gross settlement between banks',
    unit: 'GBP',
    default: 10000n,
    min: 1n,
    max: 50000n,
    roles: { alder: 'Sending bank', beacon: 'Receiving bank', central: 'Central bank' },
    intro:
      'One payment settles on its own, in central bank money, before the receiving bank credits Beneficiary. Compare the sending bank’s payable with both banks’ reserve accounts.',
    assumptions:
      'A funded gross payment with two direct participants. Account names are this lab’s design. Customer credit timing differs between rails.',
    opening: state(
      {
        vaultCash: 100000n,
        deposits: 100000n,
        aRes: 50000n,
        aCap: 50000n,
        pending: 0n,
        bRes: 20000n,
        bDeposits: 0n,
        bCap: 20000n,
        securities: 70000n,
        rA: 50000n,
        rB: 20000n,
      },
      { vaultRegister: 100000n, maya: 100000n, leoB: 0n }
    ),
    openingText:
      'Customer has £1,000 at the sending bank. The sending bank holds £500 of reserves and the receiving bank £200. The central bank owes each its reserve balance.',
    markers: [
      marker('a', 'Sending bank', 'bank', 'aRes'),
      marker('cb', 'Central bank', 'bank', 'rA'),
      marker('b', 'Receiving bank', 'bank', 'bRes'),
    ],
    pairs: reservePairs,
    rail: reserveRail(n),
    open: { pending: 'Closes when the central bank settles the payment, or a definitive rejection allows a refund.' },
    proofs: {
      refs: [[ref, ref + ' · ' + money(n) + ' to Beneficiary']],
      stages: [
        ['instruction', 'Instruction'],
        ['clearing', 'Clearing'],
        ['settlement', 'Settlement'],
      ],
    },
    stages: [
      event(
        ref + '-debit',
        'Debit customer',
        'The sending bank debits Customer ' +
          money(n) +
          ' and owes the payment until it settles. The reserve accounts have not moved.',
        'Customer’s instruction and the debit.',
        {
          operation: { ref, status: 'pending', attempt: 1 },
          mandate: {
            instruction: { ref, from: 'Customer', to: 'Beneficiary', amount: n, currency: 'GBP' },
            allocations: [{ record: 'maya', sign: -1 }],
          },
          journals: [journal('alder', dr('deposits', n), cr('pending', n))],
          changes: [change('maya', -n)],
          marks: [[ref, 'instruction', 'Customer instruction']],
        }
      ),
      event(
        ref + '-clear',
        'Clear instruction',
        'The payment message is validated and routed to the receiving bank. Both sides agree what is owed. Nothing has settled.',
        'Matched participants and reference. No settlement entry yet.',
        {
          changed: 'Both banks agree the obligation. No balance has moved.',
          marks: [[ref, 'clearing', 'Matched payment message']],
        }
      ),
      event(
        ref + '-settle-1',
        'Settle reserves',
        'The central bank moves ' +
          money(n) +
          ' of reserves from the sending bank to the receiving bank, which credits Beneficiary. The payable clears once.',
        'The central bank’s settlement ledger confirms ' + ref + ', attempt 1.',
        {
          operation: { ref, status: 'settled', attempt: 1 },
          proof: { ref, attempt: 1, outcome: 'settled', source: 'settlement ledger' },
          journals: [
            journal('alder', dr('pending', n), cr('aRes', n)),
            journal('central', dr('rA', n), cr('rB', n)),
            journal('beacon', dr('bRes', n), cr('bDeposits', n)),
          ],
          changes: [change('leoB', n)],
          route: route('a', 'b', 'bRes', 'Reserves settled'),
          marks: [[ref, 'settlement', 'Central bank settlement entry']],
        }
      ),
    ],
    question: 'Which record proves that the receiving bank has been paid?',
    choices: ['The payment message', 'Customer’s debit', 'The central bank’s settlement entry'],
    answer: 2,
    why: 'The settlement asset is central bank money. Its posting changes both participants’ reserve balances.',
    notes: [
      [
        'Customer money and reserve money',
        'Customer’s deposit is her bank’s liability. The bank’s reserves are its asset and the central bank’s liability. A customer cannot spend a bank’s reserve account.',
      ],
      [
        'Clearing, settlement and availability',
        'Clearing establishes what is owed. Settlement discharges it. Faster Payments credits customers first and settles net later. This gross example settles first.',
      ],
    ],
    sources: ['rtgs', 'ifrs9', 'money'],
  };
}
