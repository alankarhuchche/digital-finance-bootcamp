# Whole-site delivery

This is the working record for the 25 November 2026 review of the 25 learning topics, Glossary, homepage, About and Contact. The baseline is `93f293d`. Work is on `feat/site-reference-improvements`. Update this record when a change has been tested so the next session can continue from Git.

| Order | Deliverable | Reader check | Status |
| --- | --- | --- | --- |
| 1 | Correct the five teaching points, including repeated claims in shared visuals and quizzes. Repair the case-study layout. | Faster Payments, CBPR+, delivery versus payment, compliance cost and the dated Mango ruling agree with linked original sources. Case dates fit at 375 and 390 pixels. | Verified |
| 2 | Connect topic search, glossary entries, section links and all four homepage route-map scenarios. Fix shared menu accessibility and progress counting. | Search for CLS, CHAPS or nostro and reach the explanation in two actions. An entry opens directly in a new tab. Progress tops out at 25 of 25. | Verified |
| 3 | Add a worked delivery-versus-payment case to Settlement & infrastructure and link it from related topics. | A reader can decide what to do while cash is pending, when a reply goes missing and when both final records arrive. | Verified |
| 4 | Check the whole catalogue, mobile layouts, keyboard navigation, legacy links and existing tests. | Verification results and the release state are recorded here. | Browser and frontend checks passed. Release pending. |

## Checkpoints

- Corrected the five findings and repeated claims in the glossary, rail explorer, finality visual and topic chat context. Case-study disclosures now use native HTML and allow their date to wrap. All 60 existing frontend tests passed and the production build succeeded.

- Added glossary search and 98 addressable terms, a small heading index built from the topic files, a specific next read for each of the 25 learning topics, and an onward link for every route scenario. The catalogue tests validate each glossary reference and next-read target, acronym and spelling searches, and progress from older visits. All 63 tests passed.

- Added the illustrative BOND-104 case and its three desk decisions. Tokenization and Failure modes link to the case. The settlement page also distinguishes T+0 from real-time settlement and gives a worked £100m/£80m netting example. Production build and 63 tests passed.

- The browser pass found one more inline term without a glossary destination. Added payment versus payment (PvP), bringing the total to 99. Checked the release metadata on all six substantively revised topics and removed the remaining BUIDL bond example from the shared rail explorer.
- Browser checks on the production build covered the 25 learning topics, Glossary, Home, About and Contact at widths of 375, 390 and 1,440 pixels. All 87 page and viewport combinations fit. The 19 case cards per viewport fit, and Chromium reported no uncaught page errors.
- Exercised the CLS, CHAPS and nostro searches, glossary filters and backlinks, deep links opened in a fresh tab, all four route-map destinations, legacy topic URLs, the three BOND-104 decisions and retry, older saved progress, and keyboard menu open, close and focus restoration. All 64 frontend tests passed. Retain these checks when editing the shared navigation.

## Later editorial work

The audit also identified older case studies with named but unlinked sources, uneven review dates, and generic link previews. Review changing claims against their original publications as each topic comes up for revision. Topic-specific social previews can follow as a separate change to the site's HTML responses.

## Resume

Open this file, check `git status` and `git log --oneline`, then resume from the first unfinished row. Frontend checks run from `frontend/` with `npm test` and `npm run build`. From the repository root, run `python scripts/check_reader_journeys.py` with Python Playwright and Chromium installed. Supply `--chromium /path/to/chromium` to use a separate executable.
