import { change, cr, dr, event, journal, marker, money, recordTransfer, route, state } from './model.ts';
import type { Lesson } from './model.ts';
import { reservePairs } from './payments.ts';

// Two payments in one settlement cycle. Customers are credited in real time; the banks settle the net later.
export function fasterPayments(amount: bigint): Lesson {
  const back = amount / 2n;
  const net = amount - back;
  const cycle = 'Settles at the next FPS cycle in RTGS.';
  return {
    id: 'faster-payments',
    name: 'UK Faster Payments',
    title: 'Two payments, one net settlement',
    unit: 'GBP',
    default: 10000n,
    min: 2n,
    max: 90000n,
    roles: { alder: 'Customer’s bank', beacon: 'Beneficiary’s bank', central: 'Bank of England' },
    intro:
      'Customer sends Beneficiary ' +
      money(amount) +
      '. Later Beneficiary sends ' +
      money(back) +
      ' back. Each is credited at once. The banks settle only the ' +
      money(net) +
      ' difference, at the next settlement cycle.',
    assumptions:
      'Two direct participants stand in for the whole scheme, which nets across all of them. Account names and posting moments are this lab’s design. The pre-funded account each bank also holds is left out.',
    opening: state(
      {
        vaultCash: 50000n,
        aRes: 50000n,
        deposits: 90000n,
        aCap: 10000n,
        aClearingPayable: 0n,
        aClearingReceivable: 0n,
        bRes: 20000n,
        bDeposits: 0n,
        bCap: 20000n,
        bClearingReceivable: 0n,
        bClearingPayable: 0n,
        securities: 70000n,
        rA: 50000n,
        rB: 20000n,
      },
      { vaultRegister: 50000n, maya: 90000n, leoB: 0n }
    ),
    pairs: reservePairs,
    openingText:
      'Customer has £900 at her bank. Customer’s bank holds £500 of reserves at the Bank of England and Beneficiary’s bank £200.',
    markers: [
      marker('sender', 'Customer’s bank reserves', 'bank', 'aRes'),
      marker('boe', 'Bank of England', 'bank', 'rA'),
      marker('receiver', 'Beneficiary’s bank reserves', 'bank', 'bRes'),
    ],
    open: {
      aClearingPayable: cycle,
      aClearingReceivable: cycle,
      bClearingPayable: cycle,
      bClearingReceivable: cycle,
    },
    proofs: {
      refs: [
        ['FPS-out', 'FPS-out · ' + money(amount) + ' to Beneficiary'],
        ['FPS-back', 'FPS-back · ' + money(back) + ' to Customer'],
      ],
      stages: [
        ['credit', 'Customer credit'],
        ['clearing', 'Clearing'],
        ['settlement', 'Settlement'],
      ],
    },
    stages: [
      event(
        'FPS-out',
        'Send ' + money(amount),
        'Customer pays Beneficiary ' +
          money(amount) +
          '. Beneficiary’s bank accepts it and credits Beneficiary straight away. Neither bank has paid the other.',
        'Beneficiary’s bank accepted FPS-out in real time. The scheme holds it in the current cycle.',
        {
          journals: [
            journal('alder', dr('deposits', amount), cr('aClearingPayable', amount)),
            journal('beacon', dr('bClearingReceivable', amount), cr('bDeposits', amount)),
          ],
          changes: [change('maya', -amount), change('leoB', amount)],
          mandate: recordTransfer('FPS-out', 'maya', 'leoB', amount),
          marks: [
            ['FPS-out', 'credit', 'Accepted by Beneficiary’s bank'],
            ['FPS-out', 'clearing', 'In settlement cycle 1'],
          ],
        }
      ),
      event(
        'FPS-back',
        'Receive ' + money(back),
        'Beneficiary pays Customer ' +
          money(back) +
          ' in a separate payment. Customer’s bank credits her at once. Each bank now has a clearing payable and a clearing receivable.',
        'Customer’s bank accepted FPS-back. It sits in the same cycle as FPS-out.',
        {
          journals: [
            journal('beacon', dr('bDeposits', back), cr('bClearingPayable', back)),
            journal('alder', dr('aClearingReceivable', back), cr('deposits', back)),
          ],
          changes: [change('leoB', -back), change('maya', back)],
          mandate: recordTransfer('FPS-back', 'leoB', 'maya', back),
          marks: [
            ['FPS-back', 'credit', 'Accepted by Customer’s bank'],
            ['FPS-back', 'clearing', 'In settlement cycle 1'],
          ],
        }
      ),
      event(
        'FPS-cycle',
        'Cycle closes',
        'At the cut-off the scheme nets the cycle. Customer’s bank sent ' +
          money(amount) +
          ' and received ' +
          money(back) +
          ', so it owes ' +
          money(net) +
          '. Beneficiary’s bank is owed ' +
          money(net) +
          '.',
        'Net position report for cycle 1: Customer’s bank −' +
          money(net) +
          ', Beneficiary’s bank +' +
          money(net) +
          '.',
        {
          changed: 'The scheme reported each bank’s net position. Nothing has settled and no balance moved.',
          marks: [
            ['FPS-out', 'clearing', 'Netted in cycle 1'],
            ['FPS-back', 'clearing', 'Netted in cycle 1'],
          ],
        }
      ),
      event(
        'FPS-settle',
        'Settle ' + money(net) + ' in RTGS',
        'The Bank of England moves ' +
          money(net) +
          ' of reserves from Customer’s bank to Beneficiary’s bank. Each bank clears both gross clearing items against that one movement.',
        'RTGS settlement entries for cycle 1 match each bank’s net position report.',
        {
          journals: [
            journal('alder', dr('aClearingPayable', amount), cr('aClearingReceivable', back), cr('aRes', net)),
            journal('beacon', dr('bClearingPayable', back), dr('bRes', net), cr('bClearingReceivable', amount)),
            journal('central', dr('rA', net), cr('rB', net)),
          ],
          route: route('sender', 'receiver', 'bRes', 'Net reserves settled'),
          marks: [
            ['FPS-out', 'settlement', 'RTGS net settlement, cycle 1'],
            ['FPS-back', 'settlement', 'RTGS net settlement, cycle 1'],
          ],
        }
      ),
    ],
    question: 'How much do Customer’s bank’s reserves fall at the cycle settlement?',
    choices: [money(amount), money(net), money(amount + back)],
    answer: 1,
    why:
      'RTGS settles the net position: ' +
      money(amount) +
      ' out less ' +
      money(back) +
      ' in. The customer accounts still show each gross payment.',
    notes: [
      [
        'Why credit before settlement?',
        'Pay.UK’s rules have payments exchanged in real time, every day, with deferred net settlement at the Bank of England, normally three times each banking day. Until the cycle settles, each bank carries the gap as a clearing receivable or payable.',
      ],
      [
        'The pre-funded account',
        'Each directly settling bank also holds cash at the Bank of England equal to its net sender cap, in a separate pre-funded account. In normal operation that account is untouched and settlement uses the reserves account, as here. If a participant cannot settle, the scheme can use its pre-funded cash to complete settlement.',
      ],
      [
        'Returns and recalls',
        'A Faster Payment cannot be recalled once sent. A return is a new payment that references the original, with its own clearing entries. The original postings stay.',
      ],
      [
        'Operations check',
        'If the gross items match but the reserves movement differs from the net position report, keep a settlement exception open. Do not adjust customer accounts to force the reserves reconciliation to agree.',
      ],
    ],
    sources: ['payukFps', 'boeRtgs', 'ifrs9'],
  };
}
