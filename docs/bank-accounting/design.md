# How Bank Accounting Works

## Learning design

The reader follows Maya from a cash counter to a transfer, a loan, a currency trade and a digital claim. Each chapter opens with its own stated balances so it can be replayed independently. Alder and Beacon are fictional. Rewind is a teaching control. Real corrections require new linked postings.

| Chapter | Reader's question | Evidence that answers it |
| --- | --- | --- |
| Fundamentals | I handed over my notes. What do I own now? | Counter voucher, independent drawer count, named customer entry and deposit control |
| Deposits and withdrawals | Can I turn my claim back into cash? | Opening drawer, withdrawal, redeposit and separate vault handover |
| Within one bank | Where did the £100 go? | Two customer records and one aggregate liability |
| Between banks | Has the other bank actually been paid? | Two banks' books, clearing payable and central bank liabilities |
| Lending | Where does a new £10,000 deposit come from? | Loan origination, reserve settlement, earnings, principal and interest |
| Treasury and FX | Who carries the dollar exposure? | Customer quote, desk transfer price, market rate and covering trade |
| Correspondent banking | Does copying a statement create another asset? | External Vostros, our Nostros, funding, payments, sweeps and statements |
| Settlement failures | Can operations release the money a second time? | Linked instruction, outcome evidence, authorised recovery and item matching |
| Digital money | Does changing the ledger change the debtor? | Holder register, bank omnibus, issuer liability and redemption |

## Decisions

* One event reducer applies journals, custody or allocation records and evidence to a copy of the previous state. Only a fully validated event enters history. Returning to a step replays the same opening and ordered events.
* All native amounts use integer minor units. GBP is the reporting currency in these lessons. Approved quotes are rational numbers and conversion rounds half up once per converted amount. The FX lesson fixes the market rate across a single trade. New currencies require an explicit exponent and valuation policy.
* Keep legal entities separate. Debit and credit totals must agree for each entity in reporting currency. Report native amounts on every line. Period profit feeds equity once; customer detail, statement copies and token holdings sit outside the general ledger.
* Cash acceptance and the two GL legs are atomic in the first example. The account-opening and receipt checks are independently visible non-financial events. Customer balances are claims against the bank; a reporting view never creates a second claim.
* Recovery after a missing response requires definitive, linked evidence. Retry preserves the business instruction and creates a new attempt. A late success closes the original obligation exactly once.
* Existing payments, settlement, stablecoin and deposit-token topics cover the instruments. This topic owns the worked books, running balances and failure controls. No customer data, runtime service, paid API or backend connection is required.

## Acceptance oracle specified before implementation

Default inputs, amounts in native major units. Expected balances below are deliberately written independently of the journal constructors.

| Checkpoint | Expected result |
| --- | --- |
| Deposit £1,000 | Maya cash 0, Maya deposit 1,000, teller cash 1,000, vault cash 0, bank deposits 1,000, profit 0, change in public cash plus deposits 0 |
| Withdraw £200 then redeposit | At withdrawal Maya cash 200, Maya deposit 800. After redeposit Maya cash 0 and deposit 1,000. A later £200 internal handover leaves the till at 800, the vault at 200 and customer deposits at 1,000 |
| Transfer £100 on-us | Maya 900, Leo 100, aggregate deposits 1,000, external settlement 0 |
| Send £100 to Beacon | After debit, a £100 payment payable. After settlement Alder reserves 400, Beacon reserves 300, Beacon owes Leo 100 |
| Lend £10,000 | Loans and deposits rise by 10,000 at origination. Paying Leo externally reduces Alder reserves by 10,000. Returning earned funds enables repayment. Principal extinguished 10,000, interest income 50 |
| Sell £1,000 at 1.20, cover at 1.25 | Customer receives $1,200, covering cost £960, realised spot margin £40. Desk split £24 and £16 at 1.23 |
| Send $400 through Beacon | Fund settlement with $800, pay $400, sweep $400 back. Funding Nostro $1,600, settlement Nostro $0, external beneficiary $400 |
| Uncertain £100 payment | Reserves unchanged on timeout, payable 100. Confirmed failure allows one refund or a funded retry. One late success clears the payable. Never debit the customer twice |
| Digitise £100 | Initial token liability 100, holder-to-holder moves the allocation, redemption reduces token liability to zero. Externally issued tokens create a liability on the issuer's books in the worked contract |
| Equal closes | Expected items of 40 and 60 vs reported items of 60 and 40 on the same references total 100 on both sides but produce two amount exceptions |

A £980 count against an expected £1,000 yields a £20 shortage. A separate counter voucher naming Maya fails its item match if the customer extract names Leo, including when the physical count is £1,000. The custody diagram shows locations. The journal and customer ledger describe the rights and obligations recorded for the same event.

See the [cash deposit platform walkthrough](cash-deposit-platform.md), [research](research.md) and [release evidence](checkpoint.md).
