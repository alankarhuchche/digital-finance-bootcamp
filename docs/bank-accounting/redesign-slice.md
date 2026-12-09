# Bank accounting lab · deposit-workspace slice (10 December 2026)

Scope: the first milestone the brief asks for, "make the deposit and withdrawal work well before extending the design". It builds on the lab on `main` (`025c0e3`). It does not redesign the other chapters.

## Three weaknesses found on the live lab

1. **A posting did not show its entity or its own balances.** After the first deposit the journal read `Account | Class | Debit | Credit | Before step | After step`. Entity appeared only in the table heading, and the balances were step-level totals rather than each posting's opening and resulting balance. The brief asks for entity, account, debit, credit, opening and resulting balance on every posting.
2. **The most recent posting was hidden.** Once the reader moved past the posting step, the posting sat inside a closed "Most recent posting · Accept cash" disclosure, and its balances were blank. The brief asks for the deposit's postings to be found without hunting for a tab.
3. **A short count read as a sentence, not an exception.** A £20 shortfall at the teller drawer showed "£20 short." and nothing about whether it was resolved or what happened to the booked balances.

Not fixed in this slice, and recorded for the next pass:

- **Role names.** The bank that takes a cash deposit is labelled "Sending bank", both in the journal heading and in the account names (for example "Reserve account of Sending bank"). For a deposit nothing is sent. The fix is a naming pass across all scenarios, so that headings and account names agree. It was not done here because changing one without the other would mix labels.
- **Narrow screens.** At 390 px the Opening and Resulting columns sit off the right edge of the journal and need a sideways scroll inside the table. The next step is one "opening → resulting" cell on phones, or a stacked card per posting.

## What changed

- `frontend/src/accounting/views.ts`: `journalRows()` returns one row per posting with its account, entity, side, amount, opening and resulting balance, computed from the same running balances the engine uses. The journal table now reads `Account | Entity | Debit | Credit | Opening balance | Resulting balance`. Account is the row header.
- `countResult()` states a shortfall or excess as an open exception, and says the booked balances stay as recorded until the difference is explained.
- `frontend/src/accounting/lab.ts`: the most recent posting is open by default and passes the balances before and after its own step. A reader who closes it keeps it closed.
- `frontend/tests/accounting/journal-rows.test.ts`: five new tests. Expected numbers were written by hand from the scenario:
  - £1,000 deposit: Dr teller cash and Cr customer deposits, each from £0 to £1,000
  - £732.17 partial deposit: pence exact on both postings
  - a repeated account in one journal carries its running balance (£0 → £100 → £60)
  - a £20 short count is an open exception, and the customer deposit stays at £1,000
  - the plain match and no-count results

## Verification

| Check | Result |
| --- | --- |
| Type-check (`tsc --noEmit`) | clean |
| Frontend tests (`npm test`) | 93 pass, 0 fail (88 existing, 5 new) |
| Browser, 1440 px | Journal columns, entity and balances checked after posting. £20 short shows the exception wording. |
| Browser, 390 px | No page overflow. The journal is a focusable, scrollable region directly under the transaction controls. The most recent posting opens by default. Opening and Resulting need a sideways scroll (see above). |
| Browser, keyboard and reduced motion | Not checked in this slice. The journal region is focusable. No motion was added. |

## Not done in this slice

- The rest of the brief: the research pass against IFRS, Bank of England, Pay.UK, BIS/CPMI and SWIFT sources. The existing `research.md` was not re-verified.
- The full information design the brief asks for (keeping the step controls directly above the books on every chapter). Only the deposit workspace was touched.
- Safari and Firefox testing, and assistive-technology testing.
