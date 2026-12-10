# How bank accounting works · design brief

Written 10 December 2026 after the research pass in [research.md](research.md). The reader is a payments engineer, architect, product manager or operations analyst. By the end of each core transaction they should be able to say what posted, on whose books, what is still outstanding and which evidence proves the outcome.

## Three weaknesses in the 9 December page

1. **The core story stopped before the hardest transaction.** The "International USD payment" chapter started with the customer already holding dollars. It had no sterling debit, no FX booking and no separate beneficiary credit. FX was a different chapter with different opening books. The failure chapter used a domestic gross payment (P-104). Its reconciliation error was a separate two-payment exercise, introduced as "A separate two-payment exercise". Faster Payments sat at chapter 10, after lending and digital money.
2. **The role labels described the wrong bank.** The cash deposit was posted by "Sending bank". So was the same-bank transfer. The US correspondent was "Receiving bank", with accounts such as "Settlement Nostro at Receiving bank". A reader had to translate the label in every chapter.
3. **Evidence, open obligations and the physical event sat behind tabs or below the fold.** "Who is still owed money?" and the evidence line lived in the Reconciliation tab. The custody diagram and the subledger line rendered under the journal tabs. A non-posting step said only "This step records information." At 390 px the opening and resulting balance columns needed a sideways scroll.

## Decisions

| Decision | Detail |
| --- | --- |
| **Keep** | The event engine: exact minor units, one balanced journal per entity, subledger-to-control checks, counterparty pairs, the recovery state machine and statement matching. The same event data drives the journal, balances, diagrams and tests. |
| **Combine** | The FX booking and the correspondent payment become one continuous GBP-to-USD payment. The withdrawal joins the deposit in one cash chapter. |
| **Rewrite** | The failure chapter becomes the same international payment with its confirmation missing. The reconciliation error sits on that payment's own statement. Role names follow the chapter: Customer's bank, Beneficiary's bank, Sending bank (UK), US correspondent, Bank of England. |
| **Move to optional detail** | T-accounts, account balances, the balance sheet and P&L, the trial balance and the full reconciliation view move into **More views of the books**. Gross RTGS settlement, lending, treasury transfer pricing and digital money become **Further topics**. |
| **Cut** | The redeposit and the vault handover steps. The handover journal stays in the notes. The detached P-41/P-42 exercise. Narration that repeats the diagram. |

## Chapter order

Core transactions: 1 Cash deposit and withdrawal · 2 Same-bank payment · 3 UK Faster Payments · 4 International GBP to USD payment · 5 Missing confirmation.

Further topics: 6 Gross settlement between banks · 7 Lending and money creation · 8 Treasury and FX · 9 Digital money.

Old links keep working: `?chapter=fundamentals` opens chapter 1 and `?chapter=correspondent` opens chapter 4.

## The workspace

One card per step, in this order on every width:

1. **Transaction controls.** Step label, previous, next, reset and the amount editor. Under them the step track, one or two sentences of narration and the evidence line.
2. **Bank general ledger, posted at this step.** One row per posting with entity, account, debit, credit, opening balance and resulting balance. USD postings add the GBP amount booked. The rows that posted carry a persistent marker and a short highlight that is skipped under reduced motion. A step without a posting says what changed and repeats the last posting underneath, labelled as earlier.
3. **Customer subledger** beside **Physical cash** or **Flow of value.** Customer records show opening and resulting balances and the GL control they sit inside. In the cash chapter the drawer count sits with the custody diagram. At the reconcile step it moves into a task card beside the receipt check, and the international statement step gets its own matching task.
4. **Still open** beside **Evidence.** Payables, receivables, clearing items, payment status, cancellation requests, count exceptions and statement differences, each with what closes it. Items cleared at this step are listed separately. The evidence table has a row for each stage and a column for each payment. Each cell names the document that supports that stage so far. Otherwise it says the stage does not apply, as with a beneficiary credit for an FX trade, or that it never will, as with the credit for a cancelled payment. A statement sample that fails item matching shows the failure in Still open, the evidence table and the decision table, and its entry is not listed as cleared. The failure chapter adds the decision table for wait, a cancellation request, resend, refund and close, and two buttons that try a resend or a refund against the books as they stand. The engine refuses both until a rejection or a confirmed cancellation is on file. A cancellation request on its own changes nothing.

On phones each posting becomes a card. Entity, account, amount and opening-to-resulting balance stay visible without a sideways scroll. The journal sits directly under the controls.

Every chapter carries an **Illustration** line saying which parts are this lab's design.

## The international arrangement

The UK sending bank holds a pre-funded USD Nostro at a US correspondent. The beneficiary also banks at that correspondent, so one pacs.008 carries the payment and the settlement instruction (CPMI's simplest serial case). The customer pays £1,000 at $1.20 per £1. Spot is $1.25. The bank books the $1,200 payable at £960 and recognises £40 FX income when the trade is booked. The sending bank books its Nostro credit when the correspondent's debit notification arrives. Treasury then buys $1,200 at spot to restore the Nostro. The next morning's camt.053 statement carries both entries.

## Expected outcomes, written before implementation

Default amounts. These figures are written from the scenario, not from the journal constructors, and the tests assert them.

### 1 · Cash deposit and withdrawal (£1,000 in, £200 out)

| Step | Customer's bank GL | Customer subledger and custody | Evidence and open items |
| --- | --- | --- | --- |
| Opening | Teller cash £0 · Customer deposits £0 | Customer holds £1,000 in notes · Customer's account £0 · Teller 01 register £0 | None |
| Open account | No posting | Unchanged | Account record created |
| Accept cash | Dr teller cash £1,000 (£0 → £1,000) · Cr customer deposits £1,000 (£0 → £1,000) | Customer's account £1,000 · register £1,000 · notes in hand £0 | Counter receipt D01. Owed to Customer £1,000 |
| Reconcile deposit | No posting | Unchanged | D01 matches Customer's account. A count of £980 opens a £20 shortage while Customer's account stays £1,000. A credit to Beneficiary fails the match even with a full count |
| Withdraw cash | Dr customer deposits £200 (£1,000 → £800) · Cr teller cash £200 (£1,000 → £800) | Customer's account £800 · register £800 · notes in hand £200 | Withdrawal voucher W01. Profit £0 throughout |

### 2 · Same-bank payment (£100)

Opening: Customer £1,000, Beneficiary £0, customer deposits £1,000. Booking: Dr customer deposits £100 for Customer (£1,000 → £900) and Cr customer deposits £100 for Beneficiary (£900 → £1,000). Closing: Customer £900, Beneficiary £100, aggregate deposits £1,000, reserves unchanged.

### 3 · UK Faster Payments (£100 out, £50 back)

| Step | Customer's bank | Beneficiary's bank | Bank of England |
| --- | --- | --- | --- |
| Opening | Reserves £500 · deposits £900 (Customer) | Reserves £200 · deposits £0 | Reserve accounts £500 and £200 |
| Send £100 | Dr deposits £100 (£900 → £800) · Cr FPS clearing payable £100 | Dr FPS clearing receivable £100 · Cr deposits £100 (Beneficiary £100) | No posting |
| Receive £50 | Dr FPS clearing receivable £50 · Cr deposits £50 (Customer £850) | Dr deposits £50 (Beneficiary £50) · Cr FPS clearing payable £50 | No posting |
| Cycle closes | No posting. Net: Customer's bank owes £50 | No posting. Net: owed £50 | No posting |
| Settle in RTGS | Dr clearing payable £100 · Cr clearing receivable £50 · Cr reserves £50 (£500 → £450) | Dr clearing payable £50 · Dr reserves £50 (£200 → £250) · Cr clearing receivable £100 | Dr Customer's bank £50 (£500 → £450) · Cr Beneficiary's bank £50 (£200 → £250) |

Evidence: customer credit rests on the receiving bank accepting each payment, clearing on the scheme's cycle record and net position report, settlement on the RTGS posting.

### 4 · International GBP to USD payment (£1,000 → $1,200)

| Step | Sending bank (UK) | US correspondent |
| --- | --- | --- |
| Opening | Reserves £2,000 · USD Nostro $3,000 (£2,400) · deposits £2,000 (Customer) · capital £2,400 | Federal Reserve balance $3,000 · Vostro $3,000 · Beneficiary $0 |
| Debit customer, book FX | Dr deposits £1,000 (£2,000 → £1,000) · Cr USD payments payable $1,200 booked £960 · Cr FX income £40 | No posting |
| Send pacs.008 | No posting. Payable $1,200 open | No posting. Instruction received |
| Correspondent debits the Vostro | Dr USD payments payable $1,200 · Cr Nostro $1,200 ($3,000 → $1,800) | Dr Vostro $1,200 ($3,000 → $1,800) · Cr incoming payments awaiting credit $1,200 |
| Credit beneficiary | No posting | Dr incoming payments awaiting credit $1,200 · Cr USD deposits $1,200 (Beneficiary $1,200) |
| Treasury restores the Nostro | Dr Nostro $1,200 booked £960 ($1,800 → $3,000) · Cr reserves £960 (£2,000 → £1,040) | Dr Federal Reserve balance $1,200 ($3,000 → $4,200) · Cr Vostro $1,200 ($1,800 → $3,000) |
| Reconcile the statement | No posting. camt.053 shows P-205 debit $1,200 and FX-311 credit $1,200. Statement $3,000 equals the Nostro | No posting |

Nostro and Vostro agree at every step, because the sending bank posts only on the correspondent's notification. Closing profit £40.

Statement samples: both entries missing, or the P-205 debit reported as P-250. Both leave the statement closing at $3,000, equal to the Nostro, and both fail item matching.

### 5 · Missing confirmation on the same payment

After the debit and pacs.008, no debit notification, rejection or credit confirmation arrives. The books show Customer £1,000, payable $1,200, Nostro $3,000, Vostro $3,000, Beneficiary $0. Retry and refund are refused until a pacs.002 rejection of attempt 1, or the correspondent's confirmation that it cancelled the payment, is on file. A cancellation request on its own allows neither.

| Investigation finds | Postings | Closing |
| --- | --- | --- |
| Late confirmation | Same settlement postings as chapter 4, beneficiary credited in the same release | Customer £1,000 · payable $0 · Nostro $1,800 · Beneficiary $1,200 · attempt 1 |
| Rejection, then refund | Dr payable $1,200 (£960) · Dr FX income £40 · Cr deposits £1,000 | Customer £2,000 · payable $0 · FX income £0 · Nostro $3,000 · Beneficiary $0 |
| Rejection, then retry | Attempt 2 under P-205 with no new customer debit, then the settlement postings | Customer £1,000 · Nostro $1,800 · Beneficiary $1,200 · attempt 2 |
| Cancellation request, then refund | camt.056 for P-205, reason CUST, with no posting. The correspondent had not debited the Vostro, so it cancels and answers camt.029 CNCL, with no posting. Then Dr payable $1,200 (£960) · Dr FX income £40 · Cr deposits £1,000 | Customer £2,000 · payable $0 · FX income £0 · Nostro $3,000 · Vostro $3,000 · Beneficiary $0 · attempt 1 |
| Cancellation request, too late | camt.056 for P-205 with no posting. The correspondent had already paid, so the settlement postings of chapter 4 follow. It answers camt.029 PDCR and asks Beneficiary for authority to debit the account, with no posting | Customer £1,000 · payable $0 · Nostro $1,800 · Vostro $1,800 · Beneficiary $1,200 · attempt 1 · cancellation request still open |

A camt.029 CNCL is accepted only when a request for the same payment is on file. A request is refused once the payment has been rejected, cancelled or refunded, and a second request for the same payment is refused. After the request and before the answer, a refund and a resend are still refused. In the too-late case the payment case can close on the debit notification and the credit confirmation, while the cancellation request stays open on its own. Money would come back only as a pacs.004 return with Beneficiary's consent, which the page describes and the lab does not simulate. Once a payment will never settle, the evidence table says so: after a rejection or a cancellation the Beneficiary credit row reads None, and the statement row records that no debit is expected.

Statement samples after settlement: P-205 reported as P-250, or P-205 reported at $1,250 with an unrelated $50 credit. Both leave the statement closing at $1,800, equal to the Nostro, and both fail item matching. The payment case can still close on the debit notification and the credit confirmation. Each failed entry stays open as its own reconciling item until the correspondent explains or corrects it.

See also the [claim register](research.md), the [counter cash deposit walkthrough](cash-deposit-platform.md) and the [release checkpoint](checkpoint.md).
