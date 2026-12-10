export type Currency = 'GBP' | 'USD';
export type Book = 'alder' | 'beacon' | 'central' | 'issuer';
export type AccountClass = 'asset' | 'liability' | 'equity' | 'income' | 'expense';
export type Side = 'Dr' | 'Cr';
// Book keys (alder, beacon, central, issuer) are stable identifiers. Readers see these default role names,
// or the lesson's own, for example 'Sending bank (UK)' and 'US correspondent' in the international payment.
export const bookNames: Record<Book, string> = {
  alder: 'Customer’s bank',
  beacon: 'Beneficiary’s bank',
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
// Names may contain {alder}, {beacon} or {central}. Views replace them with the lesson's role names.
export const accounts: Record<string, Account> = {
  tellerCash: gl('alder', 'Cash on hand · teller tills', 'cash'),
  vaultCash: gl('alder', 'Cash on hand · vault', 'cash'),
  deposits: gl('alder', 'Customer deposits', 'deposit'),
  aRes: gl('alder', 'Reserves at {central}', 'reserve'),
  aCap: gl('alder', 'Capital', 'capital'),
  aClearingPayable: gl('alder', 'FPS clearing payable', 'payable'),
  aClearingReceivable: gl('alder', 'FPS clearing receivable', 'receivable'),
  bClearingReceivable: gl('beacon', 'FPS clearing receivable', 'receivable'),
  bClearingPayable: gl('beacon', 'FPS clearing payable', 'payable'),
  pending: gl('alder', 'Outgoing payment payable', 'payable'),
  loan: gl('alder', 'Loan to Customer', 'loan'),
  interestDue: gl('alder', 'Interest receivable', 'receivable'),
  interest: gl('alder', 'Interest income', 'interest'),
  gbpFunds: gl('alder', 'Sterling settlement funds', 'nostro'),
  usdFunds: gl('alder', 'Dollar settlement funds', 'nostro', 'USD'),
  usdRemittancePayable: gl('alder', 'USD payments payable', 'payable', 'USD'),
  usdDeposits: gl('alder', 'Dollar deposits', 'deposit', 'USD'),
  fxIncome: gl('alder', 'FX income', 'trading'),
  fxLoss: gl('alder', 'FX loss', 'tradingLoss'),
  gbpBridge: gl('alder', 'Sterling conversion account', 'conversionLiability'),
  usdBridge: gl('alder', 'Dollar conversion account', 'conversionAsset', 'USD'),
  nostro: gl('alder', 'USD Nostro at {beacon}', 'nostro', 'USD'),
  tokens: gl('alder', 'Tokenised deposit omnibus', 'tokens'),
  fee: gl('alder', 'Correspondent service expense', 'serviceCost'),
  bRes: gl('beacon', 'Reserves at {central}', 'reserve'),
  bCap: gl('beacon', 'Capital', 'capital'),
  bDeposits: gl('beacon', 'Customer deposits', 'deposit'),
  bUsdDeposits: gl('beacon', 'Customer deposits (USD)', 'deposit', 'USD'),
  bFunds: gl('beacon', 'Federal Reserve balance', 'cash', 'USD'),
  bIncoming: gl('beacon', 'Incoming payments awaiting credit', 'payable', 'USD'),
  vostro: gl('beacon', 'Vostro · {alder}', 'vostro', 'USD'),
  securities: gl('central', 'Securities held', 'securities'),
  rA: gl('central', 'Reserve account · {alder}', 'reserveDeposit'),
  rB: gl('central', 'Reserve account · {beacon}', 'reserveDeposit'),
  backing: gl('issuer', 'Deposit at {alder}', 'backing'),
  coins: gl('issuer', 'Stablecoins redeemable', 'redemption'),
};
// Record keys such as maya and leo are stable identifiers kept from the first version of the lab.
// Readers see the names below. Owners are identity keys for instructions. 'Bank' marks the bank's own registers.
export const details: Record<string, Detail> = {
  wallet: detail('Notes in Customer’s hand', 'Customer'),
  till: detail('Teller 01 register', 'Bank', 'GBP', 'tellerCash'),
  vaultRegister: detail('Vault register', 'Bank', 'GBP', 'vaultCash'),
  maya: detail('Customer’s account', 'Customer', 'GBP', 'deposits'),
  leo: detail('Beneficiary’s account', 'Beneficiary', 'GBP', 'deposits'),
  leoB: detail('Beneficiary’s account', 'Beneficiary', 'GBP', 'bDeposits'),
  mayaUSD: detail('Customer’s dollar account', 'Customer', 'USD', 'usdDeposits'),
  leoUSD: detail('Beneficiary’s USD account', 'Beneficiary', 'USD', 'bUsdDeposits'),
  statement: detail('Correspondent statement balance', 'Bank', 'USD'),
  tMaya: detail('Customer’s deposit tokens', 'Customer', 'GBP', 'tokens'),
  tLeo: detail('Beneficiary’s deposit tokens', 'Beneficiary', 'GBP', 'tokens'),
  issuerDeposit: detail('Coin issuer’s account', 'Issuer', 'GBP', 'deposits'),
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
  // The payer's side when it is debited in another currency, for example £1,000 for a $1,200 payment.
  source?: { amount: bigint; currency: Currency };
}
export interface Allocation {
  record: string;
  sign: 1 | -1;
}
export interface Mandate {
  instruction: Item;
  allocations: Allocation[];
}
export type Status = 'pending' | 'unknown' | 'rejected' | 'cancelled' | 'settled' | 'refunded';
export interface RailLeg {
  account: string;
  side: Side;
  amount: bigint;
}
// The posting contract for one instruction. The engine accepts an operation event only if its
// lines are exactly the legs for that transition, so a retry cannot debit the customer twice.
export interface Rail {
  payer: string;
  payee: string;
  debit: RailLeg[];
  settled: RailLeg[];
  refunded: RailLeg[];
  // Evidence accepted for each definitive outcome. A rail that cannot be cancelled leaves cancelled out.
  proofs: { settled: string[]; rejected: string[]; cancelled?: string[] };
}
export interface Operation {
  ref: string;
  attempt: number;
  status: Status;
}
export interface Proof {
  ref: string;
  attempt: number;
  outcome: 'settled' | 'rejected' | 'cancelled';
  source: string;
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
  // For a step without a posting: what changed, in a phrase that does not repeat the narration.
  changed?: string;
  // Evidence gained at this step: [payment reference, stage key, document].
  marks?: [string, string, string][];
  // What an operator can actually see at this step, as distinct from the simulated books.
  knows?: string[];
  // An inline task for the reader at this step.
  task?: 'count' | 'statement';
  // A cancellation request for a payment (camt.056), or the correspondent's answer to it (camt.029).
  cancellation?: { ref: string; status: 'requested' | 'pending' | 'cancelled' };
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
  // Role names for this story, and the line that says which parts are illustrative.
  roles?: Partial<Record<Book, string>>;
  assumptions: string;
  // What closes each in-flight account, shown beside it in Still open.
  open?: Record<string, string>;
  // Evidence table: stages (rows) and payment references (columns). A reference can list
  // stages that do not apply to it, such as a beneficiary credit for an FX trade.
  proofs?: { refs: [ref: string, label: string, skip?: string[]][]; stages: [string, string][] };
  // Statement samples for the reconciliation task. The first is the statement as received.
  samples?: { id: string; label: string; items: Item[] }[];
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
export const leg = (account: string, side: Side, amount: bigint): RailLeg => ({ account, side, amount });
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
