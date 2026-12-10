# Bank accounting lab · release checkpoint

Verified 10 December 2026 on `feat/bank-accounting-redesign`, branched from bootcamp main at 025c0e3. The topic is `/topic/bank-accounting`. It has nine chapters: five core transactions, then four further topics. A chapter opens directly with `?chapter=exceptions` or `#chapter-exceptions`. The old ids `fundamentals` and `correspondent` open chapters 1 and 4, and the address is corrected to the new id. The design decisions and expected outcomes are in [design.md](design.md). The scope of this checkpoint is maintainer review. Independent Finance review and assistive-technology testing remain open.

## What to review

1. **Cash deposit and withdrawal.** At **Accept cash** the journal shows Dr teller cash £1,000 (£0 → £1,000) and Cr customer deposits £1,000 (£0 → £1,000). At **Reconcile deposit**, enter 980 as the drawer count. A £20 shortage opens while Customer’s account stays at £1,000. Choose **Example error · credited to Beneficiary** and the receipt check fails although the count agrees. Change the amount to £732.17. The withdrawal is £146.43 and the account closes at £585.74.
2. **UK Faster Payments.** At **Settle in RTGS** eight postings close both clearing pairs and move £50 of reserves: £500 → £450 at Customer’s bank and £200 → £250 at Beneficiary’s bank.
3. **International payment.** The FX income of £40 is booked with the customer debit. The correspondent debits the Vostro, credits Beneficiary, and Treasury restores the Nostro. Nostro and Vostro agree at every step. At **Reconcile the statement**, switch the sample to **Both entries missing**. The balance still agrees at $3,000 while item matching fails.
4. **Missing confirmation.** At **No reply by cut-off**, try a resend and a refund. Both are refused and nothing is sent. Then switch **What comes back after the cut-off** between a late confirmation, a rejection then a refund, and a rejection then a corrected resend. After the late confirmation, the **Overstated debit and an unrelated credit** sample balances to the Nostro, fails item matching and blocks closing the case.
5. **Further topics.** Gross settlement, lending, treasury and FX, and digital money keep their journals under the new role names. The failure exercise that used the gross payment now uses the international payment.

## Verification results

| Check | Result |
| --- | --- |
| Production frontend build | `npm run build` passed: section index, TypeScript and Vite. The accounting code loads only on the topic route. |
| Frontend regression suite | `npm test`: 100 passed, zero failed. 36 of these are accounting tests. |
| Independent expected values | The expected outcomes in [design.md](design.md) are typed by hand into `tests/accounting/oracle.test.ts`. Every posting row of every chapter, variant and step is also checked against the engine’s balances in `journal-rows.test.ts`. |
| Fault injection | Wrong customer, beneficiary, amount, currency or legal entity. Unbalanced, duplicated, missing or reordered events. False, stale or missing settlement proof. A resend or refund before a rejection. A second debit or finalisation. Statement samples whose totals agree while the items do not. All are rejected or reported. |
| Scripted browser checks | `tests/accounting/browser-check.mjs` in HeadlessChrome 148.0.7778.96. Against the dev server: 13 passed. Against the single-file export: 10 passed and 3 skipped, because the export keeps one address and has no site menu. The two page fixes made during this review were each reverted once to confirm their checks fail without them. |
| Manual browser checks | Desktop at 1440 px and phones at 390 px and 375 px. Every core chapter was stepped through, along with the count and statement samples, the decision table, the resend and refund buttons, keyboard focus order, and the settled state with animation removed. |
| Not checked | Safari, Firefox, screen readers and an automated axe-core scan. axe-core is not installed in this repository. |

The accounting scenarios were reviewed against the [claim register](research.md). These checks are author verification.

## Decisions and corrections from review

* Role names follow the chapter: Customer’s bank, Beneficiary’s bank, Sending bank (UK), US correspondent and Bank of England. Record keys such as `maya` and book keys such as `alder` are internal identifiers kept from the first version. Readers never see them.
* The vault handover and the redeposit are no longer steps. The handover journal is described in the chapter notes.
* A drawer count is a learner input held at the step where it was taken. A difference stays open at later steps and the GL is not adjusted.
* A statement sample changes no balances. It shows what the statement step would look like if the correspondent’s camt.053 had differed. The task card, Still open, the evidence table and the decision table read one shared check. An entry that fails it is never listed as matched.
* Closing the missing-confirmation case is blocked while the payment’s statement entry fails item matching, even with a debit notification and a credit confirmation on file. This is the lab’s control design, not a scheme rule.
* In the evidence table, an FX trade’s beneficiary-credit stage reads **Does not apply** rather than **Not yet**.
* On phones, a chapter jump stops 60 px below the top so the site’s fixed menu button does not cover the heading.
* The models use fixed rates of $1.20 per £1 to the customer and $1.25 spot, with GBP reporting. The bank data is fictional. Fees, tax, IFRS 9 impairment, changing valuation dates, production multilateral settlement and bank-specific release rules sit outside these exercises.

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
