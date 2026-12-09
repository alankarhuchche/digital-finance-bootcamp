import { change, cr, dr, event, journal, marker, money, recordTransfer, route, state } from './model.ts';
import type { Lesson } from './model.ts';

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
      'Customer pays Beneficiary with a token issued by her bank. Later Beneficiary buys a stablecoin from a different issuer. At each step, ask who owes Beneficiary and which record proves his holding.',
    roles: { alder: 'Customer’s bank', issuer: 'Coin issuer' },
    assumptions:
      'A fictional at-par coin backed by one bank deposit. Real redemption rights, reserves and protections vary.',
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
      'The bank owes Customer £1,000 in an ordinary deposit. No deposit tokens or stablecoins are outstanding.',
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
          ' of ordinary deposit for tokens issued by her bank. The bank moves its liability to a token omnibus account and the holder register allocates the same amount to her.',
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
        'Customer pays Beneficiary in tokens. The register transfers the holding. The bank’s total token liability is unchanged and no reserves move in this on-us model.',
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
        'Beneficiary pays the separate issuer from his deposit. The bank credits the issuer’s deposit. The issuer holds a bank deposit and owes redemption under this example’s contract.',
        'Issuer backing deposit, units issued and Beneficiary’s holding match. The bank now owes the issuer.',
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
        'Under these at-par terms Beneficiary returns the units. The issuer extinguishes its obligation and pays him from its bank account.',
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
    choices: ['The central bank', 'Customer’s bank, because it holds the backing', 'The separate coin issuer'],
    answer: 2,
    why: 'The bank owes the issuer its deposit. The coin issuer owes the holder redemption under its own terms.',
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
        'This fictional GBP coin is redeemable at par and backed entirely by a deposit at Customer’s bank. Eligibility, reserve assets, price stability, creditor rights and redemption mechanics vary in practice. The example assumes no deposit protection.',
      ],
    ],
    sources: ['tokens', 'money', 'ias32'],
  };
}
