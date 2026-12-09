import { change, cr, dr, event, journal, marker, money, recordTransfer, route, state } from './model.ts';
import type { Event, Lesson, Operation, Proof, State, Status } from './model.ts';
import { cashMap, cashLocations } from './foundations.ts';

export function cashCycle(n: bigint): Lesson {
  return {
    id: 'cash',
    name: 'Deposits & withdrawals',
    title: 'A withdrawal at the counter',
    unit: 'GBP',
    default: 20000n,
    min: 1n,
    max: 100000n,
    intro:
      'Maya comes back for cash. Before the teller opens the drawer, Alder owes her the full balance. After the payout, compare what Alder owes her with the cash the branch still holds.',
    opening: state(
      { tellerCash: 100000n, vaultCash: 0n, deposits: 100000n },
      { wallet: 0n, till: 100000n, vaultRegister: 0n, maya: 100000n }
    ),
    pairs: [],
    markers: cashMap,
    cashLocations,
    openingText:
      'Maya has £1,000 on deposit. Teller 01 starts with £1,000 in the drawer. The branch vault starts empty.',
    stages: [
      event(
        'W01',
        'Withdraw cash',
        'Maya takes ' +
          money(n) +
          ' away. Alder reduces its obligation to her and hands over cash from its own assets.',
        'Withdrawal voucher W01 can be matched to Maya’s debit and the teller payout record.',
        {
          journals: [journal('alder', dr('deposits', n), cr('tellerCash', n))],
          changes: [change('maya', -n), change('till', -n), change('wallet', n)],
          cashReceipt: {
            ref: 'W01',
            kind: 'out',
            amount: n,
            wallet: 'wallet',
            till: 'till',
            customer: 'maya',
          },
          mandate: recordTransfer('W01', 'till', 'wallet', n),
          route: route('drawer', 'person', 'till', 'Cash withdrawn'),
        }
      ),
      event(
        'D02',
        'Redeposit',
        'Maya later pays the same amount back in. Her account returns to £1,000. Both events remain visible in the journal history.',
        'A new deposit receipt has a different reference from the withdrawal.',
        {
          journals: [journal('alder', dr('tellerCash', n), cr('deposits', n))],
          changes: [change('wallet', -n), change('till', n), change('maya', n)],
          cashReceipt: {
            ref: 'D02',
            kind: 'in',
            amount: n,
            wallet: 'wallet',
            till: 'till',
            customer: 'maya',
          },
          mandate: recordTransfer('D02', 'wallet', 'till', n),
          route: route('person', 'drawer', 'till', 'Cash returned'),
        }
      ),
      event(
        'V01',
        'Move cash to vault',
        'The teller hands ' +
          money(n) +
          ' to the vault custodian. Alder still owns the same cash and owes Maya the same deposit. Only the location changes.',
        'Handover V01 links the teller register decrease and vault register increase. Count each location separately.',
        {
          journals: [journal('alder', dr('vaultCash', n), cr('tellerCash', n))],
          changes: [change('till', -n), change('vaultRegister', n)],
          mandate: recordTransfer('V01', 'till', 'vaultRegister', n),
          route: route('drawer', 'safe', 'vaultRegister', 'Cash moved within the branch'),
        }
      ),
    ],
    question: 'Maya withdraws cash. Which obligation falls?',
    choices: [
      'Alder’s deposit liability',
      'Alder’s share capital',
      'Maya’s claim on the central bank rises as a bank deposit',
    ],
    answer: 0,
    why: 'Her deposit is the amount Alder still owes her. Cash in hand gives her another way to pay.',
    notes: [
      [
        'Physical cash and commercial bank money',
        'A bank deposit is a claim on a commercial bank. In this example Maya can exchange it at par for sterling notes and coins. A withdrawal exchanges the two forms.',
      ],
      [
        'Does a vault handover need a GL entry?',
        'Alder uses separate cash asset accounts for its tills and vault. The handover debits vault cash and credits teller cash. A bank using one pooled cash GL could move the amount between its location registers with zero change to that GL. Both designs need evidence of the handover.',
      ],
      [
        'Does the bank keep Maya’s notes separately?',
        'An ordinary deposit gives Maya a claim for the balance. Alder controls the cash it accepts and can use it for another withdrawal. It must manage cash and liquidity across its customers.',
      ],
    ],
    sources: ['flexcube', 'vaultHandover', 'cashControls', 'ias32', 'm4'],
  };
}
export function within(n: bigint): Lesson {
  return {
    id: 'on-us',
    name: 'Within one bank',
    title: 'One bank, two customers',
    unit: 'GBP',
    default: 10000n,
    min: 1n,
    max: 100000n,
    intro:
      'Maya and Leo both bank at Alder. When Maya pays Leo, the team can prove where the £100 went by checking the two customer accounts. Look at the deposit control to see what the bank owes in total.',
    opening: state(
      { tellerCash: 80000n, vaultCash: 20000n, deposits: 100000n },
      { till: 80000n, vaultRegister: 20000n, maya: 100000n, leo: 0n }
    ),
    pairs: [],
    markers: [
      marker('maya', 'Maya', 'person', 'maya'),
      marker('bank', 'Alder Bank', 'bank', 'deposits'),
      marker('leo', 'Leo', 'book', 'leo'),
    ],
    openingText: 'Alder owes Maya £1,000. Leo has an open account with a zero balance.',
    stages: [
      event(
        'P03-instruct',
        'Give instruction',
        'Maya tells Alder to pay Leo ' +
          money(n) +
          '. Alder checks the account holder, beneficiary and available balance.',
        'Instruction captured with both customer identifiers.'
      ),
      event(
        'P03-book',
        'Transfer claim',
        'Alder now owes Leo ' +
          money(n) +
          ' more and Maya the same amount less. The aggregate deposit control is unchanged.',
        'Both named customer entries match one transfer instruction. No external settlement obligation arises.',
        {
          journals: [journal('alder', dr('deposits', n), cr('deposits', n))],
          changes: [change('maya', -n), change('leo', n)],
          mandate: recordTransfer('P03', 'maya', 'leo', n),
          route: route('maya', 'leo', 'leo', 'Deposit ownership transferred'),
        }
      ),
    ],
    question: 'How much central bank money must Alder send for this payment?',
    choices: ['The payment amount', '£0', 'Half the payment amount'],
    answer: 1,
    why: 'Both deposit claims sit on Alder’s books. Only the customer allocation changes.',
    notes: [
      [
        'Why does the same GL account appear twice?',
        'This example exports both subledger legs to the deposit control. The net GL movement is zero. Some banks send summarised GL entries. The customer-level debit and credit must still be traceable.',
      ],
      [
        'Clearing versus settlement',
        'Alder can complete an on-us payment by updating its own books. A transfer to another bank introduces a separate obligation between institutions.',
      ],
    ],
    sources: ['framework', 'money'],
  };
}
export const reservePairs: Lesson['pairs'] = [
  ['aRes', 'rA'],
  ['bRes', 'rB'],
];
export function railOpening(): State {
  return state(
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
    { vaultRegister: 100000n, maya: 90000n, leo: 10000n, leoB: 0n }
  );
}
export function railEvents(n: bigint, branch: 'straight' | 'retry' | 'refund' | 'late'): Event[] {
  const ref = 'P-104';
  const op = (status: Status, attempt = 1): Operation => ({ ref, status, attempt });
  const proof = (outcome: Proof['outcome'], attempt = 1): Proof => ({
    ref,
    attempt,
    outcome,
    source: 'settlement ledger',
  });
  const settle = (attempt: number) =>
    event(
      ref + '-settle-' + attempt,
      'Settle reserves',
      'The central bank reduces Alder’s reserve balance and increases Beacon’s. Beacon credits Leo. The external payable is discharged once.',
      'The settlement ledger confirms final booking for ' +
        ref +
        ', attempt ' +
        attempt +
        '. Both banks agree to the central bank’s record.',
      {
        operation: op('settled', attempt),
        proof: proof('settled', attempt),
        journals: [
          journal('alder', dr('pending', n), cr('aRes', n)),
          journal('central', dr('rA', n), cr('rB', n)),
          journal('beacon', dr('bRes', n), cr('bDeposits', n)),
        ],
        changes: [change('leoB', n)],
        route: route('a', 'b', 'bRes', 'Reserves settled'),
      }
    );
  const events = [
    event(
      ref + '-debit',
      'Debit customer',
      'Alder accepts Maya’s ' +
        money(n) +
        ' instruction to pay Leo at Beacon. Her deposit falls. Alder now carries a payment payable until settlement or a valid refund.',
      'Instruction and debit recorded. The central bank reserve accounts have the same balances as before.',
      {
        operation: op('pending'),
        mandate: {
          instruction: { ref, from: 'Maya', to: 'Leo', amount: n, currency: 'GBP' },
          allocations: [{ record: 'maya', sign: -1 }],
        },
        journals: [journal('alder', dr('deposits', n), cr('pending', n))],
        changes: [change('maya', -n)],
      }
    ),
  ];
  if (branch === 'straight')
    return [
      ...events,
      event(
        ref + '-clear',
        'Clear instruction',
        'The instruction is validated and routed to the receiving participant. There is a matched obligation. Settlement still needs a funded entry in the central bank books.',
        'Matched participants and payment reference. No settlement entry yet.'
      ),
      settle(1),
    ];
  events.push(
    event(
      ref + '-timeout',
      'Lose the response',
      'Alder times out. Operations cannot tell from the missing response whether the other system acted. The money remains owed through the payment payable.',
      'The diagram shows the simulated books. Alder has only its last confirmation. Trace the original reference and attempt. A second debit, refund or resend would risk paying twice.',
      { operation: op('unknown') }
    )
  );
  if (branch === 'late') return [...events, settle(1)];
  events.push(
    event(
      ref + '-reject',
      'Confirm rejection',
      'The settlement operator gives a definitive rejection for attempt 1. Reserves never moved. The payable remains open until operations resolve Maya’s instruction.',
      'Linked rejection received and checked against the settlement record.',
      { operation: op('rejected'), proof: proof('rejected') }
    )
  );
  if (branch === 'refund')
    return [
      ...events,
      event(
        ref + '-refund',
        'Refund Maya',
        'Alder releases the payable back to Maya’s deposit. Leo has received nothing. The original debit and this refund remain in history.',
        'Definitive rejection of attempt 1 linked to a single compensating entry.',
        {
          operation: op('refunded'),
          journals: [journal('alder', dr('pending', n), cr('deposits', n))],
          changes: [change('maya', n)],
        }
      ),
    ];
  return [
    ...events,
    event(
      ref + '-retry',
      'Retry once',
      'Operations submit attempt 2 under the same business reference. The existing payable funds the retry. Maya’s deposit is untouched.',
      'New attempt identifier linked to the confirmed failed attempt.',
      { operation: op('pending', 2) }
    ),
    settle(2),
  ];
}
export function between(n: bigint): Lesson {
  return {
    id: 'interbank',
    name: 'Between banks',
    title: 'When Leo banks elsewhere',
    unit: 'GBP',
    default: 10000n,
    min: 1n,
    max: 50000n,
    intro:
      'Leo now gives Maya an account at Beacon. Alder can debit Maya as soon as it accepts the instruction in this example. Check the two banks’ reserve accounts before calling the payment settled.',
    opening: railOpening(),
    openingText:
      'Maya has £900 at Alder. Alder has £500 of reserves and Beacon has £200. The central bank owes each bank its reserve balance.',
    markers: [
      marker('a', 'Alder Bank', 'bank', 'aRes'),
      marker('cb', 'Central bank', 'bank', 'rA'),
      marker('b', 'Beacon Bank', 'bank', 'bRes'),
    ],
    pairs: reservePairs,
    rail: {
      payer: 'maya',
      payee: 'leoB',
      payable: 'pending',
      senderReserve: 'aRes',
      receiverReserve: 'bRes',
      centralSender: 'rA',
      centralReceiver: 'rB',
    },
    stages: railEvents(n, 'straight'),
    question: 'Which record proves that Beacon received settlement funds?',
    choices: ['The instruction', 'Maya’s debit', 'The final reserve posting'],
    answer: 2,
    why: 'Here the settlement asset is central bank money. Its authoritative posting changes both participants’ reserve balances.',
    notes: [
      [
        'Customer money and reserve money',
        'Maya’s deposit is Alder’s liability. Alder’s reserves are its asset and the central bank’s liability. A customer cannot spend a bank’s reserve account.',
      ],
      [
        'Clearing, settlement and availability',
        'Clearing establishes the payment details or amount due. Settlement discharges the obligation. This is a funded gross example with two direct participants. Other rails may net payments, and customer credit timing can differ.',
      ],
      [
        'Messages and finality',
        'A pacs.008 can carry an interbank customer payment instruction. A camt.053 reports entries on an account. Finality is determined by the scheme rules and the authoritative settlement record.',
      ],
    ],
    sources: ['rtgs', 'iso', 'catalogue', 'money'],
  };
}
export function exceptions(n: bigint, choice: string): Lesson {
  const base = between(n);
  return {
    ...base,
    id: 'exceptions',
    name: 'Failures & reconciliation',
    title: 'The missing confirmation',
    intro:
      'Maya sees the debit, but the payments team has no settlement confirmation. Would you retry, refund or wait? Follow the payable and check what evidence makes each decision possible.',
    stages: railEvents(n, choice === 'late' ? 'late' : choice === 'refund' ? 'refund' : 'retry'),
    question: 'A payment timed out. What evidence permits a refund in this example?',
    choices: ['The timer expired', 'A linked, definitive rejection', 'The two daily totals agree'],
    answer: 1,
    why: 'An unresolved instruction might already have settled. Confirm the original attempt’s outcome and link any recovery to that instruction.',
    notes: [
      [
        'Clearing account, suspense and outstanding value',
        'A clearing account temporarily holds a known offset such as an identified outgoing payable. Suspense holds an unresolved classification or allocation. An item in suspense needs an owner, an age, a reference and a route to resolution. Moving it to suspense cannot settle a payment.',
      ],
      [
        'Overdraft, receivable and payable',
        'An authorised excess payment may create an overdraft asset owed by the customer to the bank. A receivable is an amount due to the bank, while a payable is an amount the bank still owes. This funded example holds a payable throughout the uncertain outcome.',
      ],
      [
        'Matching two balances',
        'A missing £40 and a duplicated £40 can cancel in aggregate. Open Reconciliation and change the statement sample. Compare reference, amount, currency, payer and beneficiary before closing an exception.',
      ],
    ],
    sources: ['rtgs', 'iso', 'catalogue', 'trial'],
  };
}
