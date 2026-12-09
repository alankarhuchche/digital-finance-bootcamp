import type { ModuleMeta, ModuleContent } from './types';

import accountingTopic, { accountingMeta } from './modules/27-bank-accounting.ts';

export const MODULE_INDEX: ModuleMeta[] = [
  accountingMeta,
  { id: 'payments-fundamentals', number: '18', title: 'Payments fundamentals', summary: 'Card schemes, interchange, acquiring, and how money actually moves when you tap your phone.', ready: true, updatedAt: '2026-11-28', changeType: 'updated', changeSummary: 'Worked UK example covering customer receipt and interbank settlement.' },
  { id: 'existing-rails', number: '01', title: 'The existing rails', summary: 'SWIFT, RTGS, correspondent banking \u2014 the baseline this is all responding to.', ready: true, updatedAt: '2026-11-28', changeType: 'updated', changeSummary: 'Updated UK settlement timings, correspondent account postings and the Swift ISO 20022 migration.' },
  { id: 'swift-bank-gateway', number: '25', title: 'Inside a bank SWIFT gateway', summary: 'The SWIFT estate is a controlled financial messaging layer — not a send/receive pipe, not a settlement rail, and not a liquidity manager. Understanding its six roles clarifies what it does, what it does not do, and why it is treated as a high-impact control surface.', ready: true, updatedAt: '2026-07-07', changeType: 'new', changeSummary: 'Route-map visual released as live teaching visual — all six SWIFT estate roles active.' },
  { id: 'forms-of-money', number: '02', title: 'Forms of money', summary: 'Six kinds of money compared — cash, deposits, e-money, CBDC, tokenized deposits, stablecoins.', ready: true },
  { id: 'risk-benefit', number: '03', title: 'Who carries the risk', summary: 'The same instrument looks different to a customer, a bank, and a central bank.', ready: true },
  { id: 'what-actually-moves', number: '24', title: 'What actually moves?', summary: 'Messages, ledger postings, settlement assets and on-ledger tokens are not the same thing. Understanding the difference is the prerequisite for any serious discussion of DLT, stablecoins or tokenised value.', ready: true, updatedAt: '2026-07-05', changeType: 'new', changeSummary: 'New concept page with four-mode animated layer visual.'},
  { id: 'dlt-basics', number: '04', title: 'DLT & blockchain basics', summary: 'Platform choice, consensus, finality and smart-contract controls for banking practitioners.', ready: true, updatedAt: '2026-07-03', changeType: 'expanded', changeSummary: 'Added banking-focused platform comparison, decision lens and smart-contract controls matrix.' },
  { id: 'crypto-assets', number: '05', title: 'Crypto assets', summary: 'Not all crypto is trying to be money — native tokens, utility tokens, governance tokens, security tokens.', ready: true },
  { id: 'stablecoins', number: '06', title: 'Stablecoins', summary: 'What a stablecoin is, why moving one isn’t the same as paying someone, and what liquidity, cross-chain transfers, crime controls, reserve economics and UK rules mean for banks.', ready: true, layout: 'wide', updatedAt: '2026-11-25', changeType: 'updated', changeSummary: 'The £1,000 payment walkthrough now opens from the homepage. Share a chapter or a payment scenario with its route, step and price assumptions.' },
  { id: 'cbdc', number: '07', title: 'CBDCs', summary: 'Retail vs wholesale, privacy design, offline capability, and the real-world pilots.', ready: true },
  { id: 'tokenization', number: '08', title: 'Tokenization', summary: 'Same asset, different ledger — tokenized deposits, bonds, and real-world assets.', ready: true },
  { id: 'deposit-tokens', number: '21', title: 'Deposit tokens', summary: 'What banks are actually building — commercial bank money on blockchain, and why it matters for settlement.', ready: true },
  { id: 'stablecoin-market-structure', number: '23', title: 'Stablecoin market structure', summary: 'How USDC, USDT, PYUSD, RLUSD and Open USD differ by issuer model, reserve economics, distribution and bank relevance.', ready: true, updatedAt: '2026-11-19', changeType: 'updated', changeSummary: 'Corrected issuer facts: PYUSD is issued by Paxos, and Open USD went live on 30 September 2026, issued by Bridge. Supply figures updated to 17 November 2026.' },
  { id: 'gbtd', number: '26', title: 'GBTD tokenised deposits', summary: 'Why UK banks are testing tokenised deposits on a shared platform, how a payment between two banks works with and without one, what the September 2026 pilots showed, and what is still unknown.', ready: true, layout: 'wide', updatedAt: '2026-11-19', changeType: 'new', changeSummary: 'New topic in nine chapters: the problem GBTD tests, why bank tokens rather than a digital pound or stablecoins, a step-by-step payment scene, a filterable map of tokenised-deposit uses worldwide, and an evidence board for the 2026 pilots. Legal-status wording corrected on 19 November 2026.' },
  { id: 'defi', number: '09', title: 'DeFi', summary: 'Lending, AMMs, derivatives — finance rebuilt as code, with composability as both strength and risk.', ready: true, updatedAt: '2026-07-03', changeType: 'updated', changeSummary: 'Opening section and stack note rewritten for clarity.' },
  { id: 'market-sizing', number: '10', title: 'Market sizing', summary: 'How big is this actually? Old money vs new money, by the real numbers.', ready: true, updatedAt: '2026-11-19', changeType: 'updated', changeSummary: 'Corrected the stablecoin-versus-Visa comparison, supply figures and remittance costs.' },
  { id: 'global-initiatives', number: '11', title: 'Global initiatives', summary: 'Who is building what, where — the country-by-country map of CBDC and wholesale projects.', ready: true, updatedAt: '2026-11-19', changeType: 'updated', changeSummary: 'Corrected the US position on retail CBDCs (a 2025 executive order) and the governance of mBridge and Project Agor\u00e1.' },
  { id: 'market-structure', number: '12', title: 'Market structure', summary: 'CEX vs DEX, custody, prime brokerage, OTC desks, and liquidity fragmentation.', ready: true, updatedAt: '2026-07-03', changeType: 'updated', changeSummary: 'CEX and DEX expanded on first use; custody paragraph restructured.' },
  { id: 'settlement', number: '13', title: 'Settlement & infrastructure', summary: 'How banks link the two legs of a trade, fund settlement and check the final records.', ready: true, updatedAt: '2026-11-28', changeType: 'expanded', changeSummary: 'Work through a £100,000 bond trade, a missing cash confirmation and the final reconciliation. Includes a CLS foreign exchange example.' },
  { id: 'digital-identity', number: '19', title: 'Digital identity & KYC', summary: 'How identity verification works, why it costs so much, and what blockchain changes.', ready: true, updatedAt: '2026-11-28', changeType: 'updated', changeSummary: 'Clarified what the 2022 financial crime compliance cost study measured.' },
  { id: 'regulation', number: '14', title: 'Regulation', summary: 'MiCA, GENIUS Act, FATF Travel Rule, Basel III — the rulebooks forcing the industry to grow up.', ready: true, updatedAt: '2026-11-19', changeType: 'updated', changeSummary: 'UK section rewritten for the 2027 regime; MiCA reserve rules, Title V, Hong Kong, Circle, DeFi enforcement and Travel Rule statements corrected.' },
  { id: 'privacy', number: '20', title: 'Privacy & data', summary: 'Why commercial confidentiality, selective disclosure and regulator visibility matter for institutions using DLT, stablecoins and tokenised assets.', ready: true, updatedAt: '2026-07-03', changeType: 'expanded', changeSummary: 'Added institutional confidentiality and selective disclosure models.' },
  { id: 'bank-strategy', number: '15', title: 'Bank strategy', summary: 'Why banks simultaneously defend deposits and offer stablecoin access — the deliberate hedge.', ready: true },
  { id: 'failure-modes', number: '16', title: 'Failure modes', summary: 'Depegs, hacks, custody and smart contract risk.', ready: true, updatedAt: '2026-11-28', changeType: 'updated', changeSummary: 'Updated the Mango Markets case with the district court ruling and subsequent appeal.' },
  { id: 'whats-next', number: '22', title: `What's next`, summary: 'Informed views on where digital finance in payments is heading — and where this analysis could be wrong.', ready: true },
  { id: 'glossary', number: '17', title: 'Glossary', summary: 'Every term, searchable, linked back to its topic.', ready: true, updatedAt: '2026-11-28', changeType: 'expanded', changeSummary: 'Search 99 terms and follow each definition to a lesson. Each entry has a shareable link.' },
];

const LOADERS: Record<string, () => Promise<{ default: ModuleContent }>> = {
  'payments-fundamentals': () => import('./modules/18-payments-fundamentals'),
  'existing-rails': () => import('./modules/01-existing-rails'),
  'swift-bank-gateway': () => import('./modules/25-swift-bank-gateway'),
  'forms-of-money': () => import('./modules/02-forms-of-money'),
  'risk-benefit': () => import('./modules/03-risk-benefit'),
  'what-actually-moves': () => import('./modules/24-what-actually-moves'),
  'dlt-basics': () => import('./modules/04-dlt-basics'),
  'crypto-assets': () => import('./modules/05-crypto-assets'),
  stablecoins: () => import('./modules/06-stablecoins'),
  cbdc: () => import('./modules/07-cbdc'),
  tokenization: () => import('./modules/08-tokenization'),
  'deposit-tokens': () => import('./modules/21-deposit-tokens'),
  gbtd: () => import('./modules/26-gbtd'),
  'stablecoin-market-structure': () => import('./modules/23-stablecoin-market-structure'),
  defi: () => import('./modules/09-defi'),
  'market-sizing': () => import('./modules/10-market-sizing'),
  'global-initiatives': () => import('./modules/11-global-initiatives'),
  'market-structure': () => import('./modules/12-market-structure'),
  settlement: () => import('./modules/13-settlement'),
  'digital-identity': () => import('./modules/19-digital-identity'),
  regulation: () => import('./modules/14-regulation'),
  privacy: () => import('./modules/20-privacy'),
  'bank-strategy': () => import('./modules/15-bank-strategy'),
  'failure-modes': () => import('./modules/16-failure-modes'),
  'whats-next': () => import('./modules/22-whats-next'),
  'bank-accounting': async () => ({ default: accountingTopic }),
  glossary: () => import('./modules/17-glossary'),
};

export interface Category {
  label: string;
  ids: string[];
}

export const CATEGORIES: Category[] = [
  { label: "Today's rails", ids: ['bank-accounting', 'payments-fundamentals', 'existing-rails', 'swift-bank-gateway', 'forms-of-money', 'risk-benefit'] },
  { label: 'The technology', ids: ['what-actually-moves', 'dlt-basics', 'crypto-assets'] },
  { label: 'New instruments', ids: ['stablecoins', 'cbdc', 'tokenization', 'deposit-tokens', 'gbtd', 'stablecoin-market-structure'] },
  { label: 'Markets & scale', ids: ['defi', 'market-sizing', 'global-initiatives', 'market-structure', 'settlement'] },
  { label: 'Rules & reality', ids: ['digital-identity', 'regulation', 'privacy', 'bank-strategy', 'failure-modes'] },
  { label: 'Outlook', ids: ['whats-next'] },
  { label: 'Reference', ids: ['glossary'] },
];

export function findCategory(topicId: string): string | null {
  for (const cat of CATEGORIES) {
    if (cat.ids.includes(topicId)) return cat.label;
  }
  return null;
}

export async function loadModuleContent(id: string): Promise<ModuleContent | null> {
  const loader = LOADERS[id];
  if (!loader) return null;
  const mod = await loader();
  return mod.default;
}
