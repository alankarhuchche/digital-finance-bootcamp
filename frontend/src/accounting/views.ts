import {
  accounts,
  decimal,
  details,
  definition,
  roleClass,
  bookNames,
  value,
  money,
  normalSide,
  reporting,
} from './model.ts';
import { report, reconcile, movement } from './engine.ts';
import { drawing } from './art.ts';
import { cashCount, cashItems, matchCashItem } from './cash-controls.ts';
import type { CashItem } from './cash-controls.ts';
import type { Book, Currency, Lesson, State, Event, Item, Side } from './model.ts';
const human = (k: string) => k.charAt(0).toUpperCase() + k.slice(1);
export const classLabel = (id: string) =>
  accounts[id]
    ? '<span class="la-class ' +
      roleClass[accounts[id].role] +
      '">' +
      human(roleClass[accounts[id].role]) +
      '</span>'
    : '<span class="la-class detail">Detail</span>';
const native = (s: State, id: string) => money(value(s, id), definition(id).currency);
export function diagram(l: Lesson, b: State, s: State, e?: Event, animateMovement = false) {
  const m = movement(b, s, e);
  const markers = s.history.findLast((step) => step.scene)?.scene ?? l.markers;
  const nodes = markers
    .map((node) => {
      const d = definition(node.ref);
      const glow = m && (node.id === m.from || node.id === m.to);
      return (
        '<div class="la-node' +
        (glow ? ' active' : '') +
        (glow && animateMovement ? ' arriving' : '') +
        '">' +
        drawing(node.icon, node.ref === 'wallet' && value(s, 'wallet') > 0n) +
        '<strong>' +
        node.name +
        '</strong><span>' +
        native(s, node.ref) +
        '</span><small>' +
        (l.cashLocations?.includes(node.ref) ? 'Expected · ' + d.name : d.name) +
        '</small></div>'
      );
    })
    .join('');
  const caption = m
    ? m.label + ' · ' + money(m.amount, definition(m.ref).currency)
    : e?.journals.length
      ? 'Accounting entry · no external transfer'
      : e
        ? 'No transfer of value at this step'
        : 'Opening balances';
  const edge = m
    ? markers.find((x) => x.id === m.from)?.name + ' → ' + markers.find((x) => x.id === m.to)?.name
    : l.cashLocations
      ? 'Customer and branch locations'
      : 'Ownership and account records';
  const centre = (id: string) =>
    ((markers.findIndex((node) => node.id === id) + 0.5) * 100) / markers.length;
  const path = m ? ' style="--from:' + centre(m.from) + '%;--to:' + centre(m.to) + '%"' : '';
  const route = m
    ? '<i aria-hidden="true" class="la-route' + (animateMovement ? ' revealed' : '') + '"' + path + '></i>'
    : '';
  const cashBooks = l.cashLocations
    ? '<div class="la-book-link"><div><span class="la-label">Customer subledger</span><strong>Customer’s account <b>' +
      native(s, 'maya') +
      '</b></strong></div><div><span class="la-label">Bank general ledger</span><strong>Customer deposits <b>' +
      native(s, 'deposits') +
      '</b></strong></div><p>Customer’s balance is included in the deposit control. Both records describe the same obligation.</p></div>'
    : '';
  return (
    '<figure class="la-map"><figcaption><span class="la-label">' +
    (l.cashLocations ? 'Physical cash · custody' : 'Flow of value') +
    '</span><span class="la-map-state">' +
    (e ? e.id : 'Opening') +
    '</span></figcaption><div class="la-nodes">' +
    route +
    nodes +
    '</div><div class="la-flow' +
    (m ? ' moving' : '') +
    '"><i aria-hidden="true"></i><b>' +
    caption +
    '</b><span>' +
    edge +
    '</span></div></figure>' +
    cashBooks
  );
}
function table(head: string[], rows: string[][], caption: string) {
  return (
    '<div class="la-table-wrap" tabindex="0" role="region" aria-label="' +
    caption +
    '"><table><caption class="la-sr">' +
    caption +
    '</caption><thead><tr>' +
    head.map((c) => '<th scope="col">' + c + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows
      .map(
        (r) =>
          '<tr>' +
          r.map((c, i) => (i ? '<td>' + c + '</td>' : '<th scope="row">' + c + '</th>')).join('') +
          '</tr>'
      )
      .join('') +
    '</tbody></table></div>'
  );
}
const signed = (n: bigint, id: string) => (n > 0n ? '+' : '') + money(n, definition(id).currency);
export interface PostingRow {
  accountId: string;
  account: string;
  accountClass: string;
  entity: string;
  side: Side;
  amount: bigint;
  currency: Currency;
  opening?: bigint;
  resulting?: bigint;
  allocation?: string;
}
// One row per posting. Opening and resulting balances come from the same running
// balances the engine uses, so a repeated account in one journal is shown in order.
export function journalRows(e: Event, before?: State, after?: State) {
  void after;
  return e.journals.map((j) => {
    const running: Record<string, bigint> = {};
    const rows: PostingRow[] = j.lines.map((l) => {
      const a = accounts[l.account];
      const normal = normalSide(roleClass[a.role]);
      const opening =
        l.account in running ? running[l.account] : before ? value(before, l.account) : undefined;
      const resulting =
        opening === undefined ? undefined : opening + (l.side === normal ? l.amount : -l.amount);
      if (resulting !== undefined) running[l.account] = resulting;
      const nativeSign = l.side === normal ? 1n : -1n;
      const allocation = e.changes.find(
        (d) => details[d.record].control === l.account && d.amount === nativeSign * l.amount
      );
      return {
        accountId: l.account,
        account: a.name,
        accountClass: classLabel(l.account),
        entity: bookNames[a.book],
        side: l.side,
        amount: l.amount,
        currency: a.currency,
        opening,
        resulting,
        allocation: allocation ? details[allocation.record].name : undefined,
      };
    });
    return { book: j.book, rows };
  });
}

// Count result for the reconciliation form. A difference is an open exception, and the
// booked balances stay as recorded until someone explains it.
export function countResult(diff: bigint | undefined, currency: Currency) {
  if (diff === undefined) return 'Awaiting a physical count.';
  if (diff === 0n) return 'Count matches the register.';
  const amount = money(diff < 0n ? -diff : diff, currency);
  const side = diff < 0n ? 'short' : 'over';
  return (
    amount +
    ' ' +
    side +
    '. Exception open: booked balances stay as recorded until the difference is explained.'
  );
}

export function journals(e?: Event, before?: State, after?: State) {
  if (!e?.journals.length)
    return (
      '<p class="la-empty">' +
      (e
        ? 'This step records information. The bank has no new debit or credit to post.'
        : 'The journal is empty. Step through the transaction to see its first debit and credit.') +
      '</p>'
    );
  return journalRows(e, before, after)
    .map(({ book, rows: postings }) => {
      const multi = postings.some((p) => p.currency === 'USD');
      const rows = postings.map((p) => [
        p.account +
          (p.allocation ? '<small class="la-allocation">' + p.allocation + '</small>' : '') +
          '<small class="la-class">' +
          p.accountClass +
          '</small>',
        p.entity,
        p.side === 'Dr' ? money(p.amount, p.currency) : '—',
        p.side === 'Cr' ? money(p.amount, p.currency) : '—',
        p.opening === undefined ? '—' : money(p.opening, p.currency),
        p.resulting === undefined ? '—' : money(p.resulting, p.currency),
        ...(multi ? [p.side + ' ' + money(reporting(p.amount, p.currency))] : []),
      ]);
      return (
        '<h4>' +
        bookNames[book] +
        ' · General ledger</h4>' +
        table(
          [
            'Account',
            'Entity',
            'Debit',
            'Credit',
            'Opening balance',
            'Resulting balance',
            ...(multi ? ['Booked GBP'] : []),
          ],
          rows,
          'Journal for ' + bookNames[book]
        )
      );
    })
    .join('');
}
export function balances(b: State, s: State, book: Book) {
  const ids = Object.keys(s.gl).filter((id) => accounts[id].book === book);
  const rows = (keys: string[]) =>
    keys.map((id) => [
      definition(id).name,
      classLabel(id),
      native(b, id),
      signed(value(s, id) - value(b, id), id),
      native(s, id),
    ]);
  const dimensions = ['Account', 'Class', 'Before', 'Change', 'After'];
  const memos = Object.keys(s.records).filter(
    (id) => !details[id].control || accounts[details[id].control!].book === book
  );
  return (
    table(dimensions, rows(ids), 'General ledger positions') +
    (memos.length
      ? '<h4>Customer and evidence records</h4><p class="la-hint">These records explain ownership or report a balance. They are excluded from the GL totals.</p>' +
        table(dimensions, rows(memos), 'Supporting records')
      : '')
  );
}
export function tAccount(s: State, l: Lesson, id: string) {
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
export function financials(b: State, s: State, book: Book) {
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
      ? '<h4>Positions across the books</h4>' +
        table(
          ['Entity', 'Assets', 'Liabilities', 'Equity', 'Profit'],
          banks.map((bank) => {
            const r = report(s, bank);
            return [
              bookNames[bank],
              money(r.asset),
              money(r.liability),
              money(r.closingEquity),
              money(r.profit),
            ];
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
    table(
      ['GBP reporting view', 'Before', 'After', 'Change'],
      rows,
      'Balance sheet and profit and loss'
    ) +
    comparison +
    '<details><summary>Trial balance</summary>' +
    trial(s, book) +
    '</details>'
  );
}
function trial(s: State, book: Book) {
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
      return [a.name, left ? money(gbp) : '—', left ? '—' : money(gbp)];
    });
  rows.push(['Total', money(dr), money(cr)]);
  return table(['GL balance in GBP', 'Debit', 'Credit'], rows, 'Trial balance');
}
export function evidence(
  l: Lesson,
  s: State,
  e: Event | undefined,
  fault: string,
  counts: Record<string, bigint>,
  wrongCustomer: boolean
) {
  const lines: string[] = [
    e?.evidence ?? 'Opening positions checked against each book and its control accounts.',
  ];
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
      accounts[id].name +
        ' ' +
        native(s, id) +
        ' · supporting records ' +
        money(sum, accounts[id].currency) +
        '.'
    );
  }
  for (const [a, b] of l.pairs)
    lines.push(
      accounts[a].name +
        ' ' +
        native(s, a) +
        ' agrees with ' +
        (accounts[b]
          ? bookNames[accounts[b].book] + '’s ' + accounts[b].name.toLowerCase()
          : details[b].name.toLowerCase()) +
        '.'
    );
  if ('statement' in s.records) {
    for (const [a, b] of [
      ['statement', 'nostro'],
      ['fundStmt', 'funding'],
    ]) {
      const diff = value(s, b) - value(s, a);
      lines.push(
        details[a].name +
          ' ' +
          native(s, a) +
          ' · ' +
          (diff
            ? 'awaiting statement for a net movement of ' + money(diff, 'USD')
            : 'matches the GL mirror') +
          '.'
      );
    }
  }
  const op = Object.values(s.ops).at(-1);
  const owe = Object.entries(s.gl)
    .filter(([id, v]) => roleClass[accounts[id].role] === 'liability' && v > 0n)
    .map(([id]) => bookNames[accounts[id].book] + ' · ' + accounts[id].name + ' ' + native(s, id));
  return (
    '<p class="la-check-status ' +
    (op && ['pending', 'unknown', 'rejected'].includes(op.status) ? 'warn' : '') +
    '">' +
    (op
      ? 'Payment ' + op.ref + ' · ' + op.status + ' · attempt ' + op.attempt
      : 'Evidence at this step') +
    '</p><ul class="la-list">' +
    lines.map((x) => '<li>' + x + '</li>').join('') +
    '</ul><h4>Who is still owed money?</h4><p>' +
    (owe.join('<br>') || 'No outstanding liability in these opening books.') +
    '</p>' +
    (l.cashLocations ? branchEvidence(l, s, counts, wrongCustomer) : '') +
    (l.id === 'exceptions' ? mismatch(fault) : '')
  );
}
export function mismatch(fault: string) {
  const refs: Item[] = [
    { ref: 'P-41', from: 'Customer', to: 'Beneficiary', amount: 4000n, currency: 'GBP' },
    { ref: 'P-42', from: 'Customer', to: 'Ana', amount: 6000n, currency: 'GBP' },
  ];
  const actual = refs.map((x) => ({ ...x }));
  if (fault === 'amount') {
    actual[0].amount = 6000n;
    actual[1].amount = 4000n;
  }
  if (fault === 'owner') {
    actual[0].to = 'Ana';
  }
  if (fault === 'duplicate') {
    actual[1].ref = 'P-41';
  }
  const issues = reconcile(refs, actual);
  return (
    '<h4>Can two wrong statements close at £100?</h4><p class="la-hint">A separate two-payment exercise. Both statements total £100. Match the identifiers and beneficiaries.</p><label class="la-field">Statement sample <select id="la-fault">' +
    [
      ['clean', 'Correct entries'],
      ['amount', 'Swapped amounts'],
      ['owner', 'Wrong beneficiary'],
      ['duplicate', 'Duplicate and missing reference'],
    ]
      .map(
        ([v, t]) =>
          '<option value="' + v + '" ' + (v === fault ? 'selected' : '') + '>' + t + '</option>'
      )
      .join('') +
    '</select></label>' +
    table(
      ['Expected', 'Reported'],
      refs.map((r, i) => [
        r.ref + ' · ' + r.to + ' · ' + money(r.amount),
        actual[i].ref + ' · ' + actual[i].to + ' · ' + money(actual[i].amount),
      ]),
      'Item-level matching example'
    ) +
    '<p class="la-check-status ' +
    (issues.length ? 'warn' : '') +
    '">' +
    (issues.join('<br>') || 'Both references, amounts and beneficiaries match.') +
    '</p>'
  );
}

function branchEvidence(
  l: Lesson,
  s: State,
  observations: Record<string, bigint>,
  wrongCustomer: boolean
) {
  const tickets = s.history.flatMap((e) => cashItems(e) ?? []);
  const itemText = (x: CashItem) =>
    details[x.customer].name +
    ' · ' +
    (x.customerChange < 0n ? 'Dr ' : 'Cr ') +
    money(x.customerChange < 0n ? -x.customerChange : x.customerChange, x.currency);
  const canChangeExtract = l.id === 'fundamentals' && tickets.length > 0;
  const items = tickets.map(({ voucher, entry }) => {
    const sample = canChangeExtract && wrongCustomer ? { ...entry, customer: 'leo' } : entry;
    const issues = matchCashItem(voucher, sample);
    return [
      voucher.ref + ' · ' + details[voucher.location].name,
      details[voucher.customer].owner +
        ' · ' +
        (voucher.customerChange < 0n ? 'withdraws ' : 'deposits ') +
        money(
          voucher.customerChange < 0n ? -voucher.customerChange : voucher.customerChange,
          voucher.currency
        ),
      itemText(sample),
      issues.join(', ') || 'Matched',
    ];
  });
  const receiptProof =
    '<h4>Which customer was credited or debited?</h4>' +
    (items.length
      ? (canChangeExtract
          ? '<label class="la-field">Customer posting extract <select id="la-cash-sample"><option value="posted">As posted</option><option value="other" ' +
            (wrongCustomer ? 'selected' : '') +
            '>Example error · credited to Beneficiary</option></select></label>'
          : '') +
        table(
          ['Ticket / location', 'Counter voucher', 'Customer posting', 'Check'],
          items,
          'Cash voucher matched to customer detail'
        ) +
        (canChangeExtract && wrongCustomer
          ? '<p class="la-check-status warn">The amount still agrees with the cash and deposit control totals. The voucher names Customer and the sample extract credits Beneficiary. Changing this sample leaves the booked journal intact.</p>'
          : '')
      : '<p class="la-hint">The first counter voucher appears when cash changes hands.</p>');
  const locations = l.cashLocations!.filter(
    (id, index) => index === 0 || s.history.some((e) => e.changes.some((c) => c.record === id))
  );
  const forms = locations.map((location) => {
    const proof = cashCount(l, s, location, observations[location]);
    const currency = details[location].currency;
    const name = location === 'till' ? 'Teller 01 drawer' : 'Branch vault';
    const diff = proof.difference;
    const result = countResult(diff, currency);
    return (
      '<section class="la-cash-count"><h5>' +
      name +
      ' · ' +
      currency +
      '</h5><p>Opening ' +
      money(proof.opening, currency) +
      ' · net recorded movement ' +
      (proof.movement > 0n ? '+' : '') +
      money(proof.movement, currency) +
      ' · expected <b>' +
      money(proof.expected, currency) +
      '</b></p><form class="la-count-form la-field" data-location="' +
      location +
      '"><label for="la-count-' +
      location +
      '">Physical count (' +
      currency +
      ')</label><input id="la-count-' +
      location +
      '" inputmode="decimal" aria-describedby="la-count-result-' +
      location +
      '" value="' +
      (proof.observed === undefined ? '' : decimal(proof.observed)) +
      '"><button class="la-edit" type="submit">Compare count</button></form><p role="status" id="la-count-result-' +
      location +
      '" class="la-check-status ' +
      (diff !== undefined && diff !== 0n ? 'warn' : '') +
      '">' +
      result +
      (diff !== undefined && diff !== 0n
        ? ' Recount and investigate. Customer’s balance stays as booked.'
        : '') +
      '</p></section>'
    );
  });
  return (
    receiptProof +
    '<h4>Does the physical cash agree?</h4><p class="la-hint">Enter a separate count of the notes and coins at this point in the branch day. You can try a short or over count. Comparing evidence creates no journal.</p>' +
    forms.join('')
  );
}
