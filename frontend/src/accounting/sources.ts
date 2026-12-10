// Primary references cited by the chapters. docs/bank-accounting/research.md records what each one establishes.
export const sources: Record<string, [string, string, string]> = {
  payukFps: [
    'Pay.UK',
    'Faster Payments System Principles, v11, January 2026 · section 6, settlement',
    'https://www.wearepay.uk/wp-content/uploads/2026/02/Pay.UK-Faster-Payments-System-Principles-v-11-Jan-2026.pdf',
  ],
  boeRtgs: [
    'Bank of England',
    'RTGS and CHAPS service description · deferred net settlement and prefunding',
    'https://www.bankofengland.co.uk/-/media/boe/files/payments/rtgs-and-chaps-service-description',
  ],
  transferApi: [
    'TigerBeetle',
    'Account types and cash deposit postings in a ledger API',
    'https://docs.tigerbeetle.com/coding/financial-accounting/',
  ],
  flexcube: [
    'Oracle FLEXCUBE',
    'Cash deposits and withdrawals at the counter',
    'https://docs.oracle.com/cd/F18207_01/html/Savings/SAV07_Cash_Transactions.htm',
  ],
  mambu: [
    'Mambu',
    'Deposit products, transaction source and savings control',
    'https://docs.mambu.com/docs/linking-products-to-accounting/',
  ],
  cashControls: [
    'NCUA · US examiner guidance',
    'Teller and vault cash verification',
    'https://publishedguides.ncua.gov/examiner/content/examinersguide/CashOperations/Exam%20Procedures.htm',
  ],
  tellerCash: [
    'Federal Reserve',
    'Commercial Bank Examination Manual · 2310.3 and 2310.4, teller differences cleared daily',
    'https://www.federalreserve.gov/publications/supervision_cbem.htm',
  ],
  bookShortage: [
    'Oracle Banking Branch',
    'Book Shortage · teller difference to a cash shortage GL',
    'https://docs.oracle.com/en/industries/financial-services/banking-branch-cloud-service/14.8.1.0.0/telug/book-shortage-cloud.html',
  ],
  framework: [
    'IFRS Foundation',
    'Conceptual Framework · Chapter 4',
    'https://www.ifrs.org/issued-standards/list-of-standards/conceptual-framework/',
  ],
  ias32: [
    'IFRS Foundation',
    'IAS 32 AG3 · text reproduced on page 2',
    'https://www.ifrs.org/content/dam/ifrs/supporting-implementation/agenda-decisions/2019/holdings-of-cryptocurrencies-june-2019.pdf#page=2',
  ],
  money: [
    'Bank of England',
    'Money creation in the modern economy',
    'https://www.bankofengland.co.uk/quarterly-bulletin/2014/q1/money-creation-in-the-modern-economy',
  ],
  trial: [
    'OpenStax',
    'Preparing and interpreting a trial balance',
    'https://openstax.org/books/principles-financial-accounting/pages/3-6-prepare-a-trial-balance',
  ],
  rtgs: ['Bank of England', 'CHAPS and gross settlement', 'https://www.bankofengland.co.uk/payments/chaps/'],
  ifrs9: [
    'IFRS Foundation',
    'IFRS 9 · 3.3.1, removing a financial liability when it is extinguished',
    'https://www.ifrs.org/issued-standards/list-of-standards/ifrs-9-financial-instruments/',
  ],
  fx: [
    'IFRS Foundation',
    'IAS 21 · 21, 23 and 28, foreign currency transactions',
    'https://www.ifrs.org/issued-standards/list-of-standards/ias-21-the-effects-of-changes-in-foreign-exchange-rates/',
  ],
  ifrs15: [
    'IFRS Foundation',
    'IFRS 15 · 31, revenue when a performance obligation is satisfied',
    'https://www.ifrs.org/issued-standards/list-of-standards/ifrs-15-revenue-from-contracts-with-customers/',
  ],
  correspondent: [
    'CPMI',
    'Correspondent banking, July 2016 · sections 2.1 and 3.5.2',
    'https://www.bis.org/cpmi/publ/d147.pdf',
  ],
  swiftIso: [
    'Swift',
    'Coexistence for payment instructions ended on 22 November 2025',
    'https://www.swift.com/news-events/press-releases/global-financial-community-completes-switch-iso-20022-paving-way-new-levels-cross-border-payment-speed-and-innovation-around-world',
  ],
  gpi: ['Swift', 'Swift GPI · UETR and payment confirmations', 'https://www.swift.com/products/swift-gpi'],
  gpiCodes: [
    'Oracle Banking Payments',
    'gpi confirmations · ACCC, ACSP and RJCT',
    'https://docs.oracle.com/en/industries/financial-services/banking-payments/14.7.0.0.0/gwiug/swift-gpi-universal-confirmation-message-generation.html',
  ],
  camt054: [
    'BNY',
    'ISO 20022 deep dive on camt.054 · optional debit and credit notification',
    'https://www.bny.com/content/dam/bnymellon/documents/pdf/iso-20022/learning-guide-module9.pdf',
  ],
  cancellation: [
    'BNY',
    'ISO 20022 deep dive on camt.056 and camt.029 · cancellation requests and their answers',
    'https://www.bny.com/assets/corporate/documents/pdf/iso-20022/learning-guide-module7.pdf',
  ],
  paymentReturn: [
    'BNY',
    'ISO 20022 deep dive on pacs.004 and pacs.002 · returns after settlement',
    'https://www.bny.com/assets/corporate/documents/pdf/iso-20022/learning-guide-module6.pdf',
  ],
  dueFrom: [
    'Federal Reserve',
    'Commercial Bank Examination Manual · 2320.3 and 2320.4, nostro reconciliation and reconciling items',
    'https://www.federalreserve.gov/publications/supervision_cbem.htm',
  ],
  tokens: ['BIS', 'Stablecoins versus tokenised deposits', 'https://www.bis.org/publ/bisbull73.htm'],
};
