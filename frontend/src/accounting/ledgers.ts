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
  const remit: Item = item('C-72', 'Alder settlement', 'Leo at Beacon', n);
  const topup: Item = item('C-71', 'Alder funding', 'Alder settlement', funded);
  const sweep: Item = item('C-73', 'Alder settlement', 'Alder funding', buffer);
  return {
    id: 'correspondent',
    name: 'Correspondent banking',
    title: 'One account, two perspectives',
    unit: 'USD',
    default: 40000n,
    min: 1n,
    max: 100000n,
    intro:
      'Alder keeps a dollar account at Beacon. The account is an asset on Alder’s books and a liability on Beacon’s. When a statement arrives late, compare the two records before deciding whether any money is missing.',
    opening: state(
      {
        funding: 200000n,
        nostro: 0n,
        usdDeposits: 100000n,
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
      'Beacon holds $2,000 for Alder in a funding account. The separate settlement account starts empty. The latest statements agree with both mirrors.',
    markers: [
      marker('fund', 'Funding Nostro', 'book', 'funding'),
      marker('settle', 'Settlement Nostro', 'book', 'nostro'),
      marker('vostro', 'Beacon Vostro', 'bank', 'vostro'),
    ],
    stages: [
      event(
        'C-71-fund',
        'Fund settlement',
        'Alder moves ' +
          money(funded, 'USD') +
          ' from funding to settlement at Beacon. This covers Maya’s payment plus a $400 buffer. Beacon transfers the liability between Alder’s two Vostros.',
        'Beacon confirms the book transfer. Its periodic statement copy is still at the previous close.',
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
        'Beacon sends its account report. Alder matches the funding and settlement entries to the sweep instruction. Reading the report creates no additional cash asset.',
        'Statement entry C-71 matched to the internal transfer, including parties, currency and amount.',
        {
          changes: [change('statement', funded), change('fundStmt', -funded)],
          statementItems: [item('C-71', 'Alder funding', 'Alder settlement', funded)],
        }
      ),
      event(
        'C-72-pay',
        'Pay beneficiary',
        'Maya pays ' +
          money(n, 'USD') +
          ' to Leo, who banks at Beacon. Beacon debits Alder’s external settlement account and credits Leo. Alder reduces both its Nostro asset and its deposit liability to Maya.',
        'Payment instruction and book confirmation received. The next account statement is outstanding.',
        {
          journals: [
            journal('alder', dr('usdDeposits', n), cr('nostro', n)),
            journal('beacon', dr('vostro', n), cr('bUsdDeposits', n)),
          ],
          changes: [change('mayaUSD', -n), change('leoUSD', n)],
          advice: remit,
          mandate: recordTransfer('C-72', 'mayaUSD', 'leoUSD', n),
          scene: [
            marker('fund', 'Funding Nostro', 'book', 'funding'),
            marker('settle', 'Settlement Nostro', 'book', 'nostro'),
            marker('leo', 'Leo at Beacon', 'person', 'leoUSD'),
          ],
          route: route('settle', 'leo', 'leoUSD', 'Beneficiary paid'),
        }
      ),
      event(
        'C-73-sweep',
        'Sweep surplus',
        'At the cut-off, Alder sweeps the remaining $400 from settlement back to funding. Beacon records the equal changes in its two liabilities to Alder.',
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
            item('C-72', 'Alder settlement', 'Leo at Beacon', n),
            item('C-73', 'Alder settlement', 'Alder funding', buffer),
          ],
        }
      ),
    ],
    question: 'Alder’s Nostro shows $400 and Beacon confirms a $400 Vostro. How much can Alder use?',
    choices: ['$800', '$400', '$0'],
    answer: 1,
    why: 'One legal claim is visible from two sides. Beacon owes $400 to Alder. The internal GL mirror and statement copy do not add spending power.',
    notes: [
      [
        'Actual account, mirror and statement',
        'Beacon operates the external account and owes its balance to Alder. Alder’s GL records that receivable as its Nostro. The latest statement is evidence and may lag a confirmed booking. The three displays cannot be added.',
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
      'Maya pays Leo with a token issued by her bank. Later, Leo buys a stablecoin from a different issuer. At each step, ask who owes Leo and which record you would use to check his holding.',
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
      'Alder owes Maya £1,000 in an ordinary deposit. There are no deposit tokens or stablecoins outstanding in these books.',
    markers: [
      marker('maya', 'Maya’s deposit', 'person', 'maya'),
      marker('tm', 'Maya’s tokens', 'coins', 'tMaya'),
      marker('tl', 'Leo’s tokens', 'book', 'tLeo'),
    ],
    pairs: [['backing', 'issuerDeposit']],
    stages: [
      event(
        'T-91-issue',
        'Issue deposit tokens',
        'Maya exchanges ' +
          money(n) +
          ' of ordinary deposit for Alder-issued tokens. Alder moves its liability to a token omnibus account. The holder register allocates the same amount to Maya.',
        'Ordinary deposit debit, omnibus credit and Maya’s token allocation agree.',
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
        'Maya pays Leo in Alder tokens. The register transfers the holding. Alder’s total token liability remains unchanged and there is no reserve movement in this on-us model.',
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
        'Leo converts the tokens into an ordinary deposit. The tokens are extinguished and the bank moves the obligation from the omnibus GL to regular deposits.',
        'Burn record, reduced omnibus and Leo’s deposit credit reconcile.',
        {
          journals: [journal('alder', dr('tokens', n), cr('deposits', n))],
          changes: [change('tLeo', -n), change('leo', n)],
          mandate: recordTransfer('T-93', 'tLeo', 'leo', n),
          scene: [
            marker('tl', 'Leo’s tokens', 'coins', 'tLeo'),
            marker('leo', 'Leo’s deposit', 'person', 'leo'),
            marker('omni', 'Bank omnibus', 'book', 'tokens'),
          ],
          route: route('tl', 'leo', 'leo', 'Tokens redeemed'),
        }
      ),
      event(
        'S-94-issue',
        'Buy a stablecoin',
        'Leo pays the separate issuer from his Alder deposit. Alder credits the issuer’s deposit. The issuer receives a bank-deposit asset and owes redemption under this example’s contract.',
        'Issuer backing deposit, units issued and Leo’s external holding match. Alder owes its depositor, the issuer.',
        {
          journals: [
            journal('alder', dr('deposits', n), cr('deposits', n)),
            journal('issuer', dr('backing', n), cr('coins', n)),
          ],
          changes: [change('leo', -n), change('issuerDeposit', n), change('sLeo', n)],
          mandate: recordTransfer('S-94', 'leo', 'issuerDeposit', n),
          scene: [
            marker('leo', 'Leo’s deposit', 'person', 'leo'),
            marker('issuer', 'Issuer backing', 'bank', 'backing'),
            marker('coins', 'Leo’s stablecoins', 'coins', 'sLeo'),
          ],
          route: route('leo', 'issuer', 'backing', 'Issuer funded'),
        }
      ),
      event(
        'S-95-redeem',
        'Redeem stablecoin',
        'Under these illustrative at-par terms, Leo returns the units. The issuer extinguishes its obligation and pays Leo out of its Alder account.',
        'Issuer liability and backing fall together. Leo holds an ordinary bank deposit again.',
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
    choices: ['The central bank', 'Alder because it holds the backing', 'The separate coin issuer'],
    answer: 2,
    why: 'Alder owes the issuer its deposit. The coin issuer owes the eligible holder redemption under its own terms.',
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
        'This fictional GBP coin is redeemable at par by Leo and backed entirely by a deposit at Alder. Eligibility, reserve assets, price stability, creditor rights and redemption mechanics vary in practice. The example does not assume universal deposit protection.',
      ],
    ],
    sources: ['tokens', 'money', 'ias32'],
  };
}
