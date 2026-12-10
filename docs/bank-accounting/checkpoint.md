# Bank accounting lab · release checkpoint

Verified 10 December 2026. The rebuild was squash-merged to bootcamp main as 354880f. The practitioner-review corrections and the cancellation route below are on `fix/bank-accounting-practitioner-review`, branched from 354880f, and every check in the verification table was run again on them. The topic is `/topic/bank-accounting`. It has nine chapters: five core transactions, then four further topics. A chapter opens directly with `?chapter=exceptions` or `#chapter-exceptions`. The old ids `fundamentals` and `correspondent` open chapters 1 and 4, and the address is corrected to the new id. The design decisions and expected outcomes are in [design.md](design.md). The scope of this checkpoint is maintainer review, including the author’s own practitioner review. Independent Finance review and assistive-technology testing remain open.

## What to review

1. **Cash deposit and withdrawal.** At **Accept cash** the journal shows Dr teller cash £1,000 (£0 → £1,000) and Cr customer deposits £1,000 (£0 → £1,000). At **Reconcile deposit**, enter 980 as the drawer count. A £20 shortage opens while Customer’s account stays at £1,000. Choose **Example error · credited to Beneficiary** and the receipt check fails although the count agrees. Change the amount to £732.17. The withdrawal is £146.43 and the account closes at £585.74.
2. **UK Faster Payments.** At **Settle in RTGS** eight postings close both clearing pairs and move £50 of reserves: £500 → £450 at Customer’s bank and £200 → £250 at Beneficiary’s bank.
3. **International payment.** The FX income of £40 is booked with the customer debit. The correspondent debits the Vostro, credits Beneficiary, and Treasury restores the Nostro. Nostro and Vostro agree at every step. At **Reconcile the statement**, switch the sample to **Both entries missing**. The balance still agrees at $3,000 while item matching fails.
4. **Missing confirmation.** At **No reply by cut-off**, try a resend and a refund. Both are refused and nothing is sent. Then switch **What comes back after the cut-off** between a late confirmation, a rejection then a refund, a rejection then a corrected resend, a cancellation request then a refund, and a cancellation request that arrives too late. At **Request cancellation** a resend and a refund are still refused. In the too-late case Beneficiary was paid before the request was acted on, so the refund stays refused, the payment case can close and the request stays open. After the late confirmation, the **Overstated debit and an unrelated credit** sample balances to the Nostro and fails item matching. The payment case can close, and the break stays open on its own.
5. **Further topics.** Gross settlement, lending, treasury and FX, and digital money keep their journals under the new role names. The failure exercise that used the gross payment now uses the international payment.

## Verification results

| Check | Result |
| --- | --- |
| Production frontend build | `npm run build` passed: section index, TypeScript and Vite. The accounting code loads only on the topic route. |
| Frontend regression suite | `npm test`: 102 passed, zero failed. 38 of these are accounting tests. |
| Independent expected values | The expected outcomes in [design.md](design.md) are typed by hand into `tests/accounting/oracle.test.ts`. Every posting row of every chapter, variant and step is also checked against the engine’s balances in `journal-rows.test.ts`. |
| Fault injection | Wrong customer, beneficiary, amount, currency or legal entity. Unbalanced, duplicated, missing or reordered events. False, stale or missing settlement proof. A resend or refund before a rejection or a confirmed cancellation, including after a cancellation request alone. A cancellation answer with no request on file, with the wrong proof or after the payment settled, and a second request for the same payment. A second debit or finalisation. Statement samples whose totals agree while the items do not. All are rejected or reported. |
| Scripted browser checks | `tests/accounting/browser-check.mjs` in HeadlessChrome 148.0.7778.96. Against the dev server: 14 passed. Against the single-file export: 11 passed and 3 skipped, because the export keeps one address and has no site menu. The two page fixes made during this review were each reverted once to confirm their checks fail without them. Each cancellation rule was also broken once: eight rule changes each failed a unit test, and a refund allowed straight from silence failed two browser checks. |
| Manual browser checks | Desktop at 1440 px and phones at 390 px and 375 px. Every core chapter was stepped through, along with the count and statement samples, the decision table, the resend and refund buttons, both cancellation cases, keyboard focus order, and the settled state with animation removed. |
| Not checked | Safari, Firefox, screen readers and an automated axe-core scan. axe-core is not installed in this repository. |

The accounting scenarios were reviewed against the [claim register](research.md). These checks are author verification.

## Decisions and corrections from review

* Role names follow the chapter: Customer’s bank, Beneficiary’s bank, Sending bank (UK), US correspondent and Bank of England. Record keys such as `maya` and book keys such as `alder` are internal identifiers kept from the first version. Readers never see them.
* The vault handover and the redeposit are no longer steps. The handover journal is described in the chapter notes.
* A drawer count is a learner input held at the step where it was taken. A difference stays open at later steps and the GL is not adjusted.
* A statement sample changes no balances. It shows what the statement step would look like if the correspondent’s camt.053 had differed. The task card, Still open, the evidence table and the decision table read one shared check. An entry that fails it is never listed as matched.
* A statement break is a reconciling item of its own. Once the debit notification and the credit confirmation prove the payment, its case can close, and each failed statement entry stays open until the correspondent explains or corrects it. An earlier version blocked closing the case. The practitioner review below reversed that.
* A cancellation request (camt.056) posts nothing and allows nothing on its own. Only the correspondent’s answer does. A camt.029 CNCL, with the request on file, allows a refund or a corrected resend, as a rejection does. When the correspondent has already paid, the payment case closes on its own evidence and the request stays open beside it. Money would come back as a pacs.004 return with Beneficiary’s consent, which the page describes and the lab does not simulate.
* In the evidence table, an FX trade’s beneficiary-credit stage reads **Does not apply** rather than **Not yet**. A rejected or cancelled payment’s credit stage reads **None** for the same reason, and its statement stage records that no debit is expected.
* On phones, a chapter jump stops 60 px below the top so the site’s fixed menu button does not cover the heading.
* The models use fixed rates of $1.20 per £1 to the customer and $1.25 spot, with GBP reporting. The bank data is fictional. Fees, tax, IFRS 9 impairment, changing valuation dates, production multilateral settlement and bank-specific release rules sit outside these exercises.

## Practitioner review, 10 December 2026

Written by the lab’s author from the stance of a payments-operations and finance reviewer. Each design choice was tested against primary sources and supervisory guidance rather than against the lab’s own logic. It is not an independent review, and a qualified reviewer from outside the project should still check the postings.

| Design choice | Verdict | Evidence | Change |
| --- | --- | --- | --- |
| Posting the Nostro on the correspondent’s debit notification | Keep, labelled as design. The notes overstated how closely the two books agree. | camt.054 is optional and agreed bilaterally. Early Nostro/Vostro posting is a bank setting in Oracle Banking Payments. The Federal Reserve’s examination manual treats reconciling items between a bank’s nostro records and the correspondent’s statement as normal, to be dated and followed up (2320.3 and 2320.4). | The notes now say the two books are reconciled at each statement and that this example agrees at every step only because it posts on the notification. |
| Recognising the £40 FX margin when the trade is booked | Keep. | IAS 21.21 books the payable at spot on the transaction date. The register labels the classification as FX income as design, and the page labels the refund policy that reverses it. | None. |
| Blocking closure of the missing-confirmation case on a statement mismatch | Reverse. | The debit notification and the gpi credit confirmation prove the payment’s outcome. The Federal Reserve’s manual gives nostro reconciliation its own dated items, worked by people who neither post entries nor trade FX. | The case can close. The failed entry stays open as a reconciling item, the evidence table shows the failure, and the decision table says the break stays open on its own. |

The pass also corrected the cash chapter. Its shortage note said a bank may book an unexplained difference to a shortage account and that Customer’s balance stays the same whatever the investigation finds. The Federal Reserve’s cash questionnaire (2310.4) expects teller differences to be cleared daily, so the note now says the difference is booked when the drawer is balanced, and that Customer’s balance stands while the bank investigates. This lab still posts nothing, because its day ends before balancing.

Found, then added the same day: in the missing-confirmation chapter the rejection arrived without being asked for, and the chapter did not show what an operations desk does when Customer wants the money back while the payment is silent. It now has two more cases. In one, a cancellation request (camt.056) is answered by a camt.029 CNCL before settlement, then Customer is refunded. In the other, the request arrives after Beneficiary was paid, and the answer is PDCR. The messages are sourced to BNY’s ISO 20022 guides. Swift’s own pages on gpi Stop and Recall could not be read by the review tools, so the page does not describe that service.

The same pass rechecked the Faster Payments chapter against Pay.UK’s principles and the Bank of England’s description: three settlement cycles each banking day, the pre-funded account, and a sent payment that cannot be revoked or recalled. No change was needed.

## Resume development

| Repository location | Responsibility |
| --- | --- |
| `frontend/src/accounting/model.ts`, `contracts.ts`, `engine.ts`, `cash-controls.ts` | Chart, currencies, evidence and transition contracts, exact postings, replay, matching and reports |
| `frontend/src/accounting/foundations.ts`, `payments.ts`, `faster-payments.ts`, `international.ts`, `markets.ts`, `ledgers.ts` | Opening books, instructions, journals, narration, questions and evidence for each chapter |
| `frontend/src/accounting/course.ts`, `outline.ts`, `sources.ts` | Chapter order, variants, old-link aliases, searchable headings and primary references |
| `frontend/src/accounting/lab.ts`, `views.ts`, `art.ts`, `lab.css` | Workspace controls, journal and evidence views, diagrams and responsive layout |
| `frontend/tests/accounting/` | Hand-typed oracle, journal cross-check, worked outcomes, deliberate errors and the browser script |
| `frontend/scripts/build-accounting-preview.mjs` | Single HTML file for review without a server |
| `docs/bank-accounting/` | Claim register, design brief with expected outcomes, cash platform notes and this checkpoint |

From `frontend/`, run `npm ci`, `npm test` and `npm run build`. For local use run `npm run dev` and open `/topic/bank-accounting`.

For the browser checks, start the dev server and run `node tests/accounting/browser-check.mjs --url http://localhost:5173`. The script needs Node 22 or later and a local Chromium or Chrome. It finds one in a Playwright cache or a standard Chrome install, or takes `--chromium` or the `CHROMIUM` variable. Add `--screens <dir>` to save screenshots. Requests to `/api/` fail in a local run because the dev server forwards them to the site backend, which is not started. The script lists those failures and does not count them. Any other failed load counts. To check the export, run `node scripts/build-accounting-preview.mjs /your/output/bank-accounting-lab.html` (the directory must exist), then pass `--page file:///your/output/bank-accounting-lab.html`.

For a new transaction, first write down the external evidence, the expected beneficiary, the opening and closing positions, and what should happen on failure. Add those figures to the oracle test before the scenario exists. Then add the scenario to the course with its expected reference sequence. Keep bank-specific accounting policies identified as design and approved by their owners.
