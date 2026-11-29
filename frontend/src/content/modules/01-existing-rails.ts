import { CLS_SOURCE, FPS_SETTLEMENT, FPS_SOURCE } from '../paymentsFacts.ts';
import type { ModuleContent } from '../types';

const content: ModuleContent = {
  id: 'existing-rails',
  number: '01',
  title: 'The existing rails',
  summary: 'SWIFT, RTGS, correspondent banking \u2014 the baseline this is all responding to.',
  ready: true,
  updatedAt: '2026-11-28',
  changeType: 'updated',
  changeSummary: 'Updated UK settlement timings, correspondent account postings and the Swift ISO 20022 migration.',
  blocks: [
    {
      kind: 'text',
      heading: 'Why start here',
      body: 'Almost everything in digital finance gets pitched as solving a problem with today\u2019s payment rails. That pitch only makes sense if you know what today\u2019s rails actually do \u2014 and where they\u2019re genuinely slow, costly, or fragile. This topic is the \u201Cbefore\u201D picture, the baseline everything else in this guide responds to. Consider the scale: SWIFT processes roughly 45 million messages per day. The average cost of sending a cross-border remittance is still around 6% of the transaction value, according to the World Bank. Understanding why that cost persists \u2014 despite decades of technology investment \u2014 is the starting point for evaluating every alternative that follows.',
    },
    {
      kind: 'flow',
      heading: 'How a cross-border payment moves today',
      data: {
        viewBox: '0 0 320 200',
        boxes: [
          { id: 'payer', x: 10, y: 10, w: 130, h: 44, caption: 'PAYER\u2019S BANK', value: 'Sends instruction' },
          { id: 'benef', x: 180, y: 10, w: 130, h: 44, caption: 'BENEFICIARY\u2019S BANK', value: 'Credits account' },
          { id: 'swift', x: 95, y: 95, w: 130, h: 44, caption: 'SWIFT MESSAGE', value: 'Via correspondents', valueColor: '#7AA7D9' },
        ],
        paths: [
          { d: 'M75,54 L75,117 L160,117', animated: true, dotColor: '#E8A33D' },
          { d: 'M245,54 L245,117 L225,117' },
        ],
        caption: "Bank A sends the instruction and debits its customer. In this example Bank A holds an account with correspondent Bank B. Bank B debits that account to fund the onward payment. Bank A calls the account its nostro. Bank B records it as a vostro. Each bank reconciles its own postings.",
      },
    },
    {
      kind: 'text',
      anchor: 'nostro-vostro',
      heading: 'Nostro/vostro: how correspondent banking actually works',
      body: 'A nostro account is "our account at your bank." A vostro is "your account at our bank." They are the same account viewed from two sides. If Bank A holds an account at Bank B denominated in Bank B\u2019s currency, Bank A calls it a nostro and Bank B calls it a vostro. Banks must pre-fund these accounts in each currency they want to transact in, which ties up liquidity. A large global bank might maintain hundreds of nostro accounts across dozens of currencies. This is why correspondent banking is expensive. It is not just the per-transaction fees, it is the cost of capital sitting idle in pre-funded accounts around the world. Every dollar locked in a nostro account is a dollar that cannot be deployed elsewhere. This trapped-liquidity problem is a recurring theme, and it is what on-demand liquidity proposals (the DeFi topic) and PvP settlement mechanisms (the Tokenization topic) are trying to solve.',
    },
    {
      kind: 'matrix',
      anchor: 'uk-payment-rails',
      heading: 'Comparing the major rail types',
      data: {
        columns: ['Typical speed', 'Operating hours', 'Cross-border?', 'Settlement finality'],
        items: [
          { id: 'swift', label: 'SWIFT / correspondent', color: '#7AA7D9', values: ['1\u20133 business days', 'Bank hours, cut-offs apply', 'Yes \u2014 core use case', 'Final, but multi-hop'] },
          { id: 'rtgs', label: 'CHAPS', color: '#5FB3A3', values: ['Real time on settlement', 'UK business days, subject to cut-offs', 'Sterling payments through CHAPS participants', 'Each payment settles gross in central bank money'] },
          { id: 'card', label: 'Card networks', color: '#E8A33D', values: ['Seconds (auth), T+1\u20132 (settle)', '24/7 authorization', 'Yes, with FX markup', 'Auth fast, settlement delayed'] },
          { id: 'bacs', label: 'Bacs', color: '#C792E8', values: ['Three-working-day processing cycle', 'Working days', 'UK account payments', 'Deferred net settlement in RTGS'] },
          { id: 'fps', label: 'UK Faster Payments', color: '#E0726B', values: ['Usually seconds to the payee', '24/7 for customers', 'UK account payments', FPS_SETTLEMENT] },
        ],
      },
    },
    {
      kind: 'text',
      body: `<p>Faster Payments credits the payee near real time, including at weekends. ${FPS_SETTLEMENT} CHAPS settles each payment individually. <a href="${FPS_SOURCE}" target="_blank" rel="noopener">Bank of England settlement models</a></p>`,
    },
    {
      kind: 'text',
      heading: 'What changed in the ISO 20022 migration',
      body: `<p>On 22 November 2025, Swift ended MT and ISO 20022 coexistence for cross-border payment instructions between financial institutions. Other message families have their own timelines. Swift offers contingency conversion for certain payment instructions.</p>
<p>A pacs.008 carries structured debtor, creditor and payment information. A bank can validate those fields and match its records more reliably when the originating bank supplies good data. The messaging standard does not set the settlement date.</p>
<p><a href="https://www.swift.com/standards/iso-20022/iso-20022-faqs/mt-iso-20022-conversion" target="_blank" rel="noopener">Swift’s migration and contingency guidance</a></p>`,
    },
    {
      kind: 'text',
      heading: 'CLS and FX settlement risk',
      body: `<p>A bank sells sterling for dollars. If it pays away sterling before receiving dollars, it has the full principal at risk. For eligible trades, CLS links the two currency legs through payment versus payment. Net funding reduces how much cash participants need to provide.</p>
<p><a data-topic="settlement" href="/topic/settlement#cls-and-fx-settlement">Follow the two currency legs in Settlement</a> · <a href="${CLS_SOURCE}" target="_blank" rel="noopener">CLSSettlement</a></p>`,
    },
    {
      kind: 'text',
      heading: 'The friction points worth remembering',
      body: 'Five things to keep in your head as you go through later topics, because almost every "why bother" question comes back to one of these: <b>speed</b> (multi-day settlement for cross-border), <b>cost</b> (multiple correspondent fees plus FX spread), <b>operating hours</b> (cut-off times, weekends, holidays), <b>reconciliation</b> (every bank in the chain keeps its own ledger, reconciled after the fact), and <b>finality</b> (a payment can be "sent" without being truly final for some time). The reconciliation point deserves extra attention: each bank in the chain maintains its own ledger with its own account numbers, transaction references, and cut-off times. There is no single "golden record." After settlement, banks reconcile by matching their records against each other, often with a day\u2019s lag, and discrepancies require manual investigation. A single mismatched reference or truncated beneficiary name can leave a payment in a "pending investigation" queue for days. This is the core problem that shared-ledger proposals (the DLT basics and Tokenization topics) claim to solve \u2014 if all parties read from the same ledger, reconciliation becomes redundant. Whether that\u2019s realistic at scale is a different question.',
    },
    {
      kind: 'case',
      heading: 'SWIFT gpi: patching the pipes',
      data: {
        title: 'SWIFT gpi: patching the existing pipes',
        dateRange: '2017\u2013present',
        whatHappened: 'SWIFT launched Global Payments Innovation (gpi) to address speed and transparency complaints without replacing correspondent banking itself. gpi introduced a unique end-to-end transaction reference (UETR) that tracks a payment across all correspondent hops in real time, plus a rule requiring gpi banks to credit beneficiary accounts within the same business day. By 2024, over 4,000 banks had adopted gpi, and SWIFT reported that 50% of gpi payments are credited within 30 minutes, with 40% in under 5 minutes.',
        whyItMatters: 'gpi shows how much improvement is possible within the existing infrastructure \u2014 no DLT, no new money form, just better tracking and service-level commitments. It also illustrates the incumbency advantage: SWIFT\u2019s 11,000+ member network is extraordinarily hard to replicate. The question for the Tokenization and DeFi topics is whether DLT-based alternatives can offer something gpi fundamentally cannot, or whether gpi\u2019s incremental approach is enough.',
        source: 'SWIFT gpi',
        sourceUrl: 'https://www.swift.com/our-solutions/swift-gpi',
        verifiedAsOf: 'Q4 2024',
      },
    },
    {
      kind: 'text',
      body: 'These are the rails everything currently runs on. The next topic asks what forms of money people are proposing to run on new rails, and how they compare to what you already use.',
    },
    {
      kind: 'quiz',
      heading: 'Knowledge check',
      data: {
        questions: [
          {
            question: 'What is a nostro account?',
            options: ['An account a bank holds at another bank', 'A central bank reserve account', 'A customer savings account', 'A clearing house margin account'],
            correctIndex: 0,
            explanation: 'A nostro account is \u201Cour account at your bank\u201D \u2014 an account one bank maintains at another for settling transactions in that currency.',
          },
          {
            question: 'What problem does CLS solve in FX markets?',
            options: ['Credit risk between counterparties', 'Settlement risk where one currency leg settles before the other', 'Interest rate risk on open positions', 'Liquidity risk in illiquid currency pairs'],
            correctIndex: 1,
            explanation: 'CLS eliminates Herstatt risk by settling both legs of an FX transaction simultaneously using payment-versus-payment.',
          },
          {
            question: 'What is the key change ISO 20022 brings to payment messaging?',
            options: ['Encrypted messaging for privacy', 'Structured, data-rich messages replacing free-text formats', 'Real-time settlement instead of batch processing', 'Decentralized message routing without SWIFT'],
            correctIndex: 1,
            explanation: 'ISO 20022 replaces older free-text MT formats with structured MX messages, enabling better straight-through processing and richer data for compliance screening.',
          },
        ],
      },
    },
  ],
};

export default content;
