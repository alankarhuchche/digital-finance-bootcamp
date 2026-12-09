export type Currency = 'GBP' | 'USD';
export type Book = 'alder' | 'beacon' | 'central' | 'issuer';
export type AccountClass = 'asset' | 'liability' | 'equity' | 'income' | 'expense';
export type Side = 'Dr' | 'Cr';
export const bookNames: Record<Book, string> = {
  alder: 'Sending bank',
  beacon: 'Receiving bank',
  central: 'Central bank',
  issuer: 'Coin issuer',
};
export const roleClass = {
  cash: 'asset',
  reserve: 'asset',
  loan: 'asset',
  receivable: 'asset',
  nostro: 'asset',
  securities: 'asset',
  conversionAsset: 'asset',
  backing: 'asset',
  deposit: 'liability',
  payable: 'liability',
  vostro: 'liability',
  reserveDeposit: 'liability',
  tokens: 'liability',
  redemption: 'liability',
  conversionLiability: 'liability',
  capital: 'equity',
  interest: 'income',
  trading: 'income',
  serviceCost: 'expense',
  tradingLoss: 'expense',
} as const;
export type Role = keyof typeof roleClass;
export interface Account {
  book: Book;
  name: string;
  role: Role;
  currency: Currency;
}
export interface Detail {
  name: string;
  owner: string;
  currency: Currency;
  control?: string;
}
const gl = (book: Book, name: string, role: Role, currency: Currency = 'GBP'): Account => ({
  book,
  name,
  role,
  currency,
});
const detail = (name: string, owner: string, currency: Currency = 'GBP', control?: string): Detail => ({
  name,
  owner,
  currency,
  control,
});
export const accounts: Record<string, Account> = {
  tellerCash: gl('alder', 'Cash on hand · teller tills', 'cash'),
  vaultCash: gl('alder', 'Cash on hand · vault', 'cash'),
  deposits: gl('alder', 'Customer deposits', 'deposit'),
  aRes: gl('alder', 'Central bank reserves', 'reserve'),
  aCap: gl('alder', 'Contributed capital', 'capital'),
  aClearingReceivable: gl('alder', 'FPS clearing receivable', 'receivable'),
  bClearingReceivable: gl('beacon', 'FPS clearing receivable', 'receivable'),
  bClearingPayable: gl('beacon', 'FPS clearing payable', 'payable'),
  pending: gl('alder', 'Outgoing payment payable', 'payable'),
  loan: gl('alder', 'Loan to Customer', 'loan'),
  interestDue: gl('alder', 'Interest receivable', 'receivable'),
  interest: gl('alder', 'Interest income', 'interest'),
  gbpFunds: gl('alder', 'Sterling settlement funds', 'nostro'),
  usdFunds: gl('alder', 'Dollar settlement funds', 'nostro', 'USD'),
  usdRemittancePayable: gl('alder', 'Outgoing USD remittance payable', 'payable', 'USD'),
  usdDeposits: gl('alder', 'Dollar deposits', 'deposit', 'USD'),
  fxIncome: gl('alder', 'FX trading income', 'trading'),
  fxLoss: gl('alder', 'FX trading loss', 'tradingLoss'),
  gbpBridge: gl('alder', 'Sterling conversion account', 'conversionLiability'),
  usdBridge: gl('alder', 'Dollar conversion account', 'conversionAsset', 'USD'),
  funding: gl('alder', 'Funding Nostro at Receiving bank', 'nostro', 'USD'),
  nostro: gl('alder', 'Settlement Nostro at Receiving bank', 'nostro', 'USD'),
  tokens: gl('alder', 'Tokenised deposit omnibus', 'tokens'),
  fee: gl('alder', 'Correspondent service expense', 'serviceCost'),
  bRes: gl('beacon', 'Central bank reserves', 'reserve'),
  bCap: gl('beacon', 'Contributed capital', 'capital'),
  bDeposits: gl('beacon', 'Customer deposits', 'deposit'),
  bUsdDeposits: gl('beacon', 'Dollar deposits', 'deposit', 'USD'),
  bFunds: gl('beacon', 'Dollar liquid assets', 'cash', 'USD'),
  vFunding: gl('beacon', 'Sending bank funding Vostro', 'vostro', 'USD'),
  vostro: gl('beacon', 'Sending bank settlement Vostro', 'vostro', 'USD'),
  securities: gl('central', 'Securities held', 'securities'),
  rA: gl('central', 'Reserve account of Sending bank', 'reserveDeposit'),
  rB: gl('central', 'Reserve account of Receiving bank', 'reserveDeposit'),
  backing: gl('issuer', 'Bank deposit at Sending bank', 'backing'),
  coins: gl('issuer', 'Stablecoins redeemable', 'redemption'),
};
export const details: Record<string, Detail> = {
  wallet: detail('Cash in hand', 'Customer'),
  till: detail('Teller 01 register', 'Sending bank', 'GBP', 'tellerCash'),
  vaultRegister: detail('Vault register', 'Sending bank', 'GBP', 'vaultCash'),
  maya: detail('Customer’s deposit', 'Customer', 'GBP', 'deposits'),
  leo: detail('Beneficiary’s deposit', 'Beneficiary', 'GBP', 'deposits'),
  leoB: detail('Beneficiary at Receiving bank', 'Beneficiary', 'GBP', 'bDeposits'),
  mayaUSD: detail('Customer’s dollar deposit', 'Customer', 'USD', 'usdDeposits'),
  leoUSD: detail('Beneficiary at Receiving bank', 'Beneficiary', 'USD', 'bUsdDeposits'),
  statement: detail('Last statement • settlement', 'Sending bank', 'USD'),
  fundStmt: detail('Last statement • funding', 'Sending bank', 'USD'),
  tMaya: detail('Customer’s deposit tokens', 'Customer', 'GBP', 'tokens'),
  tLeo: detail('Beneficiary’s deposit tokens', 'Beneficiary', 'GBP', 'tokens'),
  issuerDeposit: detail('Issuer’s bank deposit', 'Issuer', 'GBP', 'deposits'),
  sLeo: detail('Beneficiary’s stablecoins', 'Beneficiary', 'GBP', 'coins'),
};
export const classes: AccountClass[] = ['asset', 'liability', 'equity', 'income', 'expense'];
export const normalSide = (kind: AccountClass): Side =>
  kind === 'asset' || kind === 'expense' ? 'Dr' : 'Cr';
export const symbol = (c: Currency) => (c === 'GBP' ? '£' : '$');
export function parseAmount(input: string): bigint {
  const value = input.trim();
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(value))
    throw Error('Enter an amount with up to two decimal places.');
  const [whole, part = ''] = value.split('.');
  return BigInt(whole) * 100n + BigInt(part.padEnd(2, '0'));
}
export function money(n: bigint, c: Currency = 'GBP'): string {
  const a = n < 0n ? -n : n;
  const fraction = a % 100n;
  return (
    (n < 0n ? '−' : '') +
    symbol(c) +
    (a / 100n).toLocaleString('en-GB') +
    (fraction ? '.' + fraction.toString().padStart(2, '0') : '')
  );
}
export function decimal(n: bigint): string {
  return (n / 100n).toString() + (n % 100n ? '.' + (n % 100n).toString().padStart(2, '0') : '');
}
export const rates = {
  customer: [120n, 100n],
  preferential: [130n, 100n],
  transfer: [123n, 100n],
  market: [125n, 100n],
} as const;
export function roundRatio(n: bigint, numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n || numerator <= 0n) throw Error('Invalid conversion rate.');
  if (n < 0n) return -roundRatio(-n, numerator, denominator);
  return (2n * n * numerator + denominator) / (2n * denominator);
}
export const quote = (gbp: bigint, rate: keyof typeof rates) =>
  roundRatio(gbp, ...(rates[rate] as [bigint, bigint]));
export const reporting = (n: bigint, c: Currency) =>
  c === 'GBP' ? n : roundRatio(n, rates.market[1], rates.market[0]);

export interface Line {
  account: string;
  side: Side;
  amount: bigint;
}
export interface Journal {
  book: Book;
  lines: Line[];
}
export interface Change {
  record: string;
  amount: bigint;
}
export interface Item {
  ref: string;
  from: string;
  to: string;
  amount: bigint;
  currency: Currency;
}
export interface Allocation {
  record: string;
  sign: 1 | -1;
}
export interface Mandate {
  instruction: Item;
  allocations: Allocation[];
}
export type Status = 'pending' | 'unknown' | 'rejected' | 'settled' | 'refunded';
export interface Rail {
  payer: string;
  payee: string;
  payable: string;
  senderReserve: string;
  receiverReserve: string;
  centralSender: string;
  centralReceiver: string;
}
export interface Operation {
  ref: string;
  attempt: number;
  status: Status;
}
export interface Proof {
  ref: string;
  attempt: number;
  outcome: 'settled' | 'rejected';
  source: 'settlement ledger';
}
export interface Event {
  id: string;
  title: string;
  text: string;
  journals: Journal[];
  changes: Change[];
  evidence: string;
  cashReceipt?: {
    ref: string;
    kind: 'in' | 'out';
    amount: bigint;
    wallet: string;
    till: string;
    customer: string;
  };
  advice?: Item;
  statementItems?: Item[];
  scene?: Marker[];
  mandate?: Mandate;
  operation?: Operation;
  proof?: Proof;
  route?: { from: string; to: string; ref: string; label: string };
}
export interface State {
  gl: Record<string, bigint>;
  records: Record<string, bigint>;
  history: Event[];
  ops: Record<string, Operation>;
}
export interface Marker {
  id: string;
  name: string;
  icon: 'person' | 'drawer' | 'vault' | 'book' | 'bank' | 'coins' | 'market' | 'paper';
  ref: string;
}
export interface Lesson {
  id: string;
  name: string;
  title: string;
  intro: string;
  unit: Currency;
  default: bigint;
  min: bigint;
  max: bigint;
  opening: State;
  rail?: Rail;
  requiredIds?: string[];
  openingText: string;
  stages: Event[];
  markers: Marker[];
  cashLocations?: string[];
  pairs: [string, string][];
  question: string;
  choices: string[];
  answer: number;
  why: string;
  notes: [string, string][];
  sources: string[];
}
export const dr = (account: string, amount: bigint): Line => ({ account, side: 'Dr', amount });
export const cr = (account: string, amount: bigint): Line => ({ account, side: 'Cr', amount });
export const change = (record: string, amount: bigint): Change => ({ record, amount });
export const journal = (book: Book, ...lines: Line[]): Journal => ({
  book,
  lines: lines.filter((l) => l.amount !== 0n),
});
export const state = (gl: State['gl'], records: State['records']): State => ({
  gl,
  records,
  history: [],
  ops: {},
});
export const event = (
  id: string,
  title: string,
  text: string,
  evidence: string,
  parts: Partial<Event> = {}
): Event => ({ id, title, text, evidence, journals: [], changes: [], ...parts });
export const marker = (id: string, name: string, icon: Marker['icon'], ref: string): Marker => ({
  id,
  name,
  icon,
  ref,
});
export const route = (from: string, to: string, ref: string, label: string): Event['route'] => ({
  from,
  to,
  ref,
  label,
});
export const recordTransfer = (ref: string, from: string, to: string, amount: bigint): Mandate => ({
  instruction: {
    ref,
    from: details[from].owner,
    to: details[to].owner,
    currency: details[from].currency,
    amount,
  },
  allocations: [
    { record: from, sign: -1 },
    { record: to, sign: 1 },
  ],
});
export const definition = (id: string): Account | Detail => accounts[id] ?? details[id];
export const value = (s: State, id: string) => s.gl[id] ?? s.records[id] ?? 0n;
