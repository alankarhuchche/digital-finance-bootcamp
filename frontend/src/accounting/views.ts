import {
  accounts,
  bookNames,
  decimal,
  definition,
  details,
  money,
  normalSide,
  reporting,
  roleClass,
  value,
} from './model.ts';
import { report, reconcile, movement } from './engine.ts';
import { drawing } from './art.ts';
import { cashCount, cashItems, matchCashItem } from './cash-controls.ts';
import type { CashItem } from './cash-controls.ts';
import type { Book, Currency, Event, Item, Lesson, Side, State } from './model.ts';

// ── Names ───────────────────────────────────────────────────────────────
export const bookName = (l: Lesson | undefined, b: Book) => l?.roles?.[b] ?? bookNames[b];
export const named = (l: Lesson | undefined, text: string) =>
  text.replace(/\{(alder|beacon|central|issuer)\}/g, (_, b: Book) => bookName(l, b));
export const nameOf = (l: Lesson | undefined, id: string) => named(l, definition(id).name);
const human = (k: string) => k.charAt(0).toUpperCase() + k.slice(1);
const kind = (id: string) => (accounts[id] ? roleClass[accounts[id].role] : 'detail');
export const classLabel = (id: string) =>
  '<span class="la-class ' + kind(id) + '">' + human(kind(id)) + '</span>';
const native = (s: State, id: string) => money(value(s, id), definition(id).currency);
const ownerBook = (id: string): Book | undefined => {
  const control = details[id]?.control;
  return control ? accounts[control].book : accounts[id]?.book;
};

// ── Tables ──────────────────────────────────────────────────────────────
// Explicit ARIA roles keep table semantics when the phone layout turns rows into cards.
interface Cell {
  html: string;
  label: string;
  cls?: string;
}
interface Row {
  cells: Cell[];
  cls?: string;
}
function grid(head: string[], rows: Row[], caption: string, cls: string, rowHeader = 1) {
  const cell = (c: Cell, i: number) => {
    const tag = i === rowHeader ? 'th' : 'td';
    return (
      '<' +
      tag +
      (i === rowHeader ? ' role="rowheader" scope="row"' : ' role="cell"') +
      ' data-label="' +
      c.label +
      '"' +
      (c.cls ? ' class="' + c.cls + '"' : '') +
      '>' +
      c.html +
      '</' +
      tag +
      '>'
    );
  };
  return (
    '<div class="la-table-wrap ' +
    cls +
    '" tabindex="0" role="region" aria-label="' +
    caption +
    '"><table role="table"><caption class="la-sr">' +
    caption +
    '</caption><thead role="rowgroup"><tr role="row">' +
    head.map((c) => '<th role="columnheader" scope="col">' + c + '</th>').join('') +
    '</tr></thead><tbody role="rowgroup">' +
    rows
      .map((r) => '<tr role="row"' + (r.cls ? ' class="' + r.cls + '"' : '') + '>' + r.cells.map(cell).join('') + '</tr>')
      .join('') +
    '</tbody></table></div>'
  );
}
// Plain tables label each cell, so the phone layout can stack them without losing the headings.
function table(head: string[], rows: string[][], caption: string, cls = 'la-plain') {
  return grid(
    head,
    rows.map((r) => ({ cells: r.map((html, i) => ({ html, label: head[i] })) })),
    caption,
    cls,
    0
  );
}

// ── Journal ─────────────────────────────────────────────────────────────
export interface PostingRow {
  book: Book;
  accountId: string;
  account: string;
  cls: string;
  entity: string;
  side: Side;
  amount: bigint;
  currency: Currency;
  booked: bigint;
  opening?: bigint;
  resulting?: bigint;
  allocation?: string;
}
// One row per posting line. Running balances carry across every journal in the event, so an
// account that appears twice shows its balance after the first line as the opening of the second.
export function journalRows(l: Lesson | undefined, e: Event, before?: State): PostingRow[] {
  const running: Record<string, bigint> = {};
  const used = new Set<number>();
  return e.journals.flatMap((j) =>
    j.lines.map((line) => {
      const a = accounts[line.account];
      const up = line.side === normalSide(roleClass[a.role]);
      const opening =
        line.account in running
          ? running[line.account]
          : before
            ? value(before, line.account)
            : undefined;
      const resulting = opening === undefined ? undefined : opening + (up ? line.amount : -line.amount);
      if (resulting !== undefined) running[line.account] = resulting;
      const hit = e.changes.findIndex(
        (d, i) =>
          !used.has(i) &&
          details[d.record].control === line.account &&
          d.amount === (up ? 1n : -1n) * line.amount
      );
      if (hit >= 0) used.add(hit);
      return {
        book: j.book,
        accountId: line.account,
        account: nameOf(l, line.account),
        cls: roleClass[a.role],
        entity: bookName(l, j.book),
        side: line.side,
        amount: line.amount,
        currency: a.currency,
        booked: reporting(line.amount, a.currency),
        opening,
        resulting,
        allocation: hit >= 0 ? nameOf(l, e.changes[hit].record) : undefined,
      };
    })
  );
}
export function postings(
  l: Lesson,
  e: Event,
  before: State,
  opts: { fresh: boolean; flash: boolean; caption: string }
) {
  const rows = journalRows(l, e, before);
  const foreign = rows.some((r) => r.currency !== 'GBP');
  const head = ['Entity', 'Account', 'Debit', 'Credit', 'Opening', 'Resulting'];
  if (foreign) head.push('Booked in GBP');
  const nil = (label: string): Cell => ({ html: '<span aria-hidden="true">—</span><span class="la-sr">none</span>', label, cls: 'la-nil' });
  const body = rows.map((p) => {
    const amount = money(p.amount, p.currency);
    const cells: Cell[] = [
      { html: p.entity, label: 'Entity', cls: 'la-c-entity' },
      {
        html:
          '<span class="la-acct">' +
          p.account +
          '</span>' +
          (p.allocation ? '<small class="la-allocation">' + p.allocation + '</small>' : '') +
          '<small class="la-kind">' +
          classLabel(p.accountId) +
          '</small>',
        label: 'Account',
        cls: 'la-c-account',
      },
      p.side === 'Dr' ? { html: amount, label: 'Debit', cls: 'la-c-amt' } : nil('Debit'),
      p.side === 'Cr' ? { html: amount, label: 'Credit', cls: 'la-c-amt' } : nil('Credit'),
      {
        html: p.opening === undefined ? '—' : money(p.opening, p.currency),
        label: 'Opening',
        cls: 'la-c-open',
      },
      {
        html: p.resulting === undefined ? '—' : money(p.resulting, p.currency),
        label: 'Resulting',
        cls: 'la-c-result',
      },
    ];
    if (foreign) cells.push({ html: p.side + ' ' + money(p.booked), label: 'Booked in GBP', cls: 'la-c-gbp' });
    return { cells, cls: 'la-post ' + p.side.toLowerCase() + (opts.fresh ? ' la-new' : '') + (opts.flash ? ' la-flash' : '') };
  });
  const books = [...new Set(rows.map((r) => r.book))];
  const balance = foreign
    ? '<p class="la-hint la-balance-note">Each entity balances in GBP. ' +
      books
        .map((b) => {
          const dr = rows.filter((r) => r.book === b && r.side === 'Dr').reduce((n, r) => n + r.booked, 0n);
          const cr = rows.filter((r) => r.book === b && r.side === 'Cr').reduce((n, r) => n + r.booked, 0n);
          return bookName(l, b) + ': Dr ' + money(dr) + ', Cr ' + money(cr) + '.';
        })
        .join(' ') +
      '</p>'
    : '';
  return grid(head, body, opts.caption, 'la-cards la-postings') + balance;
}

export function openingBook(l: Lesson, s: State) {
  const rows = Object.keys(s.gl).map((id) => ({
    cells: [
      { html: bookName(l, accounts[id].book), label: 'Entity', cls: 'la-c-entity' },
      {
        html: '<span class="la-acct">' + nameOf(l, id) + '</span><small class="la-kind">' + classLabel(id) + '</small>',
        label: 'Account',
        cls: 'la-c-account',
      },
      { html: native(s, id), label: 'Balance', cls: 'la-c-result' },
    ] as Cell[],
  }));
  return grid(['Entity', 'Account', 'Balance'], rows, 'Opening general ledger balances', 'la-cards la-postings la-opening');
}

// ── Customer subledger ──────────────────────────────────────────────────
const claimRoles = ['deposit', 'tokens', 'redemption'];
const customerRecords = (s: State) =>
  Object.keys(s.records).filter((id) => {
    const c = details[id].control;
    return c && claimRoles.includes(accounts[c].role);
  });
export function subledger(l: Lesson, b: State, s: State) {
  const ids = customerRecords(s);
  if (!ids.length) return '<p class="la-hint">No customer accounts in this example.</p>';
  const rows = ids.map((id) => {
    const moved = value(b, id) !== value(s, id);
    return {
      cls: moved ? 'la-moved' : '',
      cells: [
        { html: bookName(l, ownerBook(id)!), label: 'Entity', cls: 'la-c-entity' },
        {
          html: '<span class="la-acct">' + nameOf(l, id) + '</span>' + (moved ? '<small class="la-allocation">Changed at this step</small>' : ''),
          label: 'Account',
          cls: 'la-c-account',
        },
        { html: native(b, id), label: 'Opening', cls: 'la-c-open' },
        { html: native(s, id), label: 'Resulting', cls: 'la-c-result' },
      ] as Cell[],
    };
  });
  const controls = [...new Set(ids.map((id) => details[id].control!))];
  const ties = controls
    .map((c) => {
      const members = ids.filter((id) => details[id].control === c);
      return (
        '<li>' +
        bookName(l, accounts[c].book) +
        ' GL · ' +
        nameOf(l, c) +
        ' <b>' +
        native(s, c) +
        '</b> = ' +
        (members.length === 1 ? 'the account above' : 'the ' + members.length + ' accounts above') +
        '</li>'
      );
    })
    .join('');
  return (
    grid(['Entity', 'Account', 'Opening', 'Resulting'], rows, 'Customer subledger at this step', 'la-cards la-postings la-ledger-rows') +
    '<ul class="la-ties">' +
    ties +
    '</ul>'
  );
}

// ── Physical cash or flow of value ──────────────────────────────────────
export function diagram(l: Lesson, b: State, s: State, e?: Event, animateMovement = false) {
  const m = movement(b, s, e);
  const markers = s.history.findLast((step) => step.scene)?.scene ?? l.markers;
  const nodes = markers
    .map((node) => {
      const glow = m && (node.id === m.from || node.id === m.to);
      return (
        '<div class="la-node' +
        (glow ? ' active' : '') +
        (glow && animateMovement ? ' arriving' : '') +
        '">' +
        drawing(node.icon, node.ref === 'wallet' && value(s, 'wallet') > 0n) +
        '<strong>' +
        named(l, node.name) +
        '</strong><span>' +
        native(s, node.ref) +
        '</span><small>' +
        (l.cashLocations?.includes(node.ref) ? 'Register · expected cash' : nameOf(l, node.ref)) +
        '</small></div>'
      );
    })
    .join('');
  const caption = m
    ? m.label + ' · ' + money(m.amount, definition(m.ref).currency)
    : e?.journals.length
      ? 'Book entry only · nothing changes hands'
      : e
        ? 'Nothing moved at this step'
        : 'Opening position';
  const edge = m
    ? named(l, markers.find((x) => x.id === m.from)!.name) + ' → ' + named(l, markers.find((x) => x.id === m.to)!.name)
    : '';
  const centre = (id: string) => ((markers.findIndex((node) => node.id === id) + 0.5) * 100) / markers.length;
  const path = m ? ' style="--from:' + centre(m.from) + '%;--to:' + centre(m.to) + '%"' : '';
  const route = m
    ? '<i aria-hidden="true" class="la-route' + (animateMovement ? ' revealed' : '') + '"' + path + '></i>'
    : '';
  return (
    '<figure class="la-map"><div class="la-nodes">' +
    route +
    nodes +
    '</div><figcaption class="la-flow' +
    (m ? ' moving' : '') +
    '"><i aria-hidden="true"></i><b>' +
    caption +
    '</b>' +
    (edge ? '<span>' + edge + '</span>' : '') +
    '</figcaption></figure>'
  );
}
export function countPanel(l: Lesson, s: State, counts: Record<string, bigint>) {
  return (l.cashLocations ?? [])
    .map((location) => {
      const proof = cashCount(l, s, location, counts[location]);
      const currency = details[location].currency;
      const diff = proof.difference;
      return (
        '<form class="la-count-form" data-location="' +
        location +
        '"><label for="la-count-' +
        location +
        '">Count ' +
        (location === 'till' ? 'the drawer' : 'the vault') +
        ' <small>Register expects ' +
        money(proof.expected, currency) +
        '</small></label><span class="la-count-row"><input id="la-count-' +
        location +
        '" inputmode="decimal" autocomplete="off" aria-describedby="la-count-result-' +
        location +
        '" value="' +
        (proof.observed === undefined ? '' : decimal(proof.observed)) +
        '"><button class="la-edit" type="submit">Compare</button></span><p role="status" id="la-count-result-' +
        location +
        '" class="la-check-status ' +
        (diff ? 'warn' : '') +
        '">' +
        countResult(diff, currency) +
        '</p></form>'
      );
    })
    .join('');
}
// A difference is an open exception. The lab's day ends before the drawer is balanced, so the booked
// balances stay as recorded. A bank books the difference to a cash shortage or overage account at balancing.
export function countResult(diff: bigint | undefined, currency: Currency) {
  if (diff === undefined) return 'No count entered.';
  if (diff === 0n) return 'Count matches the register.';
  return money(diff < 0n ? -diff : diff, currency) + (diff < 0n ? ' short' : ' over') + '. Exception open.';
}

// ── Still open ──────────────────────────────────────────────────────────
export interface OpenItem {
  text: string;
  note?: string;
  warn?: boolean;
}
// A count difference found at one step stays open at later steps until someone explains it.
export interface CountException {
  at: string;
  location: string;
  difference: bigint;
}
export interface Context {
  counts: CountException[];
  sample: string;
  wrongCustomer: boolean;
}
const inFlight = (l: Lesson, id: string) =>
  ['payable', 'receivable'].includes(accounts[id].role) || !!l.open?.[id];
const statusText: Record<string, string> = {
  pending: 'awaiting confirmation',
  unknown: 'no confirmation by the cut-off',
  rejected: 'rejected, customer still debited',
  cancelled: 'cancelled, customer still debited',
  settled: 'settled',
  refunded: 'refunded to the customer',
};
const advices = (s: State) => s.history.flatMap((h) => (h.advice ? [h.advice] : []));
const reported = (s: State) => s.history.flatMap((h) => h.statementItems ?? []);
// The latest cancellation request or answer for each payment.
const cancellations = (s: State) => {
  const latest = new Map<string, NonNullable<Event['cancellation']>>();
  for (const h of s.history) if (h.cancellation) latest.set(h.cancellation.ref, h.cancellation);
  return latest;
};
const cancellationText = {
  requested: 'sent, no answer yet',
  pending: 'pending (camt.029 PDCR)',
  cancelled: 'cancelled (camt.029 CNCL)',
};
export function sampleItems(l: Lesson, e: Event | undefined, sample: string): Item[] | undefined {
  if (e?.task !== 'statement' || !l.samples) return undefined;
  return (l.samples.find((x) => x.id === sample) ?? l.samples[0]).items;
}
// The chosen statement sample checked against our records. The statement task, Still open,
// the evidence table and the decision table all read this one result.
export function sampleCheck(l: Lesson, b: State, s: State, e: Event | undefined, sample: string) {
  const items = sampleItems(l, e, sample);
  if (!items) return undefined;
  const issues = reconcile(advices(s), items);
  const closing = value(b, 'statement') + items.reduce((n, x) => n + (x.to === 'Sending bank' ? x.amount : -x.amount), 0n);
  const failed = new Map<string, string[]>();
  for (const issue of issues) {
    const [ref, reason] = issue.split(' · ');
    failed.set(ref, [...(failed.get(ref) ?? []), reason]);
  }
  return { items, issues, failed, closing, agrees: closing === value(s, 'nostro') };
}
export function openItems(l: Lesson, b: State, s: State, e: Event | undefined, ctx: Context) {
  const open: OpenItem[] = [];
  const cleared: OpenItem[] = [];
  for (const id of Object.keys(s.gl)) {
    if (!inFlight(l, id)) continue;
    const label = bookName(l, accounts[id].book) + ' · ' + nameOf(l, id);
    if (value(s, id) !== 0n)
      open.push({
        text: label + ' <b>' + native(s, id) + '</b>',
        note:
          l.open?.[id] ??
          (accounts[id].role === 'payable' ? 'Owed until paid or cancelled.' : 'Due to the bank until received.'),
      });
    else if (value(b, id) !== 0n) cleared.push({ text: label + ' ' + native(b, id) + ' → ' + native(s, id) });
  }
  for (const op of Object.values(s.ops)) {
    const before = b.ops[op.ref];
    const text =
      'Payment ' + op.ref + ' · ' + statusText[op.status] + (op.attempt > 1 ? ' · attempt ' + op.attempt : '');
    if (op.status === 'settled' || op.status === 'refunded') {
      if (before?.status !== op.status) cleared.push({ text });
    } else open.push({ text, warn: op.status !== 'pending' });
  }
  const askedBefore = cancellations(b);
  for (const c of cancellations(s).values()) {
    const text = 'Cancellation request for ' + c.ref + ' · ' + cancellationText[c.status];
    if (c.status === 'cancelled') {
      if (askedBefore.get(c.ref)?.status !== 'cancelled') cleared.push({ text });
    } else
      open.push({
        text,
        warn: true,
        note:
          c.status === 'requested'
            ? 'A request does not stop the payment. Only a confirmed cancellation, a rejection or a return allows a refund.'
            : 'Beneficiary has been paid. The correspondent needs Beneficiary’s authority to debit the account, and any money comes back as a pacs.004 return.',
      });
  }
  const matched = new Set(reported(s).map((x) => x.ref));
  for (const x of advices(s))
    if (!matched.has(x.ref))
      open.push({
        text: x.ref + ' · not yet on the correspondent’s statement',
        note: 'Closes when a statement entry matches it by reference, direction and amount.',
      });
  const check = sampleCheck(l, b, s, e, ctx.sample);
  for (const x of reported(s))
    if (!check?.failed.has(x.ref) && !reported(b).some((y) => y.ref === x.ref))
      cleared.push({ text: x.ref + ' · matched on the statement' });
  for (const issue of check?.issues ?? [])
    open.push({
      text: issue,
      warn: true,
      note:
        (check!.agrees ? 'The closing balance agrees, so only the item check finds this. ' : 'The closing balance differs as well. ') +
        'Reconciliation dates it, raises it with the correspondent and tracks it apart from the payment.',
    });
  const receipt = l.cashLocations ? s.history.flatMap((h) => cashItems(h) ?? []) : [];
  if (ctx.wrongCustomer && receipt.length)
    open.push({ text: 'D01 · receipt names Customer, posting names Beneficiary', warn: true, note: 'The cash count and the deposit total can both agree while the wrong customer is credited.' });
  for (const x of ctx.counts) {
    if (x.difference === 0n) continue;
    const size = money(x.difference < 0n ? -x.difference : x.difference);
    open.push({
      text: 'Teller 01 drawer · ' + size + (x.difference < 0n ? ' short' : ' over') + ' at the count after ' + x.at + ' · exception open',
      warn: true,
      note:
        'Booked balances stay as posted until the drawer is balanced. Customer’s account shows ' +
        native(s, 'maya') +
        '. At balancing the bank books the difference to a cash ' +
        (x.difference < 0n ? 'shortage' : 'overage') +
        ' account, so the GL matches the count while it investigates.',
    });
  }
  const owed = customerRecords(s)
    .filter((id) => value(s, id) > 0n)
    .map((id) => bookName(l, ownerBook(id)!) + ' owes ' + details[id].owner + ' <b>' + native(s, id) + '</b>');
  return { open, cleared, owed };
}
export function openPanel(l: Lesson, b: State, s: State, e: Event | undefined, ctx: Context) {
  const { open, cleared, owed } = openItems(l, b, s, e, ctx);
  const list = (xs: OpenItem[], cls: string) =>
    '<ul class="la-items ' +
    cls +
    '">' +
    xs
      .map(
        (x) =>
          '<li class="' +
          (x.warn ? 'warn' : '') +
          '"><span>' +
          x.text +
          '</span>' +
          (x.note ? '<small>' + x.note + '</small>' : '') +
          '</li>'
      )
      .join('') +
    '</ul>';
  return (
    (open.length ? list(open, 'open') : '<p class="la-hint">Nothing in flight at this step.</p>') +
    (cleared.length ? '<h4>Cleared at this step</h4>' + list(cleared, 'cleared') : '') +
    (owed.length ? '<h4>Owed to customers</h4><p class="la-owed">' + owed.join('<br>') + '</p>' : '')
  );
}

// ── Evidence ────────────────────────────────────────────────────────────
// Stages are rows and payments are columns, so one or two payments fit beside Still open.
export function evidenceTrail(l: Lesson, s: State, e: Event | undefined, failed = new Map<string, string[]>()) {
  if (!l.proofs) return '';
  const held = new Map<string, string>();
  for (const h of s.history) for (const [ref, stage, doc] of h.marks ?? []) held.set(ref + '|' + stage, doc);
  const fresh = new Set((e?.marks ?? []).map(([ref, stage]) => ref + '|' + stage));
  const head = ['Stage', ...l.proofs.refs.map(([, label]) => label)];
  const rows = l.proofs.stages.map(([key, stage]) => ({
    cells: [
      { html: stage, label: 'Stage', cls: 'la-c-account' },
      ...l.proofs!.refs.map(([ref, label, skip]) => {
        if (skip?.includes(key)) return { html: '<span class="la-muted">Does not apply</span>', label: label.split(' · ')[0], cls: 'la-missing' };
        const doc = held.get(ref + '|' + key);
        const now = fresh.has(ref + '|' + key);
        const bad = key === 'statement' && doc ? failed.get(ref) : undefined;
        if (bad) return { html: '<b class="la-bad">camt.053 · ' + bad.join(', ') + '</b>', label: label.split(' · ')[0], cls: 'la-held' };
        return {
          html: doc ? (now ? '<b>' + doc + '</b>' : doc) : '<span class="la-muted">Not yet</span>',
          label: label.split(' · ')[0],
          cls: doc ? (now ? 'la-held la-fresh' : 'la-held') : 'la-missing',
        };
      }),
    ] as Cell[],
  }));
  return grid(head, rows, 'Evidence held for each payment', 'la-cards la-trail-table', 0);
}
export function decisions(l: Lesson, s: State, failed = new Map<string, string[]>()) {
  const op = Object.values(s.ops).at(-1);
  if (!op || !l.stages.some((x) => x.knows)) return '';
  const st = op.status;
  const asked = cancellations(s).get(op.ref);
  const definitive = st === 'rejected' || st === 'cancelled';
  // Checks that stay open on their own once the payment itself is proven.
  const separate = [
    failed.has(op.ref) && 'the statement break',
    asked && asked.status !== 'cancelled' && 'the cancellation request',
  ].filter((x): x is string => !!x);
  const rows: [string, string, string][] = [
    [
      'Wait',
      'No definitive outcome yet, and the tracker shows the payment in progress',
      st === 'pending' || st === 'unknown' ? 'Justified now' : 'Not needed',
    ],
    [
      'Request cancellation',
      'Customer’s instruction, sent as a camt.056 quoting the UETR. The request alone settles nothing',
      asked
        ? asked.status === 'requested'
          ? 'Sent · no answer yet'
          : 'Answered · ' + (asked.status === 'pending' ? 'pending (PDCR)' : 'cancelled (CNCL)')
        : st === 'pending' || st === 'unknown'
          ? 'Allowed'
          : st === 'settled'
            ? 'Only as a refund request, with Beneficiary’s consent'
            : 'Not needed',
    ],
    [
      'Resend',
      'A rejection or confirmed cancellation of the last attempt, and corrected details',
      definitive
        ? 'Allowed'
        : st === 'settled' || st === 'refunded'
          ? 'Not needed'
          : 'Blocked · no rejection or cancellation on file',
    ],
    [
      'Refund',
      'A rejection or confirmed cancellation with no debit on the statement, or the money returned',
      definitive
        ? 'Allowed'
        : st === 'refunded'
          ? 'Done'
          : st === 'settled'
            ? 'Not allowed · payment settled'
            : 'Blocked · no rejection or cancellation on file',
    ],
    [
      'Close',
      'Debit notification or statement entry, with the credit confirmation; or a completed refund',
      st === 'settled' || st === 'refunded'
        ? 'Allowed' +
          (separate.length
            ? ' · ' + separate.join(' and ') + (separate.length > 1 ? ' stay open on their own' : ' stays open on its own')
            : '')
        : 'Blocked · outcome not proven',
    ],
  ];
  return (
    '<h4>What each next step needs</h4>' +
    table(['Action', 'Evidence needed', 'Now'], rows.map((r) => [...r]), 'Decision evidence for ' + op.ref, 'la-cards la-stack')
  );
}

// ── Tasks ───────────────────────────────────────────────────────────────
export function receiptTask(l: Lesson, s: State, wrongCustomer: boolean) {
  const tickets = s.history.flatMap((h) => cashItems(h) ?? []);
  if (!tickets.length) return '';
  const itemText = (x: CashItem) =>
    nameOf(l, x.customer) +
    ' · ' +
    (x.customerChange < 0n ? 'Dr ' : 'Cr ') +
    money(x.customerChange < 0n ? -x.customerChange : x.customerChange, x.currency);
  const rows = tickets.map(({ voucher, entry }, i) => {
    const sample = i === 0 && wrongCustomer ? { ...entry, customer: 'leo' } : entry;
    const issues = matchCashItem(voucher, sample);
    return [
      voucher.ref + ' · ' + details[voucher.customer].owner + (voucher.customerChange < 0 ? ' withdraws ' : ' deposits ') + money(voucher.customerChange < 0n ? -voucher.customerChange : voucher.customerChange, voucher.currency),
      sample.customer === 'leo' ? 'Beneficiary’s account · Cr ' + money(sample.customerChange, sample.currency) : itemText(sample),
      issues.length ? '<b class="la-bad">' + issues.join(', ') + '</b>' : 'Matched',
    ];
  });
  return (
    '<label class="la-field">Posting extract <select id="la-cash-sample"><option value="posted">As posted</option><option value="other" ' +
    (wrongCustomer ? 'selected' : '') +
    '>Example error · credited to Beneficiary</option></select></label>' +
    table(['Voucher', 'Customer posting', 'Check'], rows, 'Vouchers matched to customer postings', 'la-cards la-stack') +
    (wrongCustomer
      ? '<p class="la-check-status warn">The amount agrees with cash on hand and with the deposit total. Only the name on the posting is wrong. This sample changes the extract, not the books.</p>'
      : '')
  );
}
export function statementTask(l: Lesson, b: State, s: State, e: Event, sample: string) {
  const check = sampleCheck(l, b, s, e, sample);
  if (!check) return '';
  const { items, issues, closing } = check;
  const expected = advices(s);
  const line = (x: Item) => x.ref + ' · ' + (x.to === 'Sending bank' ? 'credit ' : 'debit ') + money(x.amount, x.currency);
  const refs = [...new Set([...expected, ...items].map((x) => x.ref))];
  const rows = refs.map((ref) => {
    const a = expected.find((x) => x.ref === ref);
    const r = items.filter((x) => x.ref === ref);
    const bad = check.failed.get(ref);
    return [
      a ? line(a) : '—',
      r.length ? r.map(line).join('<br>') : '—',
      bad ? '<b class="la-bad">' + bad.join(', ') + '</b>' : 'Matched',
    ];
  });
  const nostro = value(s, 'nostro');
  return (
    '<label class="la-field">Statement sample <select id="la-sample">' +
    l.samples!.map((x) => '<option value="' + x.id + '" ' + (x.id === sample ? 'selected' : '') + '>' + x.label + '</option>').join('') +
    '</select></label>' +
    table(['Expected from our books', 'On the statement', 'Item check'], rows, 'Statement entries matched to our records', 'la-cards la-stack') +
    '<div class="la-checks"><p class="la-check-status ' +
    (closing === nostro ? '' : 'warn') +
    '">Balance check · statement ' +
    money(closing, 'USD') +
    ', Nostro ' +
    money(nostro, 'USD') +
    (closing === nostro ? ' · agrees' : ' · differs') +
    '</p><p class="la-check-status ' +
    (issues.length ? 'warn' : '') +
    '">Item check · ' +
    (issues.length ? issues.length + ' exception' + (issues.length === 1 ? '' : 's') : 'all entries match') +
    '</p></div>'
  );
}

// ── More views ──────────────────────────────────────────────────────────
const signed = (n: bigint, id: string) => (n > 0n ? '+' : '') + money(n, definition(id).currency);
export function balances(l: Lesson, b: State, s: State, book: Book) {
  const ids = Object.keys(s.gl).filter((id) => accounts[id].book === book);
  const rows = (keys: string[]) =>
    keys.map((id) => [nameOf(l, id), classLabel(id), native(b, id), signed(value(s, id) - value(b, id), id), native(s, id)]);
  const dimensions = ['Account', 'Class', 'Before', 'Change', 'After'];
  const memos = Object.keys(s.records).filter((id) => ownerBook(id) === book || (!details[id].control && book === 'alder'));
  return (
    table(dimensions, rows(ids), 'General ledger positions') +
    (memos.length
      ? '<h4>Customer, custody and evidence records</h4><p class="la-hint">These records explain who owns a balance or where cash sits. They are not added to the GL totals.</p>' +
        table(dimensions, rows(memos), 'Supporting records')
      : '')
  );
}
export function tAccount(l: Lesson, s: State, id: string) {
  const meta = accounts[id];
  if (!meta) return '';
  const side = normalSide(roleClass[meta.role]);
  const items: { name: string; side: string; amount: bigint }[] = [];
  if (l.opening.gl[id]) items.push({ name: 'Opening', side, amount: l.opening.gl[id] });
  for (const e of s.history)
    for (const j of e.journals)
      for (const line of j.lines)
        if (line.account === id) items.push({ name: e.title, side: line.side, amount: line.amount });
  return (
    '<div class="la-t">' +
    ['Dr', 'Cr']
      .map(
        (d) =>
          '<div><b>' +
          (d === 'Dr' ? 'Debit · left' : 'Credit · right') +
          '</b>' +
          (items
            .filter((i) => i.side === d)
            .map((i) => '<p>' + i.name + ' <strong>' + money(i.amount, meta.currency) + '</strong></p>')
            .join('') || '<p>—</p>') +
          '</div>'
      )
      .join('') +
    '</div><p class="la-hint">Closing ' +
    money(s.gl[id], meta.currency) +
    (s.gl[id] ? ' ' + side : '') +
    '</p>'
  );
}
export function financials(l: Lesson, b: State, s: State, book: Book) {
  const x = report(b, book),
    y = report(s, book);
  const data: [string, bigint, bigint, string][] = [
    ['Assets', x.asset, y.asset, 'asset'],
    ['Liabilities', x.liability, y.liability, 'liability'],
    ['Equity including current profit', x.closingEquity, y.closingEquity, 'equity'],
    ['Income', x.income, y.income, 'income'],
    ['Expenses', x.expense, y.expense, 'expense'],
    ['Period profit', x.profit, y.profit, 'equity'],
  ];
  const rows = data.map(([name, before, after, cls]) => [
    '<span class="la-class ' + cls + '">' + name + '</span>',
    money(before),
    money(after),
    money(after - before),
  ]);
  const banks = [...new Set(Object.keys(s.gl).map((id) => accounts[id].book))];
  const comparison =
    banks.length > 1
      ? '<h4>All entities at this step</h4>' +
        table(
          ['Entity', 'Assets', 'Liabilities', 'Equity', 'Profit'],
          banks.map((bank) => {
            const r = report(s, bank);
            return [bookName(l, bank), money(r.asset), money(r.liability), money(r.closingEquity), money(r.profit)];
          }),
          'All entities in GBP at this step'
        )
      : '';
  return (
    '<div class="la-equation"><span>' +
    money(y.asset) +
    '<small>Assets</small></span><i>=</i><span>' +
    money(y.liability) +
    '<small>Liabilities</small></span><i>+</i><span>' +
    money(y.closingEquity) +
    '<small>Equity</small></span></div>' +
    table(['GBP reporting view', 'Before', 'After', 'Change'], rows, 'Balance sheet and profit and loss') +
    comparison +
    '<h4>Trial balance</h4>' +
    trial(l, s, book)
  );
}
function trial(l: Lesson, s: State, book: Book) {
  let dr = 0n,
    cr = 0n;
  const rows = Object.entries(s.gl)
    .filter(([id]) => accounts[id].book === book)
    .map(([id, n]) => {
      const a = accounts[id],
        left = normalSide(roleClass[a.role]) === 'Dr',
        gbp = reporting(n, a.currency);
      if (left) dr += gbp;
      else cr += gbp;
      return [nameOf(l, id), left ? money(gbp) : '—', left ? '—' : money(gbp)];
    });
  rows.push(['Total', money(dr), money(cr)]);
  return table(['GL balance in GBP', 'Debit', 'Credit'], rows, 'Trial balance');
}
export function controls(l: Lesson, s: State) {
  const lines: string[] = [];
  const controlIds = new Set(
    Object.keys(s.records)
      .map((id) => details[id].control)
      .filter((x): x is string => !!x)
  );
  for (const id of controlIds) {
    const sum = Object.keys(s.records)
      .filter((k) => details[k].control === id)
      .reduce((v, k) => v + s.records[k], 0n);
    lines.push(
      bookName(l, accounts[id].book) + ' · ' + nameOf(l, id) + ' ' + native(s, id) + ' · records ' + money(sum, accounts[id].currency) + (sum === s.gl[id] ? ' · agrees' : ' · differs')
    );
  }
  for (const [a, b] of l.pairs)
    lines.push(
      bookName(l, accounts[a].book) + ' · ' + nameOf(l, a) + ' ' + native(s, a) + ' · ' + bookName(l, ownerBook(b)!) + ' · ' + nameOf(l, b) + ' ' + native(s, b) + (value(s, a) === value(s, b) ? ' · agrees' : ' · differs')
    );
  if ('statement' in s.records)
    lines.push('Correspondent statement ' + native(s, 'statement') + ' · Nostro ' + native(s, 'nostro'));
  return '<h4>Controls at this step</h4><ul class="la-list">' + lines.map((x) => '<li>' + x + '</li>').join('') + '</ul>';
}
