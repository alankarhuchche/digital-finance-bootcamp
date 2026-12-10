import { change, cr, dr, event, journal, leg, marker, money, quote, reporting, state } from './model.ts';
import type { Event, Item, Lesson, Mandate, Rail, Status } from './model.ts';

// One GBP-to-USD payment through a correspondent. The beneficiary banks at the sending bank's
// US correspondent, so one pacs.008 carries the payment and the settlement instruction.
const ref = 'P-205';
const cover = 'FX-311';
const roles: Lesson['roles'] = {
  alder: 'Sending bank (UK)',
  beacon: 'US correspondent',
  central: 'Bank of England',
};
function terms(n: bigint) {
  const usd = quote(n, 'customer');
  const cost = reporting(usd, 'USD');
  return { usd, cost, margin: n - cost };
}
const item = (id: string, from: string, to: string, amount: bigint): Item => ({
  ref: id,
  from,
  to,
  amount,
  currency: 'USD',
});
function instruction(n: bigint): Mandate['instruction'] {
  return {
    ...item(ref, 'Customer', 'Beneficiary', terms(n).usd),
    source: { amount: n, currency: 'GBP' },
  };
}
// Opening books shared by both chapters. The Nostro is a working balance Treasury keeps funded.
// The international chapter holds the payment in process between the Vostro debit and the credit.
function opening(inProcess: boolean) {
  return state(
    {
      aRes: 200000n,
      nostro: 300000n,
      deposits: 200000n,
      usdRemittancePayable: 0n,
      fxIncome: 0n,
      aCap: 240000n,
      bFunds: 300000n,
      vostro: 300000n,
      bUsdDeposits: 0n,
      ...(inProcess ? { bIncoming: 0n } : {}),
    },
    { maya: 200000n, leoUSD: 0n, statement: 300000n }
  );
}
const openingText =
  'Customer has £2,000 at the sending bank. The sending bank keeps $3,000 at its US correspondent: a Nostro asset in its books and a Vostro liability in the correspondent’s. The last statement agrees.';
const markers = [
  marker('customer', 'Customer', 'person', 'maya'),
  marker('nostro', 'Nostro · our books', 'book', 'nostro'),
  marker('vostro', 'Vostro · their books', 'bank', 'vostro'),
  marker('beneficiary', 'Beneficiary', 'person', 'leoUSD'),
];
const open: Lesson['open'] = {
  usdRemittancePayable:
    'Closes when the correspondent confirms the Vostro debit, or a rejection or confirmed cancellation allows a refund.',
  bIncoming: 'Closes when the correspondent credits Beneficiary.',
};
const proofStages: [string, string][] = [
  ['instruction', 'Instruction'],
  ['settlement', 'Settlement'],
  ['credit', 'Beneficiary credit'],
  ['statement', 'Statement'],
];
function debitStep(n: bigint, extra: Partial<Event> = {}): Event {
  const { usd, cost, margin } = terms(n);
  return event(
    ref + '-debit',
    'Debit customer, book FX',
    'Customer pays ' +
      money(n) +
      ' at $1.20 per £1, so Beneficiary is due ' +
      money(usd, 'USD') +
      '. The bank debits her in sterling and books what it now owes in dollars. At $1.25 spot that debt is ' +
      money(cost) +
      ', so ' +
      money(margin) +
      ' is FX income now.',
    'Instruction ' + ref + ' with the accepted quote. Funds check and sanctions screening passed.',
    {
      journals: [
        journal('alder', dr('deposits', n), cr('usdRemittancePayable', usd), cr('fxIncome', margin)),
      ],
      changes: [change('maya', -n)],
      mandate: { instruction: instruction(n), allocations: [{ record: 'maya', sign: -1 }] },
      marks: [[ref, 'instruction', 'Instruction and accepted quote']],
      ...extra,
    }
  );
}
function sendStep(n: bigint): Event {
  return event(
    ref + '-send',
    'Send pacs.008',
    'The bank sends the correspondent a pacs.008: debit our account ' +
      money(terms(n).usd, 'USD') +
      ' and credit Beneficiary. Swift confirms delivery. That says nothing about whether the correspondent has acted.',
    'pacs.008 for ' + ref + ' with its UETR, and Swift’s delivery acknowledgement.',
    {
      changed: 'The correspondent holds an instruction to debit the Vostro. Neither bank has posted.',
      marks: [[ref, 'instruction', 'pacs.008 sent with UETR']],
    }
  );
}
// Importing a statement posts nothing to the GL. It moves the statement balance the Nostro is checked against.
const statementTask = (items: Item[], marks: Event['marks']): Partial<Event> => ({
  changed: 'Evidence only. The statement is matched to the Nostro and nothing posts.',
  task: 'statement',
  statementItems: items,
  changes: items.map((x) => change('statement', x.to === 'Sending bank' ? x.amount : -x.amount)),
  marks,
});
export function international(n: bigint): Lesson {
  const { usd, cost } = terms(n);
  const payment = item(ref, 'Sending bank', 'Beneficiary', usd);
  const bought = item(cover, 'FX counterparty', 'Sending bank', usd);
  return {
    id: 'international',
    name: 'International payment',
    title: 'Sterling out, dollars in',
    unit: 'GBP',
    default: 100000n,
    min: 100n,
    max: 200000n,
    roles,
    intro:
      'Customer in the UK pays a supplier in the US. She is debited in sterling and the supplier is credited in dollars. Follow the payment through the sending bank’s Nostro, the correspondent’s Vostro and the next morning’s statement.',
    assumptions:
      'The beneficiary banks at the sending bank’s US correspondent, so one pacs.008 carries the payment. Rates are fixed at $1.20 per £1 to the customer and $1.25 spot. Account names and the moment each bank posts are this lab’s design.',
    opening: opening(true),
    pairs: [['nostro', 'vostro']],
    openingText,
    markers,
    open,
    proofs: {
      refs: [
        [ref, ref + ' · ' + money(usd, 'USD') + ' to Beneficiary'],
        [cover, cover + ' · Treasury buys ' + money(usd, 'USD'), ['credit']],
      ],
      stages: proofStages,
    },
    samples: [
      { id: 'clean', label: 'As received', items: [payment, bought] },
      { id: 'missing', label: 'Both entries missing', items: [] },
      { id: 'reference', label: 'Debit under P-250', items: [{ ...payment, ref: 'P-250' }, bought] },
    ],
    stages: [
      debitStep(n),
      sendStep(n),
      event(
        ref + '-settle',
        'Correspondent debits the Vostro',
        'The correspondent takes ' +
          money(usd, 'USD') +
          ' from the Vostro and holds it while it checks Beneficiary’s account. Its debit notification lets the sending bank clear the payable and reduce its Nostro.',
        'camt.054 debit notification for ' + ref + ' from the correspondent.',
        {
          journals: [
            journal('beacon', dr('vostro', usd), cr('bIncoming', usd)),
            journal('alder', dr('usdRemittancePayable', usd), cr('nostro', usd)),
          ],
          advice: payment,
          route: { from: 'nostro', to: 'vostro', ref: 'vostro', label: 'Vostro debited' },
          marks: [[ref, 'settlement', 'Debit notification (camt.054)']],
        }
      ),
      event(
        ref + '-credit',
        'Credit beneficiary',
        'The checks pass and the correspondent credits Beneficiary ' +
          money(usd, 'USD') +
          '. The sending bank posts nothing at this step.',
        'gpi confirmation ACCC for the UETR: credited to Beneficiary’s account.',
        {
          journals: [journal('beacon', dr('bIncoming', usd), cr('bUsdDeposits', usd))],
          changes: [change('leoUSD', usd)],
          mandate: { instruction: instruction(n), allocations: [{ record: 'leoUSD', sign: 1 }] },
          route: { from: 'vostro', to: 'beneficiary', ref: 'leoUSD', label: 'Beneficiary credited' },
          marks: [[ref, 'credit', 'Credited confirmation (ACCC)']],
        }
      ),
      event(
        cover + '-cover',
        'Treasury restores the Nostro',
        'Treasury buys ' +
          money(usd, 'USD') +
          ' at spot for ' +
          money(cost) +
          ' to bring the Nostro back to its working balance. The rate has not moved, so the cover adds no profit or loss.',
        'Trade confirmation ' + cover + ' and the correspondent’s credit notification.',
        {
          journals: [
            journal('alder', dr('nostro', usd), cr('aRes', cost)),
            journal('beacon', dr('bFunds', usd), cr('vostro', usd)),
          ],
          advice: bought,
          route: { from: 'vostro', to: 'nostro', ref: 'nostro', label: 'Dollars bought back' },
          marks: [
            [cover, 'instruction', 'Trade confirmation'],
            [cover, 'settlement', 'Credit notification (camt.054)'],
          ],
        }
      ),
      event(
        ref + '-stmt',
        'Reconcile the statement',
        'Next morning the correspondent’s camt.053 lists both entries. Match each by reference, direction and amount, then compare the closing balance with the Nostro.',
        'camt.053 for the Nostro. Closing balance and both entries agree.',
        statementTask([payment, bought], [
          [ref, 'statement', 'camt.053 entry matched'],
          [cover, 'statement', 'camt.053 entry matched'],
        ])
      ),
    ],
    question: 'Where did the dollars paid to Beneficiary come from?',
    choices: [
      'The sending bank’s pre-funded Nostro at the correspondent',
      'Customer’s sterling, converted by the correspondent',
      'The Bank of England',
    ],
    answer: 0,
    why: 'The correspondent debited the sending bank’s Vostro, a balance Treasury had already funded. Treasury then bought dollars to restore it.',
    notes: [
      [
        'One account, two books',
        'The correspondent holds the sending bank’s dollars as a Vostro liability. The sending bank carries the same balance as its Nostro asset and reconciles the two each time a statement arrives. An item booked on one side and not yet on the other is dated and followed up until it clears. The reconciliation is done by someone who neither posts entries nor trades FX.',
      ],
      [
        'When the FX margin is recognised',
        'IAS 21 books a foreign currency transaction at the spot rate on its date, so the $1,200 payable is booked at £960. Customer paid £1,000, so the bank recognises £40 when it books the trade. If the rate moved before settlement, the difference would go to profit or loss. This example charges no fee. A fee would be recognised when the service is delivered.',
      ],
      [
        'Why settlement and credit are separate',
        'Settlement is the Vostro debit. The beneficiary credit is the correspondent’s own decision after its checks. With the cover method the beneficiary’s bank can receive the payment message before the funds, and a bank that credits early must be able to unwind.',
      ],
      [
        'When the sending bank posts',
        'This example clears the payable when the correspondent’s debit notification arrives, so the Nostro and the Vostro agree at every step. Debit notifications are optional and agreed bilaterally. Other banks credit the Nostro when they release the payment. Until the correspondent’s statement shows the debit, the payment is then a reconciling item between the two books. Either way the statement must match before the item closes.',
      ],
    ],
    sources: ['correspondent', 'swiftIso', 'gpi', 'gpiCodes', 'camt054', 'dueFrom', 'fx', 'ifrs9', 'ifrs15'],
  };
}
// The investigation outcomes the reader can choose. 'late' is the default: the right call was to wait.
export const recoveries = ['late', 'refund', 'retry', 'cancel', 'recall'] as const;
export function internationalRail(n: bigint): Rail {
  const { usd, margin } = terms(n);
  const income = margin > 0n ? [margin] : [];
  return {
    payer: 'maya',
    payee: 'leoUSD',
    debit: [
      leg('deposits', 'Dr', n),
      leg('usdRemittancePayable', 'Cr', usd),
      ...income.map((m) => leg('fxIncome', 'Cr', m)),
    ],
    settled: [
      leg('usdRemittancePayable', 'Dr', usd),
      leg('nostro', 'Cr', usd),
      leg('vostro', 'Dr', usd),
      leg('bUsdDeposits', 'Cr', usd),
    ],
    refunded: [
      leg('usdRemittancePayable', 'Dr', usd),
      ...income.map((m) => leg('fxIncome', 'Dr', m)),
      leg('deposits', 'Cr', n),
    ],
    proofs: {
      settled: ['debit notification'],
      rejected: ['payment status report'],
      cancelled: ['resolution of investigation'],
    },
  };
}
export function missingConfirmation(n: bigint, choice: string): Lesson {
  const variant = ((recoveries as readonly string[]).includes(choice) ? choice : 'late') as (typeof recoveries)[number];
  const { usd, margin } = terms(n);
  const payment = item(ref, 'Sending bank', 'Beneficiary', usd);
  const op = (status: Status, attempt = 1) => ({
    ref,
    status,
    attempt,
  });
  const releases: Record<'late' | 'retry' | 'recall', [title: string, text: string]> = {
    late: [
      'Late confirmation',
      'The correspondent finishes its checks, debits the Vostro and credits Beneficiary. Both confirmations arrive after the cut-off. Waiting was right: a resend would have paid twice.',
    ],
    retry: ['Settle attempt 2', 'The correspondent debits the Vostro and credits Beneficiary. The payable clears once.'],
    recall: [
      'Paid before the request',
      'Before it acts on the request, the correspondent finishes its checks, debits the Vostro and credits Beneficiary. Both confirmations arrive. A refund on the strength of the request alone would have left Customer refunded and Beneficiary paid.',
    ],
  };
  const settle = (attempt: number, release: keyof typeof releases) =>
    event(
      ref + '-settle-' + attempt,
      releases[release][0],
      releases[release][1],
      'camt.054 debit notification and gpi ACCC for ' + ref + ', attempt ' + attempt + '.',
      {
        operation: op('settled', attempt),
        proof: { ref, attempt, outcome: 'settled', source: 'debit notification' },
        journals: [
          journal('beacon', dr('vostro', usd), cr('bUsdDeposits', usd)),
          journal('alder', dr('usdRemittancePayable', usd), cr('nostro', usd)),
        ],
        changes: [change('leoUSD', usd)],
        advice: payment,
        route: { from: 'vostro', to: 'beneficiary', ref: 'leoUSD', label: 'Beneficiary credited' },
        marks: [
          [ref, 'settlement', 'Debit notification (camt.054)'],
          [ref, 'credit', 'Credited confirmation (ACCC)'],
        ],
      }
    );
  const reject = (reason: string) =>
    event(
      ref + '-reject',
      'Rejection arrives',
      'The correspondent rejects ' +
        ref +
        ': ' +
        reason +
        '. A pacs.002 with status RJCT names the UETR and the reason. The statement shows no debit.',
      'pacs.002 RJCT for ' + ref + ', attempt 1, and a statement without the debit.',
      {
        operation: op('rejected'),
        proof: { ref, attempt: 1, outcome: 'rejected', source: 'payment status report' },
        changed: 'A definitive rejection is on file. Nothing posts yet and the payable is still open.',
        marks: [
          [ref, 'settlement', 'Rejected (pacs.002 RJCT)'],
          [ref, 'credit', 'None · attempt 1 rejected'],
          [ref, 'statement', 'No debit for attempt 1'],
        ],
      }
    );
  const statement = event(
    ref + '-stmt',
    'Reconcile the statement',
    'The next camt.053 shows the ' +
      money(usd, 'USD') +
      ' debit. Match it by reference, direction and amount before closing the item. Then try the samples.',
    'camt.053 for the Nostro. The closing balance agrees with the ledger.',
    statementTask([payment], [[ref, 'statement', 'camt.053 entry matched']])
  );
  const common = [
    debitStep(n, { operation: op('pending') }),
    sendStep(n),
    event(
      ref + '-silent',
      'No reply by cut-off',
      'By the cut-off nothing has come back: no debit notification, no rejection, no credit confirmation. Customer has been debited and the bank still owes ' +
        money(usd, 'USD') +
        '.',
      'Delivery acknowledgement and an in-progress tracker status. Neither is settlement.',
      {
        operation: op('unknown'),
        changed: 'Only the clock moved. Neither book has posted.',
        knows: [
          'The pacs.008 for ' + ref + ' was delivered. Swift’s acknowledgement proves delivery, not payment.',
          'The gpi Tracker shows ' + ref + ' in progress (ACSP) at the correspondent, with no credit confirmation.',
          'No debit notification, no pacs.002 rejection and no statement entry has arrived.',
        ],
      }
    ),
  ];
  // Customer asks for the money back while the payment is silent. The request moves nothing.
  const request = event(
    ref + '-request',
    'Request cancellation',
    'Customer asks for the money back. Operations cannot refund while the correspondent may still pay, so it sends a cancellation request (camt.056) for ' +
      ref +
      ' along the payment’s route, quoting the UETR, with reason CUST. A request is not a cancellation: until the correspondent answers, it may still pay.',
    'camt.056 for ' + ref + ', attempt 1, reason CUST (requested by customer).',
    {
      cancellation: { ref, status: 'requested' },
      changed: 'A cancellation request is on file. No balance moved.',
      marks: [[ref, 'recall', 'Requested (camt.056)']],
      knows: [
        'The camt.056 for ' + ref + ' went to the correspondent. It quotes the UETR and the reason CUST.',
        'No answer has arrived. The gpi Tracker still shows ' + ref + ' in progress (ACSP).',
        'Customer is still debited and the payable is still open.',
      ],
    }
  );
  const cancelled = event(
    ref + '-cancel',
    'Cancellation confirmed',
    'The correspondent had not yet debited the Vostro. It cancels ' +
      ref +
      ' and answers with a camt.029, status CNCL. Nothing settled, so no debit will reach the statement.',
    'camt.029 CNCL for ' + ref + ', attempt 1, answering the camt.056.',
    {
      operation: op('cancelled'),
      proof: { ref, attempt: 1, outcome: 'cancelled', source: 'resolution of investigation' },
      cancellation: { ref, status: 'cancelled' },
      changed: 'A confirmed cancellation is on file. Nothing posts yet and the payable is still open.',
      marks: [
        [ref, 'recall', 'Cancelled (camt.029 CNCL)'],
        [ref, 'settlement', 'None · cancelled before settlement'],
        [ref, 'credit', 'None · payment cancelled'],
        [ref, 'statement', 'No entry · nothing settled'],
      ],
    }
  );
  const pending = event(
    ref + '-pending',
    'Answer: pending',
    'The correspondent answers the request with a camt.029, status PDCR. It had already credited Beneficiary, so it can return the money only with Beneficiary’s authority to debit the account. If Beneficiary agrees, the money comes back as a new payment, a pacs.004 return quoting the original UETR.',
    'camt.029 PDCR for ' + ref + ', answering the camt.056.',
    {
      cancellation: { ref, status: 'pending' },
      changed: 'The cancellation request is pending at the correspondent. No balance moved.',
      marks: [[ref, 'recall', 'Pending (camt.029 PDCR)']],
    }
  );
  const refund = (onFile: string, linked: string) =>
    event(
      ref + '-refund',
      'Refund customer',
      'With the ' +
        onFile +
        ' on file the bank refunds Customer ' +
        money(n) +
        '. It reverses the dollar payable at its booked value and the ' +
        money(margin) +
        ' margin.',
      'Refund linked to the ' + linked + ' of attempt 1.',
      {
        operation: op('refunded'),
        journals: [journal('alder', dr('usdRemittancePayable', usd), dr('fxIncome', margin), cr('deposits', n))],
        changes: [change('maya', n)],
      }
    );
  const resend = event(
    ref + '-retry',
    'Resend as attempt 2',
    'Customer supplies the correct account number. Operations resend ' +
      ref +
      ' as attempt 2 with a new UETR. The original payable funds it, so Customer is not debited again.',
    'New pacs.008 for ' + ref + ' attempt 2, linked to the rejection of attempt 1.',
    {
      operation: op('pending', 2),
      changed: 'A second pacs.008 went out under the same business reference. No balance moved.',
      marks: [[ref, 'instruction', 'Attempt 2 sent with a new UETR']],
    }
  );
  const stages = (
    {
      late: [...common, settle(1, 'late'), statement],
      refund: [...common, reject('the beneficiary account is closed'), refund('rejection', 'pacs.002 rejection')],
      retry: [...common, reject('the beneficiary account number is invalid'), resend, settle(2, 'retry'), statement],
      cancel: [...common, request, cancelled, refund('cancellation', 'camt.029 cancellation')],
      recall: [...common, request, settle(1, 'recall'), pending, statement],
    } satisfies Record<(typeof recoveries)[number], Event[]>
  )[variant];
  return {
    id: 'exceptions',
    name: 'Missing confirmation',
    title: 'The confirmation that never came',
    unit: 'GBP',
    default: 100000n,
    min: 100n,
    max: 200000n,
    roles,
    intro:
      'Same payment, same books. This time nothing comes back from the correspondent by the cut-off. Work out what Operations knows, what the books show and what evidence each next step needs, without paying Beneficiary twice.',
    assumptions:
      'The simulated books include the correspondent’s, which Operations cannot see. Status codes follow Swift gpi usage. The refund policy and account names are this lab’s design. A pacs.004 return is described, not simulated.',
    opening: opening(false),
    pairs: [['nostro', 'vostro']],
    openingText,
    markers,
    open,
    rail: internationalRail(n),
    proofs: {
      refs: [[ref, ref + ' · ' + money(usd, 'USD') + ' to Beneficiary']],
      stages:
        variant === 'cancel' || variant === 'recall'
          ? [proofStages[0], ['recall', 'Cancellation request'], ...proofStages.slice(1)]
          : proofStages,
    },
    samples: [
      { id: 'clean', label: 'As received', items: [payment] },
      { id: 'reference', label: 'Debit under P-250', items: [{ ...payment, ref: 'P-250' }] },
      {
        id: 'offset',
        label: 'Overstated debit and an unrelated credit',
        items: [
          { ...payment, amount: usd + 5000n },
          item('C-77', 'Unknown remitter', 'Sending bank', 5000n),
        ],
      },
    ],
    stages,
    question: 'At the cut-off ' + ref + ' has no confirmation. What allows Operations to refund Customer?',
    choices: [
      'The cut-off has passed',
      'A cancellation request sent to the correspondent',
      'A pacs.002 rejection of attempt 1 from the correspondent',
      'The tracker still shows ACSP',
    ],
    answer: 2,
    why: 'Silence is not a rejection, and a request is not a cancellation. Until the correspondent rejects the payment, confirms it has cancelled it or returns the money, it may still debit the Vostro, and a refund or resend could pay twice.',
    notes: [
      [
        'Messages are evidence, not the ledger',
        'A delivery acknowledgement proves the message arrived. A tracker status shows progress. Neither moves money. Only the correspondent’s posting to the Vostro does, and its debit notification or statement entry is the sending bank’s evidence of it.',
      ],
      [
        'Asking for the money back',
        'Customer can ask for the money back while the payment is silent. Operations sends a cancellation request (camt.056) along the payment’s route, quoting the UETR. The correspondent answers with a camt.029: cancelled (CNCL), pending (PDCR) or rejected (RJCR). If nothing settled, nothing reaches a statement and a refund is safe. If Beneficiary has been credited, the correspondent needs Beneficiary’s authority to debit the account, and the money comes back as a new payment, a pacs.004 return quoting the original UETR.',
      ],
      [
        'A reconciliation that balances and is still wrong',
        'On the final statement try the samples. A wrong reference, or an overstated debit offset by an unrelated credit, leaves the closing balance equal to the Nostro. Only matching each entry by reference, direction and amount finds them. The payment case can still close on the debit notification and the credit confirmation. Each failed entry stays open as a reconciling item until the correspondent explains or corrects it.',
      ],
      [
        'Refund terms',
        'Bank terms decide whether a refund restores the original sterling amount or converts the returned dollars at a new rate. This lab restores the sterling amount and reverses the margin.',
      ],
    ],
    sources: ['gpi', 'gpiCodes', 'camt054', 'cancellation', 'paymentReturn', 'dueFrom', 'correspondent', 'ifrs9', 'trial'],
  };
}
