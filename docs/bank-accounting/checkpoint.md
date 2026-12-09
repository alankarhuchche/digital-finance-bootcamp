# Bank accounting lab · release checkpoint

Verified 9 December 2026 against the accounting follow-up to bootcamp main at f84bf03. The implemented topic is `/topic/bank-accounting`. The homepage and topic search both lead to it. A chapter can open directly, for example `/topic/bank-accounting?chapter=exceptions`. All ten chapters run locally in the browser. The lab uses the shared topic layout. Advancing a step highlights the route and account records. The Faster Payments example uses a two-participant window to illustrate clearing receivables and payables, gross customer postings and net reserve settlement. The USD payment shows the remittance payable before Nostro settlement. The scope of this checkpoint is maintainer review. Independent Finance and assistive-technology review remain open.

## What to review

1. Open the first deposit. At **Accept cash**, inspect the journal, then select Customer deposits in the T-account. Open Reconciliation, enter 980 as the physical count, and try the wrong-customer sample. Change the amount to £732.17. Maya finishes with £267.83 in hand and £732.17 on deposit. The bank earns £0.
2. In **Between banks**, compare the books after clearing and after settlement. The £100 payable disappears only when reserves move. The central bank records both reserve balances as liabilities.
3. In **Treasury & FX**, switch from the standard to the preferential customer quote. On £1,000 the first makes £40 and the second loses £40. Both trades clear the dollar exposure when covered.
4. In **Failures & reconciliation**, replay the timeout under each investigated outcome. Then switch the statement sample to **Swapped amounts**. Two incorrect entries can still give the expected £100 close.
5. In **Digital money**, compare the final bank-issued token holding with the external coin after issuance. Change the selected book to see which entity owes redemption.

## Verification results

| Check | Result |
| --- | --- |
| Production frontend build | TypeScript and Vite passed. The accounting code loads on the topic route. |
| Frontend regression suite | 87 passed, zero failed, zero skipped. Includes 23 accounting tests. |
| Independent expected values | Hand-specified outcomes in [design.md](design.md) and numeric assertions in the accounting tests. Replay, journal constructors and diagrams do not calculate the expected test numbers. |
| Fault injection | Wrong beneficiary, wrong amount or class, unbalanced journal, wrong legal entity, duplicate or missing event, false settlement proof, unsafe refund, second debit or finalisation, duplicate mirror and mismatched statement entries rejected. |
| Browser exercise | Chromium 142.0.7444.175. All 180 combinations of default story step and inspection tab rendered. The movement diagram was visible alongside each view. All three recovery outcomes and both FX quotes were exercised. |
| Responsive interaction | Desktop 1365px, tablet 768px and phones at 390px, 375px and 320px. Scope included chapter selection, timeline, comparison controls, T-accounts, keyboard quiz, input errors, reset and page overflow. |
| Accessibility and offline use | axe-core 4.11.0 reported zero automated WCAG A/AA findings in three representative opening scenes and the handover reconciliation view. Reduced-motion CSS, keyboard focus, labelled controls, semantic tables, and the self-contained HTML opened from disk were checked. |
| Integration and visuals | Homepage entry and return, topic metadata, section index and optional progress action remain available. Desktop and mobile layouts were inspected. Browser checks reported zero uncaught errors. |

The accounting scenarios were reviewed against the [source register](research.md). These checks are author verification. Human Finance review, assistive-technology user testing, and Safari or Firefox testing remain open.

## Decisions and corrections from review

* The first deposit ends in Teller 01’s drawer. A distinct internal handover in chapter 2 moves £200 into the vault, leaving cash of £800 and £200 respectively. The physical count is a separate learner input. A wrong-customer extract can fail even when the count agrees. See the [platform research and worked control examples](cash-deposit-platform.md).
* A receipt now validates the beneficiary and face value separately from the agreement between deposits and their control account. A balanced credit to the wrong customer fails.
* The timeout separates the simulated books from what an operator can know. A retry needs proof tied to the original attempt and a new attempt number. Editing a chapter rewinds the simulation.
* An evidence-only step can expose the most recent posting. Readers can compare balances with either the previous step or the chapter opening.
* The mobile timeline uses a labelled selector. The cash language accommodates both notes and coins when someone enters an amount in pence.
* The models use fixed, approved two-decimal GBP/USD examples with GBP reporting. The bank data is fictional. Fees, tax, full IFRS 9 impairment and yield measurement, changing valuation dates, production multilateral settlement, and bank-specific release rules sit outside these exercises.

## Resume development

| Repository location | Responsibility |
| --- | --- |
| `frontend/src/accounting/model.ts`, `contracts.ts`, `engine.ts`, `cash-controls.ts` | Chart, currencies, evidence and transition contracts, exact postings, replay, matching and reports |
| `frontend/src/accounting/foundations.ts`, `payments.ts`, `markets.ts`, `ledgers.ts` | Opening books, transaction instructions, journals, narrative, comprehension questions and evidence |
| `frontend/src/accounting/course.ts`, `outline.ts`, `sources.ts` | Scenario registration, searchable chapter headings and primary references |
| `frontend/src/accounting/lab.ts`, `views.ts`, `art.ts`, `lab.css` | Reader controls, five synchronised views and responsive diagrams |
| `frontend/tests/accounting/` | Cash oracle, worked outcomes, deliberate errors and browser exercise |
| `frontend/scripts/build-accounting-preview.mjs` | Make a single HTML file for review without a server |
| `docs/bank-accounting/` | Research, design decisions, expected outcomes and this checkpoint |

From `frontend/`, run `npm ci`, `npm test` and `npm run build`. For local use run `npm run dev` and open `/topic/bank-accounting`. To export the page, run `node scripts/build-accounting-preview.mjs /your/output/bank-accounting-lab.html`. The output directory must already exist.

For the optional browser checks, install Python Playwright and its Chromium browser, then run `python tests/accounting/browser_qa.py`. Pass `--chromium` for a local Chrome executable, `--offline` for the generated HTML, `--axe` for a local axe-core script or `--screens` for screenshots.

For a new transaction, first specify the external evidence, expected beneficiary, opening and closing positions, and what should happen on failure. Add the scenario to the course with its expected reference sequence, then exercise the same reducer and five views. Keep bank-specific accounting policies explicitly identified and approved by their owners.
