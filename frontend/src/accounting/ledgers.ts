import { change, cr, dr, event, journal, marker, money, recordTransfer, route, state } from './model.ts';
import type { Item, Lesson } from './model.ts';

export function correspondent(n: bigint): Lesson {
  const buffer = 40000n,
    funded = n + buffer;
  const item = (ref: string, from: string, to: string, amount: bigint): Item => ({
    ref,
    from,
    to,
    amount,
    currency: 'USD',
  });
  const remit: Item = item('C-72', 'Sending bank settlement', 'Beneficiary at Receiving bank', n);
  const topup: Item = item('C-71', 'Sending bank funding', 'Sending bank settlement', funded);
  const sweep: Item = item('C-73', 'Sending bank settlement', 'Sending bank funding', buffer);
  return {
    id: 'correspondent',
    name: 'International USD payment',
    title: 'Pay abroad through a Nostro',
    unit: 'USD',
    default: 40000n,
    min: 1n,
    max: 100000n,
    intro:
      'The customer is sending USD to a beneficiary overseas. The sending bank holds a dollar account at the overseas bank. That single account is a Nostro asset on one ledger and a Vostro liability on the other.',
    opening: state(
      {
        funding: 200000n,
        nostro: 0n,
        usdDeposits: 100000n,
        usdRemittancePayable: 0n,
        aCap: 80000n,
        bFunds: 200000n,
        vFunding: 200000n,
        vostro: 0n,
        bUsdDeposits: 0n,
      },
      { mayaUSD: 100000n, leoUSD: 0n, statement: 0n, fundStmt: 200000n }
    ),
    pairs: [
      ['nostro', 'vostro'],
      ['funding', 'vFunding'],
    ],
    openingText:
      'Receiving bank holds $2,000 for Sending bank in a funding account. The separate settlement account starts empty. The latest statements agree with both mirrors.',
    markers: [
      marker('fund', 'Funding Nostro', 'book', 'funding'),
      marker('settle', 'Settlement Nostro', 'book', 'nostro'),
      marker('vostro', 'Receiving bank Vostro', 'bank', 'vostro'),
    ],
    stages: [
      event(
        'C-71-fund',
        'Fund settlement',
        'Sending bank moves ' +
          money(funded, 'USD') +
          ' from funding to settlement at Receiving bank. This covers Customer’s payment plus a $400 buffer. Receiving bank transfers the liability between Sending bank’s two Vostros.',
        'Receiving bank confirms the book transfer. Its periodic statement copy is still at the previous close.',
        {
          journals: [
            journal('alder', dr('nostro', funded), cr('funding', funded)),
            journal('beacon', dr('vFunding', funded), cr('vostro', funded)),
          ],
          advice: topup,
          route: route('fund', 'settle', 'nostro', 'Dollars repositioned'),
        }
      ),
      event(
        'C-71-stmt',
        'Read statement',
        'Receiving bank sends its account report. Sending bank matches the funding and settlement entries to the sweep instruction. Reading the report creates no additional cash asset.',
        'Statement entry C-71 matched to the internal transfer, including parties, currency and amount.',
        {
          changes: [change('statement', funded), change('fundStmt', -funded)],
          statementItems: [item('C-71', 'Sending bank funding', 'Sending bank settlement', funded)],
        }
      ),
      event(
        'C-72-debit',
        'Debit customer',
        'The sending bank debits the customer’s USD account and records an outgoing remittance payable. At this point the correspondent still owes the same Nostro balance and the beneficiary has received nothing.',
        'Match the customer debit and instruction to the open payable. The external settlement entry is still outstanding.',
        {
          journals: [journal('alder', dr('usdDeposits', n), cr('usdRemittancePayable', n))],
          changes: [change('mayaUSD', -n)],
        }
      ),
      event(
        'C-72-pay',
        'Pay beneficiary',
        'The customer pays ' +
          money(n, 'USD') +
          ' to Beneficiary, who banks at Receiving bank. Receiving bank debits Sending bank’s external settlement account and credits Beneficiary. The sending bank credits its Nostro asset and debits the open remittance payable.',
        'Payment instruction and book confirmation received. The next account statement is outstanding.',
        {
          journals: [
            journal('alder', dr('usdRemittancePayable', n), cr('nostro', n)),
            journal('beacon', dr('vostro', n), cr('bUsdDeposits', n)),
          ],
          changes: [change('leoUSD', n)],
          advice: remit,
          scene: [
            marker('fund', 'Funding Nostro', 'book', 'funding'),
            marker('settle', 'Settlement Nostro', 'book', 'nostro'),
            marker('leo', 'Beneficiary at Receiving bank', 'person', 'leoUSD'),
          ],
          route: route('settle', 'leo', 'leoUSD', 'Beneficiary paid'),
        }
      ),
      event(
        'C-73-sweep',
        'Sweep surplus',
        'At the cut-off, Sending bank sweeps the remaining $400 from settlement back to funding. Receiving bank records the equal changes in its two liabilities to Sending bank.',
        'Sweep identifier C-73 recorded on both books. No dollars were exchanged for sterling.',
        {
          journals: [
            journal('alder', dr('funding', buffer), cr('nostro', buffer)),
            journal('beacon', dr('vostro', buffer), cr('vFunding', buffer)),
          ],
          advice: sweep,
          route: route('settle', 'fund', 'funding', 'Buffer swept back'),
        }
      ),
      event(
        'C-73-stmt',
        'Reconcile entries',
        'The next statement reports the payment and the sweep. Check each entry and both closing balances. The settlement account closes at zero.',
        'Matching uses references C-72 and C-73, owners, native currency and amount. No GL entry arises from importing the statement.',
        {
          changes: [change('statement', -funded), change('fundStmt', buffer)],
          statementItems: [
            item('C-72', 'Sending bank settlement', 'Beneficiary at Receiving bank', n),
            item('C-73', 'Sending bank settlement', 'Sending bank funding', buffer),
          ],
        }
      ),
    ],
    question: 'Sending bank’s Nostro shows $400 and Receiving bank confirms a $400 Vostro. How much can Sending bank use?',
    choices: ['$800', '$400', '$0'],
    answer: 1,
    why: 'One legal claim is visible from two sides. Receiving bank owes $400 to Sending bank. The internal GL mirror and statement copy do not add spending power.',
    notes: [
      [
        'Actual account, mirror and statement',
        'Receiving bank operates the external account and owes its balance to Sending bank. Sending bank’s GL records that receivable as its Nostro. The latest statement is evidence and may lag a confirmed booking. The three displays cannot be added.',
      ],
      [
        'Funding, conversion and cash reporting',
        'Treasury can move balances between funding and settlement accounts in the same currency. A cross-currency conversion also needs a price and an FX booking, as in the Treasury chapter. An end-of-day camt.053 is a report of booked entries.',
      ],
      [
        'Liquidity and timing',
        'A matched instruction does not guarantee prefunding. This example permits the transfer only against available dollars. An agreed correspondent overdraft would be a separately authorised credit exposure.',
      ],
    ],
    sources: ['correspondent', 'iso', 'catalogue', 'fx'],
  };
}
export function digital(n: bigint): Lesson {
  return {
    id: 'digital',
    name: 'Digital money',
    title: 'Whose promise is the token?',
    unit: 'GBP',
    default: 10000n,
    min: 1n,
    max: 100000n,
    intro:
      'The customer pays Beneficiary with a token issued by her bank. Later, Beneficiary buys a stablecoin from a different issuer. At each step, ask who owes Beneficiary and which record you would use to check his holding.',
    opening: state(
      { vaultCash: 100000n, deposits: 100000n, tokens: 0n, backing: 0n, coins: 0n },
      {
        vaultRegister: 100000n,
        maya: 100000n,
        leo: 0n,
        tMaya: 0n,
        tLeo: 0n,
        issuerDeposit: 0n,
        sLeo: 0n,
      }
    ),
    openingText:
      'Sending bank owes Customer £1,000 in an ordinary deposit. There are no deposit tokens or stablecoins outstanding in these books.',
    markers: [
      marker('maya', 'Customer’s deposit', 'person', 'maya'),
      marker('tm', 'Customer’s tokens', 'coins', 'tMaya'),
      marker('tl', 'Beneficiary’s tokens', 'book', 'tLeo'),
    ],
    pairs: [['backing', 'issuerDeposit']],
    stages: [
      event(
        'T-91-issue',
        'Issue deposit tokens',
        'Customer exchanges ' +
          money(n) +
          ' of ordinary deposit for Sending bank-issued tokens. Sending bank moves its liability to a token omnibus account. The holder register allocates the same amount to the customer.',
        'Ordinary deposit debit, omnibus credit and Customer’s token allocation agree.',
        {
          journals: [journal('alder', dr('deposits', n), cr('tokens', n))],
          changes: [change('maya', -n), change('tMaya', n)],
          mandate: recordTransfer('T-91', 'maya', 'tMaya', n),
          route: route('maya', 'tm', 'tMaya', 'Deposit converted'),
        }
      ),
      event(
        'T-92-move',
        'Transfer tokens',
        'The customer pays Beneficiary in Sending bank tokens. The register transfers the holding. Sending bank’s total token liability remains unchanged and there is no reserve movement in this on-us model.',
        'A single transfer reference names both holders. The sum of their holdings equals the omnibus GL.',
        {
          changes: [change('tMaya', -n), change('tLeo', n)],
          mandate: recordTransfer('T-92', 'tMaya', 'tLeo', n),
          route: route('tm', 'tl', 'tLeo', 'Token holding transferred'),
        }
      ),
      event(
        'T-93-redeem',
        'Extinguish tokens',
        'Beneficiary converts the tokens into an ordinary deposit. The tokens are extinguished and the bank moves the obligation from the omnibus GL to regular deposits.',
        'Burn record, reduced omnibus and Beneficiary’s deposit credit reconcile.',
        {
          journals: [journal('alder', dr('tokens', n), cr('deposits', n))],
          changes: [change('tLeo', -n), change('leo', n)],
          mandate: recordTransfer('T-93', 'tLeo', 'leo', n),
          scene: [
            marker('tl', 'Beneficiary’s tokens', 'coins', 'tLeo'),
            marker('leo', 'Beneficiary’s deposit', 'person', 'leo'),
            marker('omni', 'Bank omnibus', 'book', 'tokens'),
          ],
          route: route('tl', 'leo', 'leo', 'Tokens redeemed'),
        }
      ),
      event(
        'S-94-issue',
        'Buy a stablecoin',
        'Beneficiary pays the separate issuer from his Sending bank deposit. Sending bank credits the issuer’s deposit. The issuer receives a bank-deposit asset and owes redemption under this example’s contract.',
        'Issuer backing deposit, units issued and Beneficiary’s external holding match. Sending bank owes its depositor, the issuer.',
        {
          journals: [
            journal('alder', dr('deposits', n), cr('deposits', n)),
            journal('issuer', dr('backing', n), cr('coins', n)),
          ],
          changes: [change('leo', -n), change('issuerDeposit', n), change('sLeo', n)],
          mandate: recordTransfer('S-94', 'leo', 'issuerDeposit', n),
          scene: [
            marker('leo', 'Beneficiary’s deposit', 'person', 'leo'),
            marker('issuer', 'Issuer backing', 'bank', 'backing'),
            marker('coins', 'Beneficiary’s stablecoins', 'coins', 'sLeo'),
          ],
          route: route('leo', 'issuer', 'backing', 'Issuer funded'),
        }
      ),
      event(
        'S-95-redeem',
        'Redeem stablecoin',
        'Under these illustrative at-par terms, Beneficiary returns the units. The issuer extinguishes its obligation and pays Beneficiary out of its Sending bank account.',
        'Issuer liability and backing fall together. Beneficiary holds an ordinary bank deposit again.',
        {
          journals: [
            journal('alder', dr('deposits', n), cr('deposits', n)),
            journal('issuer', dr('coins', n), cr('backing', n)),
          ],
          changes: [change('sLeo', -n), change('issuerDeposit', -n), change('leo', n)],
          mandate: recordTransfer('S-95', 'issuerDeposit', 'leo', n),
          route: route('issuer', 'leo', 'leo', 'Redemption proceeds'),
        }
      ),
    ],
    question: 'Who owes redemption on the external stablecoin in this contract?',
    choices: ['The central bank', 'Sending bank because it holds the backing', 'The separate coin issuer'],
    answer: 2,
    why: 'Sending bank owes the issuer its deposit. The coin issuer owes the eligible holder redemption under its own terms.',
    notes: [
      [
        'Three different debtors',
        'Sterling banknotes issued by the Bank of England and balances in its reserve accounts are central bank money. Ordinary and tokenised deposits are obligations of the issuing commercial bank. The external coin in this exercise is an obligation of a separate issuer.',
      ],
      [
        'Where the authoritative record lives',
        'Here the token register determines holder allocation and the GL carries one omnibus control. The group total must agree across both views. Other designs may put individual claims directly in the core ledger.',
      ],
      [
        'Stablecoin terms and backing',
        'This fictional GBP coin is redeemable at par by Beneficiary and backed entirely by a deposit at Sending bank. Eligibility, reserve assets, price stability, creditor rights and redemption mechanics vary in practice. The example does not assume universal deposit protection.',
      ],
    ],
    sources: ['tokens', 'money', 'ias32'],
  };
}
