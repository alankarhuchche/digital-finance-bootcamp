import { CLS_SOURCE, HELVETIA_SOURCE } from '../paymentsFacts.ts';
import type { ModuleContent } from '../types';

const content: ModuleContent = {
  id: 'settlement',
  number: '13',
  title: 'Settlement & infrastructure',
  summary: 'How banks link the two legs of a trade, fund settlement and check the final records.',
  ready: true,
  updatedAt: '2026-11-28',
  changeType: 'expanded',
  changeSummary: 'Work through a £100,000 bond trade, a missing cash confirmation and the final reconciliation. Includes a CLS foreign exchange example.',
  blocks: [
    {
      kind: 'text',
      body: "A buyer owes cash and a seller owes a bond. Either can lose the full value if they deliver first and the other side fails. The settlement arrangement determines when each obligation is discharged and which records prove it.",
    },
    {
      kind: 'text',
      heading: 'T+1 and why it matters',
      body: `<p>On 28 May 2024, the US shortened the standard settlement cycle for most broker-dealer securities trades from two business days to one. A Monday equity trade normally settles on Tuesday if both are business days. The shorter window gives counterparties less time to default and leaves overseas buyers less time to arrange dollars. The change in actual exposure and margin depends on the portfolio.</p>
<p>T+0 means settlement on the trade date. A system can still settle in batches on that date. <a href="https://www.dtcc.com/initiatives/accelerated-settlement/US-T1" target="_blank" rel="noopener">DTCC on the US move to T+1</a></p>`,
    },
    {
      kind: 'text',
      anchor: 'cls-and-fx-settlement',
      heading: 'CLS and FX settlement',
      body: `<p>A bank buys dollars with sterling. If it sends sterling first and the other bank fails, the full amount paid is at risk. Under <b>payment versus payment (PvP)</b>, CLS settles one currency leg only if the other settles. This removes that principal risk for transactions settled through CLS. Trades settled outside the service need their own arrangements.</p>
<p>CLS also nets members’ funding requirements. A member must still deliver the right currency by its funding deadline. <a href="${CLS_SOURCE}" target="_blank" rel="noopener">How CLSSettlement works</a></p>`,
    },
    {
      kind: 'flow',
      heading: 'Today: two legs, two systems',
      data: {
        viewBox: '0 0 320 150',
        boxes: [
          { id: 'sec', x: 10, y: 50, w: 130, h: 50, caption: 'SECURITY LEG', value: 'Settles on its registrar/ledger', valueColor: '#7AA7D9' },
          { id: 'cash', x: 180, y: 50, w: 130, h: 50, caption: 'CASH LEG', value: 'Settles via bank rails', valueColor: '#E8A33D' },
        ],
        paths: [],
        caption: "The securities register records ownership. The cash system records payment. If each side can settle independently, one party can pay or deliver the full principal before receiving what it is owed. A DvP mechanism links those final transfers.",
      },
    },
    {
      kind: 'text',
      heading: 'Netting vs gross settlement',
      body: `<p>Bank A owes Bank B £100 million. Bank B owes Bank A £80 million. Gross settlement records the two obligations separately. Under an agreed bilateral netting arrangement, A can settle a single net obligation of £20 million. That reduces the cash A and B need to exchange.</p>
<p>Timing is a separate choice. In real-time gross settlement, individual payments settle as they are processed. A deferred net system can settle at set intervals. Until final settlement, the rulebook, collateral and any prefunding determine who bears the outstanding risk.</p>`,
    },
    {
      kind: 'flow',
      heading: 'Atomic settlement on one ledger',
      data: {
        viewBox: '0 0 320 150',
        boxes: [
          { id: 'sec2', x: 10, y: 10, w: 130, h: 44, caption: 'SECURITY', value: 'Token' },
          { id: 'cash2', x: 180, y: 10, w: 130, h: 44, caption: 'CASH', value: 'Token', valueColor: '#E8A33D' },
          { id: 'atomic', x: 95, y: 95, w: 130, h: 44, caption: 'SINGLE TRANSACTION', value: 'Both or neither', valueColor: '#5FB3A3' },
        ],
        paths: [
          { d: 'M65,54 L65,117 L150,117', animated: true, dotColor: '#7AA7D9' },
          { d: 'M255,54 L255,117 L215,117', animated: true, dotColor: '#E8A33D' },
        ],
        caption: "Delivery-versus-payment (DvP) on a single shared ledger makes both legs part of one atomic transaction. If either leg would fail, the whole transaction reverts, so neither party is ever exposed to \"I paid but didn’t receive.\"",
      },
    },
    {
      kind: 'text',
      anchor: 'delivery-versus-payment',
      heading: 'Two ways to link delivery and payment',
      body: `<p>On one ledger, a single transaction can deliver a bond and transfer the cash together. Across two systems, delivery versus payment (DvP) needs a mechanism that makes final delivery conditional on final payment. Sending two instructions close together leaves the trade exposed if only one settles.</p>
<p>In Project Helvetia phase I, the BIS, the Swiss National Bank and SIX tested two designs. One used wholesale central bank digital currency on a DLT platform. The other linked the securities platform to the existing central bank payment system. These were proofs of concept. An operator implementing either design needs clear finality rules, funding arrangements and a way to resolve an uncertain outcome. <a href="${HELVETIA_SOURCE}" target="_blank" rel="noopener">BIS, Project Helvetia phase I</a></p>`,
    },
    {
      kind: 'text',
      heading: 'Central counterparties and why DeFi does not have them',
      body: "In traditional markets, a central counterparty (CCP) like LCH or CME Clearing stands between buyer and seller, guaranteeing the trade even if one side defaults. The CCP becomes the buyer to every seller and the seller to every buyer, concentrating and managing counterparty risk through margin requirements, default funds, and a \"waterfall\" of loss absorption layers: first the defaulter’s margin, then the defaulter’s contribution to the guarantee fund, then the CCP’s own capital, then non-defaulting members’ guarantee fund contributions. This structure has made CCPs systemically important, and they are now explicitly designated as such by regulators in most jurisdictions. DeFi has no CCPs. Instead, it uses overcollateralization (borrowers post 150% or more of the loan value as collateral) and automatic liquidation as substitutes. If collateral value falls below a threshold, smart contracts liquidate the position without waiting for a human decision. The tradeoff is stark. DeFi avoids CCP concentration risk, since there is no single institution whose failure would cascade across the system, but it requires much more capital locked up at all times and can cascade in a different way during sharp price drops. The March 2020 \"Black Thursday\" liquidation spiral on MakerDAO demonstrated this. As ETH crashed, liquidation auctions failed because network congestion prevented bidders from participating, and some vaults were liquidated for zero DAI. The system survived, but the failure mode was different from, not better than, what a CCP would have experienced.\n\nSettlement requires knowing who you're dealing with. The next topic covers the identity and compliance layer that sits underneath every regulated transaction in digital finance.",
    },
    {
      kind: 'case',
      anchor: 'bond-settlement',
      heading: 'Settle a £100,000 bond trade',
      data: {
        title: 'Trade BOND-104',
        dateRange: 'Worked example · illustrative records',
        whatHappened: 'The seller has reserved 100 bond units. The buyer owes £100,000 in central bank money through a linked payment system. Both instructions carry trade reference BOND-104. Your first message says the cash instruction was accepted. The cash system has yet to report a final posting.',
        whyItMatters: 'The two systems control final transfer under their settlement rules. Operations tracks the bond and cash separately and reconciles them to BOND-104. An accepted instruction, a reserved position and a final posting each support a different decision.',
        source: 'BIS Project Helvetia, phase I (design reference)',
        sourceUrl: HELVETIA_SOURCE,
        verifiedAsOf: '28 November 2026',
      },
    },
    {
      kind: 'quiz',
      anchor: 'bond-decisions',
      heading: 'What would you do on the settlement desk?',
      data: {
        questions: [
          {
            question: 'The 100 units are reserved. Cash shows “accepted”. What status do you record?',
            options: ['Both legs final', 'Bond reserved and cash pending', 'Cash rejected and bond available'],
            correctIndex: 1,
            explanation: 'Acceptance confirms receipt of the instruction. Keep the bond reservation under the arrangement’s rules and let the linked mechanism control final delivery.',
          },
          {
            question: 'The cash confirmation misses its deadline. What do you do next?',
            options: ['Send another £100,000 payment under a new reference', 'Release the bond and close the trade', 'Record the outcome as unknown and query both systems using BOND-104'],
            correctIndex: 2,
            explanation: 'A reply can go missing after a posting. Check the authoritative status of both legs under the original reference. Apply the rulebook’s recovery or expiry procedure. Escalate a one-sided final posting as an exception.',
          },
          {
            question: 'Both systems now report final settlement. What lets you close BOND-104?',
            options: ['Match the 100 units and change of owner to the final £100,000 payment and parties, then record completion once', 'Use whichever confirmation arrived first', 'Create another cash posting to match the second confirmation'],
            correctIndex: 0,
            explanation: 'Match the reference, parties, bond quantity, cash amount and currency on both final records. Keep the evidence together. A repeated confirmation must leave the accounting result unchanged.',
          },
        ],
      },
    },
    {
      kind: 'callout',
      heading: 'Where banks get this wrong',
      data: {
        tone: 'reality',
        body: "Before approving a settlement design, ask who can commit each leg, which record proves finality and who resolves a missing confirmation. A short settlement time gives operations little help if the two records disagree.",
      },
    },
    {
      kind: 'quiz',
      heading: 'Knowledge check',
      data: {
        questions: [
          {
            question: 'Why did the US move to T+1 settlement for equities in May 2024?',
            options: [
              'To allow high-frequency traders to execute more transactions per day',
              'To shorten the window of exposure on unsettled trades, while giving overseas investors less time to arrange dollars',
              'To comply with European MiFID II regulations requiring same-day settlement',
              'To eliminate the need for central counterparties in equity markets',
            ],
            correctIndex: 1,
            explanation: 'T+1 shortens the standard interval by one business day. The change in actual exposure or margin depends on the portfolio.',
          },
          {
            question: 'What is the key difference between netting and gross settlement?',
            options: [
              'Netting is used only for crypto while gross settlement is used only for fiat',
              'Gross settlement settles individual obligations. Net settlement offsets eligible obligations and settles the balance',
              'Netting is faster because it uses blockchain technology',
              'Gross settlement requires a central counterparty while netting does not',
            ],
            correctIndex: 1,
            explanation: 'Gross and net describe which obligations settle. The system’s timetable and risk controls determine when they become final and how much liquidity is needed.',
          },
          {
            question: 'Why does DeFi not use central counterparties (CCPs)?',
            options: [
              'CCPs are illegal in decentralized systems under current regulations',
              'DeFi protocols are too small to justify a CCP',
              'DeFi substitutes overcollateralization and automatic liquidation for CCP guarantees, avoiding CCP concentration risk but requiring much more capital and risking liquidation cascades during sharp price drops',
              'Smart contracts cannot perform the mathematical calculations required by CCPs',
            ],
            correctIndex: 2,
            explanation: 'DeFi uses overcollateralization and automatic liquidation instead of CCPs, trading CCP concentration risk for higher capital requirements and cascade risk during market drops, as seen in MakerDAO Black Thursday.',
          },
        ],
      },
    },
  ],
};

export default content;
