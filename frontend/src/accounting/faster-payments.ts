import { between } from './payments.ts';
import { change, cr, dr, event, journal, marker, money, recordTransfer, route } from './model.ts';
import type { Lesson } from './model.ts';

export function fasterPayments(amount: bigint): Lesson {
  const example = between(amount);
  const returned = amount / 2n;
  const net = amount - returned;
  return {
    ...example,
    id: 'faster-payments',
    name: 'UK Faster Payments',
    title: 'Customer credit before net settlement',
    min: 2n,
    intro: 'Post two payments in opposite directions. The customers see two gross payments. At the settlement window, the banks settle the net position in central bank money.',
    opening: {
      ...example.opening,
      gl: { ...example.opening.gl, aClearingReceivable: 0n, bClearingReceivable: 0n, bClearingPayable: 0n },
    },
    rail: undefined,
    markers: [
      marker('sender', 'Sending bank reserves', 'bank', 'aRes'),
      marker('receiver', 'Receiving bank reserves', 'bank', 'bRes'),
    ],
    stages: [
      event('FPS-out', 'Post first payment',
        'The receiving bank makes ' + money(amount) + ' available. It has a clearing receivable. The sending bank owes that amount to clearing. Both reserve accounts stay at their opening balances.',
        'Match the accepted payment reference to the two customer entries and the clearing position.',
        {
          journals: [
            journal('alder', dr('deposits', amount), cr('pending', amount)),
            journal('beacon', dr('bClearingReceivable', amount), cr('bDeposits', amount)),
          ],
          changes: [change('maya', -amount), change('leoB', amount)],
          mandate: recordTransfer('FPS-out', 'maya', 'leoB', amount),
        }),
      event('FPS-back', 'Post return payment',
        'The beneficiary makes a separate payment of ' + money(returned) + ' in the opposite direction. Both banks now have a clearing payable and a clearing receivable.',
        'Keep the two references and customer amounts distinct for reconciliation.',
        {
          journals: [
            journal('beacon', dr('bDeposits', returned), cr('bClearingPayable', returned)),
            journal('alder', dr('aClearingReceivable', returned), cr('deposits', returned)),
          ],
          changes: [change('leoB', -returned), change('maya', returned)],
          mandate: recordTransfer('FPS-back', 'leoB', 'maya', returned),
        }),
      event('FPS-net', 'Settle net reserves',
        'The sending bank pays ' + money(net) + ' in reserves. Each bank clears its gross clearing balances against the net cash posting. Both customer accounts already reflect their payments.',
        'Reconcile gross scheme items to the net participant position, then match that position to RTGS.',
        {
          journals: [
            journal('alder', dr('pending', amount), cr('aClearingReceivable', returned), cr('aRes', net)),
            journal('beacon', dr('bClearingPayable', returned), dr('bRes', net), cr('bClearingReceivable', amount)),
            journal('central', dr('rA', net), cr('rB', net)),
          ],
          route: route('sender', 'receiver', 'bRes', 'Net reserve settlement'),
        }),
    ],
    question: 'Which figure belongs on the RTGS statement for the sending bank in this example?',
    choices: [money(amount), money(net), money(amount + returned)],
    answer: 1,
    why: 'The net settlement debit is the outgoing payment less the incoming payment. The customer ledgers still show each gross amount.',
    notes: [
      ['Model scope', 'This is an illustrative two-participant window. The live scheme nets across its participants. The chart of accounts and customer posting sequence are sample choices.'],
      ['Operations check', 'If the gross items match but the reserve debit differs from the net report, keep a settlement exception open. Avoid adjusting customer accounts to force the reserve reconciliation to agree.'],
    ],
    sources: ['fps', 'iso'],
  };
}
