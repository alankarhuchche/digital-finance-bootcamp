import {
  change,
  cr,
  dr,
  event,
  journal,
  marker,
  money,
  quote,
  recordTransfer,
  reporting,
  roundRatio,
  route,
  state,
} from './model.ts';
import type { Lesson } from './model.ts';
import { reservePairs } from './payments.ts';

export function lending(n: bigint): Lesson {
  const interest = roundRatio(n, 1n, 200n);
  return {
    id: 'lending',
    name: 'Lending & money creation',
    title: 'A deposit born from a loan',
    unit: 'GBP',
    default: 1000000n,
    min: 200n,
    max: 1000000n,
    intro:
      'Customer’s bank lends her money by crediting her account. She then pays Beneficiary at another bank. Compare what the bank records when the loan is drawn with what it needs to settle the payment.',
    roles: { alder: 'Customer’s bank', beacon: 'Beneficiary’s bank', central: 'Central bank' },
    assumptions:
      'One interest period with no fees, tax or impairment. Account names are this lab’s design.',
    opening: state(
      {
        loan: 0n,
        interestDue: 0n,
        interest: 0n,
        deposits: 5000n,
        aRes: 1200000n,
        aCap: 1195000n,
        bRes: 20000n,
        bDeposits: 0n,
        bCap: 20000n,
        securities: 1220000n,
        rA: 1200000n,
        rB: 20000n,
      },
      { maya: 5000n, leoB: 0n }
    ),
    pairs: reservePairs,
    openingText:
      'Customer already has £50. Her bank holds £12,000 of reserves. None of the new loan has been drawn.',
    markers: [
      marker('borrower', 'Customer', 'person', 'maya'),
      marker('lender', 'Customer’s bank', 'bank', 'loan'),
      marker('recipient', 'Beneficiary', 'person', 'leoB'),
    ],
    stages: [
      event(
        'L01-draw',
        'Draw the loan',
        'The bank credits Customer with ' +
          money(n) +
          ' and records an equal claim for principal. Her deposit is new commercial bank money. Her deposit and her debt rise together. Her net wealth is unchanged at drawdown.',
        'Loan contract and drawdown agree to the new balance and borrower deposit.',
        {
          journals: [journal('alder', dr('loan', n), cr('deposits', n))],
          changes: [change('maya', n)],
          route: route('lender', 'borrower', 'loan', 'Deposit created'),
        }
      ),
      event(
        'L01-spend',
        'Pay Beneficiary',
        'Customer spends the whole advance with Beneficiary, who banks elsewhere. The loan stays on her bank’s books, and her bank now needs reserves to settle the payment.',
        'Customer debit, funded reserve transfer and Beneficiary’s credit complete together in this simplified step.',
        {
          journals: [
            journal('alder', dr('deposits', n), cr('aRes', n)),
            journal('central', dr('rA', n), cr('rB', n)),
            journal('beacon', dr('bRes', n), cr('bDeposits', n)),
          ],
          changes: [change('maya', -n), change('leoB', n)],
          mandate: recordTransfer('L01-spend', 'maya', 'leoB', n),
          route: route('borrower', 'recipient', 'leoB', 'Interbank payment'),
        }
      ),
      event(
        'L01-earn',
        'Receive earnings',
        'Later Beneficiary buys services from Customer for ' +
          money(n) +
          '. He pays from his own bank. This separate sale gives Customer a deposit she can use for repayment.',
        'Second payment, incoming reserve credit and customer allocation carry a separate reference.',
        {
          journals: [
            journal('beacon', dr('bDeposits', n), cr('bRes', n)),
            journal('central', dr('rB', n), cr('rA', n)),
            journal('alder', dr('aRes', n), cr('deposits', n)),
          ],
          changes: [change('leoB', -n), change('maya', n)],
          mandate: recordTransfer('L01-earn', 'leoB', 'maya', n),
          route: route('recipient', 'borrower', 'maya', 'Payment for services'),
        }
      ),
      event(
        'L01-accrue',
        'Accrue interest',
        'One illustrative period earns 0.5% simple interest, or ' +
          money(interest) +
          '. The bank records a receivable and income. Customer has yet to pay it.',
        'Contract rate applied to outstanding principal for one example period.',
        { journals: [journal('alder', dr('interestDue', interest), cr('interest', interest))] }
      ),
      event(
        'L01-principal',
        'Repay principal',
        'Customer repays the principal from her deposit. Both the loan asset and deposit liability fall by ' +
          money(n) +
          '. This extinguishes the deposit money used to repay principal.',
        'Principal receipt clears the outstanding loan balance.',
        {
          journals: [journal('alder', dr('deposits', n), cr('loan', n))],
          changes: [change('maya', -n)],
          route: route('borrower', 'lender', 'loan', 'Principal extinguished'),
        }
      ),
      event(
        'L01-interest',
        'Pay interest',
        'Customer uses part or all of her original £50 to pay ' +
          money(interest) +
          ' of interest. The receivable clears. The bank already recognised the income at accrual.',
        'Cash collection matches the interest receivable. No second interest income is booked.',
        {
          journals: [journal('alder', dr('deposits', interest), cr('interestDue', interest))],
          changes: [change('maya', -interest)],
          route: route('borrower', 'lender', 'interestDue', 'Interest collected'),
        }
      ),
    ],
    question: 'When does Customer’s bank need reserves in this example?',
    choices: ['At loan origination', 'When Customer pays Beneficiary’s bank', 'When interest accrues'],
    answer: 1,
    why: 'Creating an on-us deposit needs a loan posting. Paying an external bank requires a settlement asset or another agreed funding arrangement.',
    notes: [
      [
        'Constraints on lending',
        'Expected borrower repayment, credit losses, capital, liquidity, funding costs, profitability and loan demand constrain lending. An asset created at origination will consume reserves if the deposit leaves the bank.',
      ],
      [
        'Income versus repayment',
        'Principal reduces the asset. Interest accrual increases income. This performing loan has a single interest period and no fees, tax or impairment. Actual IFRS 9 measurement includes the applicable effective-interest and expected-credit-loss requirements.',
      ],
    ],
    sources: ['money', 'ifrs9', 'rtgs'],
  };
}
export function treasury(n: bigint, variant = 'standard'): Lesson {
  const preferential = variant === 'preferential';
  const price = preferential ? '1.30' : '1.20';
  const usd = quote(n, preferential ? 'preferential' : 'customer'),
    transfer = quote(n, 'transfer'),
    cost = reporting(usd, 'USD');
  const margin = n - cost,
    retail = reporting(transfer, 'USD') - cost,
    treasury = margin - retail;
  return {
    id: 'fx',
    name: 'Treasury & FX',
    title: 'Who carries the dollars?',
    unit: 'GBP',
    default: 100000n,
    min: 100n,
    max: 100000n,
    intro:
      'Customer converts sterling into a dollar deposit at her bank. The customer quote fixes how many dollars she gets. The Treasury steps show what it costs the bank to cover the trade and how the margin is split between desks.',
    roles: { alder: 'Customer’s bank' },
    assumptions:
      'Fixed illustrative rates. The desk transfer price is a management allocation, not a second trade.',
    opening: state(
      {
        gbpFunds: 150000n,
        aCap: 50000n,
        usdFunds: 0n,
        deposits: 100000n,
        usdDeposits: 0n,
        gbpBridge: 0n,
        usdBridge: 0n,
        fxIncome: 0n,
        fxLoss: 0n,
      },
      { maya: 100000n, mayaUSD: 0n }
    ),
    pairs: [],
    openingText:
      'The bank has £1,500 of sterling funds, £500 of capital and owes Customer £1,000. Dollar balances start at zero.',
    markers: [
      marker('gbp', 'Customer’s sterling', 'person', 'maya'),
      marker('desk', 'Treasury', 'market', 'usdFunds'),
      marker('usd', 'Customer’s dollars', 'book', 'mayaUSD'),
    ],
    stages: [
      event(
        'FX01-quote',
        'Quote rates',
        'Per £1, the customer receives $' +
          price +
          ', the internal desk price is $1.23, and the executable market price is $1.25. The customer quote is ' +
          money(usd, 'USD') +
          '.',
        'Approved illustrative rate card. A quote alone has no journal.'
      ),
      event(
        'FX01-book',
        'Book exchange',
        'Customer accepts. Her sterling claim falls and her dollar claim increases. At the market rate her new dollars cost ' +
          money(cost) +
          '. The bank books ' +
          money(margin) +
          ' of spot trading P&L and is short dollars.',
        'Accepted trade and the two customer currency records agree. Technical conversion accounts clear inside the booking.',
        {
          journals: [
            journal(
              'alder',
              dr('deposits', n),
              cr('gbpBridge', n),
              dr('usdBridge', usd),
              cr('usdDeposits', usd),
              dr('gbpBridge', n),
              cr('usdBridge', usd),
              margin < 0n ? dr('fxLoss', -margin) : cr('fxIncome', margin)
            ),
          ],
          changes: [change('maya', -n), change('mayaUSD', usd)],
          route: route('gbp', 'usd', 'mayaUSD', 'Dollar deposit credited'),
        }
      ),
      event(
        'FX01-price',
        'Allocate margin',
        'At the fixed market rate, the internal 1.23 transfer price allocates ' +
          money(retail) +
          ' to the customer desk and ' +
          money(treasury) +
          ' to Treasury. The allocations sum to ' +
          money(margin) +
          '.',
        'Management attribution only. An internal desk credit would offset the corresponding desk charge on consolidation.'
      ),
      event(
        'FX01-cover',
        'Cover the trade',
        'Treasury buys ' +
          money(usd, 'USD') +
          ' for ' +
          money(cost) +
          ' of its sterling settlement funds. The dollars back the customer liability. The cover closes the short currency position.',
        'The market fill agrees to the USD acquired and GBP paid. The rate held constant, so there is no further P&L at cover.',
        {
          journals: [journal('alder', dr('usdFunds', usd), cr('gbpFunds', cost))],
          route: route('gbp', 'desk', 'usdFunds', 'Dollars acquired by Treasury'),
          scene: [
            marker('gbp', 'Sterling funds', 'bank', 'gbpFunds'),
            marker('desk', 'Dollar funds', 'market', 'usdFunds'),
            marker('usd', 'Customer’s dollars', 'book', 'mayaUSD'),
          ],
        }
      ),
    ],
    question: 'Does the internal transfer price create more income for the bank?',
    choices: ['Yes, another spread', 'Only if the desk hedges', 'No, it allocates the margin'],
    answer: 2,
    why: 'The two desks belong to one bank. External execution, valuation, costs and the applicable accounting policy determine reported P&L.',
    notes: [
      [
        'Reading the three prices',
        'All quotes are USD for GBP 1. At the standard customer rate, for £1,000 the customer receives $1,200. At $1.25 per £1 that is £960. The economic customer-to-market margin is £40 before costs. The 1.23 price divides the margin between desks. Select the preferential customer quote to see a loss at the same market rate.',
      ],
      [
        'What Treasury manages',
        'Treasury funds settlement accounts, prices liquidity and manages currency positions. Until cover, dollar liabilities exceed dollar assets. A moving market can change the cost to cover and can create a loss.',
      ],
      [
        'Recognition and conversion accounts',
        'This example books an immediately executable spot trade in GBP at the fixed market rate. Conversion accounts connect currency legs and clear in the same booking. Subsequent remeasurement, fees, value dates and qualifying hedge accounting can change the timing or presentation in real accounts.',
      ],
    ],
    sources: ['fx', 'ifrs9'],
  };
}
