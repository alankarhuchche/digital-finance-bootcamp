# How a counter cash deposit reaches the bank’s books

Reviewed 8 December 2026. Names and the walkthrough updated 10 December 2026 for the redesigned lab. Customer is a UK household paying £1,000 in sterling into her own ordinary on-demand deposit at her bank. The bank accepts the full amount at the counter. The example assumes no fee, holds or other transactions, and zero opening balances for the positions shown. The account names are illustrative.

## What exists after the teller accepts the cash

| Object | Before | After | Who can verify it? |
| --- | ---: | ---: | --- |
| Notes and coins held by Customer | £1,000 | £0 | The customer and teller at handover |
| Expected cash in Teller 01’s drawer | £0 | £1,000 | The teller register shows the expectation. A separate physical count tests it. |
| Expected cash in the branch vault | £0 | £0 | The vault custodian and vault register |
| Bank GL asset, cash on hand in teller tills | £0 | £1,000 | Finance can trace the asset debit to the cash transaction and reconcile the total of the tills. |
| Bank GL liability, customer deposits | £0 | £1,000 | Finance can reconcile the liability control to the customer subledger. |
| Customer’s account in the customer subledger | £0 | £1,000 | Customer operations can match her account credit to receipt D01. This balance is included in the GL liability above. |
| Bank profit and change in equity | £0 | £0 | Neither journal line affects income or expenses. |

The branch accepts physical cash into its custody. The accounting service receives data about that event. Its journal debits the cash asset £1,000 and credits customer deposits £1,000. Both carrying amounts increase. Customer has exchanged an existing asset for a contractual right to withdraw cash or pay someone else. For this UK household, public cash falls by the amount that deposits rise, leaving the transaction’s direct effect on their sum at zero. [IFRS Foundation, IAS 32 AG3 as reproduced on page 2](https://www.ifrs.org/content/dam/ifrs/supporting-implementation/agenda-decisions/2019/holdings-of-cryptocurrencies-june-2019.pdf#page=2) · [Bank of England, components of M4](https://www.bankofengland.co.uk/statistics/details/further-details-about-m4-data)

## What “transfer” means to a ledger API

A posting engine can require valid debit and credit account IDs on the same ledger. TigerBeetle uses exactly that contract and explicitly describes a bank cash deposit as an increase in both the bank cash asset and the deposit liability. A debit is a side of an account. For a cash asset it usually increases the balance. A positive debit opening balance is unnecessary for this inward transaction. An on-us payment has a different pair of legs in the customer ledger: a debit to Customer’s deposit liability and a credit to Beneficiary’s deposit liability. In that case one customer’s claim falls and the other’s rises. [TigerBeetle, transfer contract](https://docs.tigerbeetle.com/reference/transfer/) · [TigerBeetle, financial accounting](https://docs.tigerbeetle.com/coding/financial-accounting/)

Two core-banking implementations describe the deposit at different levels. Oracle FLEXCUBE describes the cashier checking the tender, updating the till and posting a debit to a cash GL and a credit to the specified customer account. Its example includes optional fees. Mambu’s product mapping uses an asset for the transaction source, with cash on hand as its example, and a savings control for the deposit credit. For Customer’s repayable deposit the control represents a liability. In a product subledger architecture the customer entry identifies whose claim it is. The enterprise GL may receive an individual journal or a batch with detail behind it. Adding both credit records to the external balance sheet would double the bank’s debt. [Oracle FLEXCUBE, Cash Transactions §7](https://docs.oracle.com/cd/F18207_01/html/Savings/SAV07_Cash_Transactions.htm) · [Mambu, Linking Products to Accounting](https://docs.mambu.com/docs/linking-products-to-accounting/) · [Oracle Financials, tracing journals to subledger activity](https://docs.oracle.com/en/cloud/saas/financials/25d/faugl/account-reconciliation-and-subledgers.html)

A bank can also separate cash acceptance from customer allocation. As an illustrative single-entity design, acceptance could debit teller cash and credit a liability for deposits awaiting allocation. Allocation would debit that liability and credit customer deposits. Outstanding items in the temporary account need a reference, an age, an owner and evidence of resolution. The two stages together produce the same closing balance sheet as direct posting. The bank’s product terms, accounting policy and posting interfaces determine whether such an intermediate state exists and when the customer may use the funds.

## When the vault actually matters

Suppose the teller later hands £200 to the vault custodian. With separate asset accounts, debit cash on hand in the vault £200 and credit cash on hand in tills £200. The drawer should contain £800 and the vault £200. The bank still controls £1,000 of cash and still owes Customer £1,000. Oracle explicitly documents this journal as an example of its configurable till-to-vault function. A design using one cash GL for both locations could record the handover between location registers with zero net change to that GL. Both custodians still need a record of the handover. [Oracle Banking Branch, Sell Cash to Vault](https://docs.oracle.com/en/industries/financial-services/banking-branch-cloud-service/14.8.2.0.0/telug/sell-cash-vault-cloud.html) · [NCUA Examiner’s Guide, teller and vault change funds](https://publishedguides.ncua.gov/examiner/content/examinersguide/CashOperations/Exam%20Procedures.htm)

## What Operations can prove

| Control question | Compare at the same currency and cutoff | Failure an equal debit and credit can hide |
| --- | --- | --- |
| Was the right person credited exactly once? | The counter voucher and unique acceptance reference against customer ID, posting amount, direction and currency. Trace customer entries back to their vouchers as well. | D01 says Customer but the credit went to Beneficiary. The cash count and total deposit liability can both agree. |
| Is the cash actually there? | Opening float plus cash received and inward handovers, less payouts and outward handovers, against a separately obtained physical count for each till or vault. | The register expects £1,000 and the drawer contains £980. Both journal legs can still be £1,000. |
| Do detailed records agree with the GL? | Sum of till registers to their cash control, vault register to its cash control, and eligible customer balances to the deposit liability control. Trace a summary batch to its source items. | An omitted GL interface batch or duplicate export can leave individually plausible system balances. |
| Did both sides of a handover record the same event? | The sending and receiving registers, the dual acknowledgement or handover ticket, and each party’s physical count. | A till records £200 dispatched while the vault records a different amount or date. |

The US National Credit Union Administration gives an explicit operational comparison: counts by teller, system-generated teller closing balances, and the aggregate GL. Its guidance also covers signed handover records and separate vault cash verification. It provides a control example for this lesson. Institutions in the UK must determine their own applicable requirements and operating policies. Oracle separately documents a shortage workflow which books a difference to a shortage GL. A till difference alone cannot establish which customer, if any, received an incorrect credit. A separate count, investigation and authorised adjustment preserve that distinction. [NCUA, Cash Operations examination procedures](https://publishedguides.ncua.gov/examiner/content/examinersguide/CashOperations/Exam%20Procedures.htm) · [Oracle Banking Branch, Book Shortage](https://docs.oracle.com/en/industries/financial-services/banking-branch-cloud-service/14.8.1.0.0/telug/book-shortage-cloud.html)

## Try the two break cases

In chapter 1, step to **Reconcile deposit**. Enter **980** as the drawer count. The lab reports a £20 shortage and keeps it open under **Still open**, while Customer’s account stays at £1,000. Then enter **1000** and choose **Example error · credited to Beneficiary** as the posting extract. The count agrees, yet the receipt check flags the wrong customer. The extract sample and the count are evidence inputs. Neither posts a correcting journal.

The vault handover is no longer a step. Its journal is described in the chapter notes. The lab holds each count at the step where it was taken, and a difference stays open at later steps. The live source of physical cash, approval workflows, production ledger integrations and audit attestations would be bank-specific.
