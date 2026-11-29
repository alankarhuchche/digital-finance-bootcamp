import { CLS_SOURCE, HELVETIA_SOURCE } from '../paymentsFacts.ts';
import type { ModuleContent } from '../types';

const content: ModuleContent = {
  id: 'settlement',
  number: '13',
  title: 'Settlement & infrastructure',
  summary: 'How banks link the two legs of a trade, fund settlement and check the final records.',
  ready: true,
  blocks: [
    {
      kind: 'text',
      body: "The payments topic listed finality as one of the five friction points in today’s payment rails. The blockchain topic flagged that many blockchains have probabilistic, not instant, finality. This topic is where those two threads meet, in the genuinely hard problem of settling a trade’s two legs (the asset, and the cash paying for it) at the same instant.",
    },
    {
      kind: 'text',
      heading: 'T+1 and why it matters',
      body: "In May 2024, US equities moved from T+2 to T+1 settlement, the biggest settlement acceleration in decades. This matters for three reasons. First, it cuts counterparty exposure by roughly half, because the window during which one side could default shrank from two business days to one. Second, it frees up billions in margin requirements, because the collateral that brokers and clearing members must post against unsettled trades drops in proportion to settlement duration. Third, it compresses the window for FX settlement. Non-US investors buying American stocks now have less time to convert their home currency to dollars before settlement, which has created real operational strain for Asian and European market participants. But T+1 is still not instant. Crypto settles in minutes, and the gap between T+1 and T+0 (real-time gross settlement) is exactly where tokenized securities and atomic settlement fit. The question is not whether settlement will continue to accelerate, but whether the next step is T+0 on existing rails or a move to an entirely different ledger-based architecture.",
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
      body: "Gross settlement (RTGS) settles each transaction individually in real time. It is the safest approach, since once a payment is processed it is final and irrevocable, but it is also capital-intensive, because you need full liquidity for every single payment at the moment it is made. Netting takes the opposite approach. It aggregates many transactions between participants and settles only the net difference. If Bank A owes Bank B $100M and Bank B owes Bank A $80M, netting settles a single $20M transfer instead of two gross payments. This is far more capital-efficient but introduces delay and counterparty risk during the netting window. Until final settlement, every participant is exposed to every other participant defaulting. Most wholesale systems use a hybrid: netting during the day, with final gross settlement at end-of-day or at specific cutoff times. Fedwire in the US is pure RTGS, while the CHIPS system nets throughout the day and settles gross at close. Crypto generally settles gross, with every transaction individually final on-chain, which is one reason DeFi is so capital-hungry. There is no netting layer to reduce the liquidity each participant must hold.",
    },
    {
      kind: 'flow',
      heading: 'The fix: atomic settlement',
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
      heading: 'A bond ready for delivery',
      data: {
        title: "A bond trade across two records",
        dateRange: "Illustrative trade",
        whatHappened: "A seller can deliver a bond on a securities platform. The buyer pays in central bank money through a linked cash system. The settlement arrangement makes final delivery conditional on payment. A reservation tells operations that funds are set aside. The cash system still has to confirm the final transfer.",
        whyItMatters: "Operations needs both final records under the same trade reference, including the cash amount, currency and bond quantity. An accepted instruction alone cannot show that the seller has been paid.",
        source: 'BIS Project Helvetia, phase I (design reference)',
        sourceUrl: HELVETIA_SOURCE,
        verifiedAsOf: 'Design reference published December 2020',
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
              'To reduce counterparty exposure by roughly half and free up billions in margin requirements, though it also compressed the FX settlement window for non-US investors',
              'To comply with European MiFID II regulations requiring same-day settlement',
              'To eliminate the need for central counterparties in equity markets',
            ],
            correctIndex: 1,
            explanation: 'T+1 cuts counterparty exposure roughly in half and frees up margin capital, but it also compresses the time non-US investors have to convert currency before settlement.',
          },
          {
            question: 'What is the key difference between netting and gross settlement?',
            options: [
              'Netting is used only for crypto while gross settlement is used only for fiat',
              'Gross settlement processes each transaction individually in real time (safe but capital-intensive), while netting aggregates transactions and settles only the net difference (capital-efficient but introduces delay and counterparty risk)',
              'Netting is faster because it uses blockchain technology',
              'Gross settlement requires a central counterparty while netting does not',
            ],
            correctIndex: 1,
            explanation: 'Gross settlement (RTGS) is safe but requires full liquidity for each payment. Netting is capital-efficient but introduces counterparty risk during the netting window.',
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
