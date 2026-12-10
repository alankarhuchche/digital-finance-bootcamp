import './lab.css';
import { writeHistory } from '../utils/navigation.ts';
import { aliases, chapterIndex, course } from './course.ts';
import { accounts, money, decimal, parseAmount, symbol, value } from './model.ts';
import type { Book, Lesson } from './model.ts';
import { apply, replay } from './engine.ts';
import { cashCount } from './cash-controls.ts';
import {
  balances,
  bookName,
  controls,
  countPanel,
  decisions,
  diagram,
  evidenceTrail,
  financials,
  nameOf,
  openingBook,
  openPanel,
  postings,
  receiptTask,
  sampleCheck,
  statementTask,
  subledger,
  tAccount,
} from './views.ts';
import type { CountException } from './views.ts';
import { sources } from './sources.ts';
import { glyph } from './art.ts';

/** Every chapter's text, for the page assistant: the lab itself shows one step at a time. */
export function chapterTexts(): { heading: string; body: string }[] {
  return course.map((chapter, i) => {
    const lessons = chapter.variants.map((variant) => chapter.build(chapter.start, variant));
    const texts = lessons.flatMap((l) => [l.intro, l.assumptions, ...l.stages.map((s) => s.text), l.why, ...l.notes.map((n) => n.join(': '))]);
    return { heading: 'Chapter ' + (i + 1) + ': ' + lessons[0].title, body: [...new Set(texts)].join('\n') };
  });
}
// Reader-facing names for each chapter's variants. The first is the default.
const variantLabels: Record<string, [string, [string, string][]]> = {
  exceptions: [
    'What comes back after the cut-off',
    [
      ['late', 'A late confirmation'],
      ['refund', 'A rejection, then a refund'],
      ['retry', 'A rejection, then a corrected resend'],
      ['cancel', 'A cancellation request, then a refund'],
      ['recall', 'A cancellation request that arrives too late'],
    ],
  ],
  fx: [
    'Customer quote',
    [
      ['standard', 'Standard · $1.20 per £1'],
      ['preferential', 'Preferential · $1.30 per £1'],
    ],
  ],
};
// What the ledger says when a reader tries to act before the evidence allows it.
const refusals: Record<string, [string, string]> = {
  retry: [
    'Try a resend now',
    'Refused. No rejection or confirmed cancellation of attempt 1 is on file, so the correspondent may still pay it. A resend now could pay Beneficiary twice.',
  ],
  refund: [
    'Try a refund now',
    'Refused. No rejection, confirmed cancellation or return is on file. A refund now could leave Customer refunded and Beneficiary paid.',
  ],
};
const groups: [string, string][] = [
  ['core', 'Core transactions'],
  ['further', 'Further topics'],
];
const pad = (n: number) => String(n).padStart(2, '0');

export function mountLab(root: HTMLElement, signal?: AbortSignal) {
  const requested = () =>
    location.hash.startsWith('#chapter-')
      ? location.hash.slice('#chapter-'.length)
      : new URLSearchParams(location.search).get('chapter');
  let ci = Math.max(0, chapterIndex(requested()));
  let amount = course[ci].start,
    variant = course[ci].variants[0],
    cursor = 0,
    lens = 'balances',
    selectedBook: Book = 'alder',
    selectedAccount = '',
    answer = -1,
    comparison = 'previous',
    chapterMenu = false,
    wrongCustomer = false,
    sample = '',
    trial = '';
  const countsByStep = new Map<number, Record<string, bigint>>();
  const openSections = new Set<string>();
  root.innerHTML = '<div class="accounting-lab"></div>';
  const shell = root.querySelector<HTMLElement>('.accounting-lab')!;
  const current = () => course[ci].build(amount, variant);
  // An old chapter id opens the renamed chapter, and the address is corrected in place.
  function canonicalUrl() {
    const asked = requested();
    if (!asked || !aliases[asked] || location.protocol === 'file:') return;
    const url = new URL(location.href);
    url.searchParams.set('chapter', course[ci].id);
    url.hash = '';
    writeHistory(url, 'replace');
  }
  canonicalUrl();
  function resetStep() {
    wrongCustomer = false;
    sample = '';
    trial = '';
  }
  function jump(index: number, updateUrl = true, historyMode: 'push' | 'replace' = 'push') {
    ci = index;
    amount = course[ci].start;
    variant = course[ci].variants[0];
    cursor = 0;
    selectedBook = 'alder';
    selectedAccount = '';
    answer = -1;
    comparison = 'previous';
    chapterMenu = false;
    openSections.clear();
    countsByStep.clear();
    resetStep();
    const url = new URL(location.href);
    if (updateUrl && url.protocol !== 'file:') {
      url.searchParams.set('chapter', course[ci].id);
      url.hash = '';
      writeHistory(url, historyMode);
    }
  }
  // Count differences found at this step or earlier stay open.
  function countExceptions(l: Lesson): CountException[] {
    const found: CountException[] = [];
    for (const [step, counts] of countsByStep) {
      if (step > cursor) continue;
      const at = step ? l.stages[step - 1].title : 'Opening';
      for (const [location, observed] of Object.entries(counts)) {
        const difference = cashCount(l, replay(l, step), location, observed).difference!;
        found.push({ at, location, difference });
      }
    }
    return found;
  }
  let previousCursor = 0;
  let previousChapter = ci;
  function render(focus?: string) {
    // A forward step gets a short highlight. Going back, or reduced motion, shows the same settled state.
    const flash = ci === previousChapter && cursor > previousCursor;
    previousCursor = cursor;
    previousChapter = ci;
    const l = current(),
      s = replay(l, cursor),
      b = replay(l, Math.max(cursor - 1, 0)),
      e = cursor ? l.stages[cursor - 1] : undefined;
    const ctx = { counts: countExceptions(l), sample: sample || l.samples?.[0].id || '', wrongCustomer };
    const books = [...new Set(Object.keys(s.gl).map((id) => accounts[id].book))];
    if (!books.includes(selectedBook)) selectedBook = books[0];
    const ids = Object.keys(s.gl).filter((id) => accounts[id].book === selectedBook);
    if (!ids.includes(selectedAccount)) selectedAccount = ids[0];
    const detail = (key: string, summary: string, body: string, cls = '') =>
      '<details data-keep="' +
      key +
      '" class="' +
      cls +
      '" ' +
      (openSections.has(key) ? 'open' : '') +
      '><summary>' +
      summary +
      '</summary>' +
      body +
      '</details>';
    const stageTitles = ['Opening', ...l.stages.map((st) => st.title)];

    // ── Chapter navigation
    const nav = groups
      .map(
        ([group, label]) =>
          '<h3>' +
          label +
          '</h3><nav aria-label="' +
          label +
          '">' +
          course
            .map((c, i) =>
              c.group === group
                ? '<button type="button" id="la-ch-' +
                  i +
                  '" data-ch="' +
                  i +
                  '" ' +
                  (ci === i ? 'aria-current="page"' : '') +
                  '><span>' +
                  pad(i + 1) +
                  '</span>' +
                  c.name +
                  '</button>'
                : ''
            )
            .join('') +
          '</nav>'
      )
      .join('');

    // ── Transaction controls
    const variants = variantLabels[l.id];
    const variantSelect = variants
      ? '<label class="la-field la-variant">' +
        variants[0] +
        ' <select id="la-variant">' +
        variants[1]
          .map(([v, t]) => '<option value="' + v + '" ' + (v === variant ? 'selected' : '') + '>' + t + '</option>')
          .join('') +
        '</select></label>'
      : '';
    const amountEditor = openSections.has('amount')
      ? '<form id="la-amount-form" class="la-editor" novalidate><label>Transaction amount (' +
        l.unit +
        ') <input id="la-input" aria-describedby="la-error" inputmode="decimal" autocomplete="off" value="' +
        decimal(amount) +
        '"></label><button class="la-primary">Apply</button><span id="la-error" role="status">Range ' +
        money(l.min, l.unit) +
        ' to ' +
        money(l.max, l.unit) +
        '. Applying starts this chapter again.</span></form>'
      : '';
    const nextButton =
      cursor < l.stages.length
        ? '<button type="button" class="la-primary" id="la-next">Next step ' + glyph('next') + '</button>'
        : ci + 1 < course.length
          ? '<button type="button" class="la-primary" id="la-next-ch">Next chapter ' + glyph('next') + '</button>'
          : '<button type="button" class="la-primary" id="la-again">Replay chapter</button>';
    const track =
      '<div class="la-track" role="group" aria-label="Steps">' +
      stageTitles
        .map(
          (t, i) =>
            '<button type="button" id="la-step-' +
            i +
            '" data-step="' +
            i +
            '" ' +
            (cursor === i ? 'aria-current="step"' : '') +
            ' class="' +
            (i < cursor ? 'done' : i === cursor ? 'now' : '') +
            '"><span>' +
            (i + 1) +
            '</span>' +
            t +
            '</button>'
        )
        .join('') +
      '</div><label class="la-mobile-steps">Go to step <select id="la-timeline">' +
      stageTitles
        .map((t, i) => '<option value="' + i + '" ' + (i === cursor ? 'selected' : '') + '>' + (i + 1) + ' · ' + t + '</option>')
        .join('') +
      '</select></label>';
    const knows = e?.knows
      ? '<div class="la-knows"><h4>What Operations can see</h4><ul>' +
        e.knows.map((k) => '<li>' + k + '</li>').join('') +
        '</ul></div>'
      : '';
    const fxPosition =
      l.id === 'fx'
        ? '<p class="la-public"><b>Net dollar position ' +
          money(value(s, 'usdFunds') - value(s, 'usdDeposits'), 'USD') +
          '</b> Dollar settlement funds less customer dollar deposits.</p>'
        : '';
    const controlsCard =
      '<section class="la-card la-controls" aria-labelledby="la-step-heading"><div class="la-play"><button type="button" class="la-round" id="la-prev" aria-label="Previous step" ' +
      (cursor === 0 ? 'disabled' : '') +
      '>' +
      glyph('back') +
      '</button><div class="la-play-label"><small>Step ' +
      (cursor + 1) +
      ' of ' +
      stageTitles.length +
      (e ? ' · ' + e.id : '') +
      '</small><h3 id="la-step-heading">' +
      stageTitles[cursor] +
      '</h3></div>' +
      nextButton +
      '<button type="button" class="la-round" id="la-reset" aria-label="Start this chapter again">' +
      glyph('reset') +
      '</button></div>' +
      track +
      '<p class="la-narration" aria-live="polite">' +
      (e?.text ?? l.openingText) +
      '</p>' +
      (e ? '<p class="la-proof-line"><b>Evidence</b> ' + e.evidence + '</p>' : '') +
      knows +
      fxPosition +
      '<div class="la-settings"><button type="button" class="la-edit" id="la-edit" aria-expanded="' +
      openSections.has('amount') +
      '">' +
      glyph('sliders') +
      '<span>Amount</span> <b>' +
      money(amount, l.unit) +
      '</b></button>' +
      variantSelect +
      '</div>' +
      amountEditor +
      '</section>';

    // ── General ledger at this step
    let ledger: string;
    if (!e) ledger = '<p class="la-changed"><b>Opening position.</b> Nothing has posted yet.</p>' + openingBook(l, s);
    else if (e.journals.length)
      ledger =
        '<p class="la-posted"><span aria-hidden="true">✓</span> <b>Posted</b> · ' +
        e.journals.length +
        (e.journals.length === 1 ? ' journal' : ' journals') +
        ', ' +
        [...new Set(e.journals.map((j) => bookName(l, j.book)))].join(', ') +
        '</p>' +
        postings(l, e, b, { fresh: true, flash, caption: 'Postings at step ' + (cursor + 1) + ', ' + e.title });
    else {
      const last = l.stages.slice(0, cursor - 1).findLastIndex((st) => st.journals.length > 0);
      ledger =
        '<p class="la-changed"><b>No posting at this step.</b> ' +
        (e.changed ?? '') +
        '</p>' +
        (last >= 0
          ? '<h4 class="la-earlier">Earlier posting · step ' +
            (last + 2) +
            ', ' +
            l.stages[last].title +
            '</h4>' +
            postings(l, l.stages[last], replay(l, last), {
              fresh: false,
              flash: false,
              caption: 'Earlier posting, ' + l.stages[last].title,
            })
          : '');
    }
    const ledgerCard =
      '<section class="la-card la-gl" aria-labelledby="la-gl-heading"><h3 id="la-gl-heading">General ledger</h3>' +
      ledger +
      '</section>';

    // ── The reader's task at this step
    let task = '';
    if (e?.task === 'count')
      task =
        '<section class="la-card la-task" aria-labelledby="la-task-heading"><h3 id="la-task-heading">Reconcile the deposit</h3><div class="la-task-grid"><div><h4>Receipt against the account</h4>' +
        receiptTask(l, s, wrongCustomer) +
        '</div><div><h4>Physical count</h4><p class="la-hint">A separate check. The register says what the drawer should hold. Only a count proves what it does hold.</p>' +
        countPanel(l, s, countsByStep.get(cursor) ?? {}) +
        '</div></div></section>';
    if (e?.task === 'statement')
      task =
        '<section class="la-card la-task" aria-labelledby="la-task-heading"><h3 id="la-task-heading">Reconcile the statement</h3>' +
        statementTask(l, b, s, e, ctx.sample) +
        '</section>';

    // ── Customer subledger beside physical cash or the flow of value
    const physical = !!l.cashLocations;
    const pair =
      '<div class="la-pair"><section class="la-card" aria-labelledby="la-sub-heading"><h3 id="la-sub-heading">Customer subledger</h3>' +
      subledger(l, b, s) +
      '</section><section class="la-card" aria-labelledby="la-flow-heading"><h3 id="la-flow-heading">' +
      (physical ? 'Physical cash' : 'Flow of value') +
      '</h3>' +
      diagram(l, b, s, e, flash) +
      (physical && e?.task !== 'count' ? countPanel(l, s, countsByStep.get(cursor) ?? {}) : '') +
      '</section></div>';

    // ── Still open beside the evidence
    const op = Object.values(s.ops).at(-1);
    const tryButtons =
      l.rail && op && (op.status === 'pending' || op.status === 'unknown') && l.stages.some((x) => x.knows)
        ? '<div class="la-try"><p class="la-hint">Test the controls on the books as they stand.</p><div>' +
          Object.entries(refusals)
            .map(([k, [label]]) => '<button type="button" class="la-edit" data-try="' + k + '">' + label + '</button>')
            .join('') +
          '</div><p role="status" class="la-check-status ' +
          (trial ? 'warn' : '') +
          '">' +
          trial +
          '</p></div>'
        : '';
    const failed = sampleCheck(l, b, s, e, ctx.sample)?.failed;
    const proof = evidenceTrail(l, s, e, failed);
    const lower =
      '<div class="la-pair' +
      (proof ? '' : ' la-single') +
      '"><section class="la-card" aria-labelledby="la-open-heading"><h3 id="la-open-heading">Still open</h3>' +
      openPanel(l, b, s, e, ctx) +
      '</section>' +
      (proof
        ? '<section class="la-card" aria-labelledby="la-proof-heading"><h3 id="la-proof-heading">Evidence</h3>' +
          proof +
          decisions(l, s, failed) +
          tryButtons +
          '</section>'
        : '') +
      '</div>';

    // ── More views of the books
    const selectBook =
      books.length > 1
        ? '<label class="la-field">Entity <select id="la-book">' +
          books
            .map((k) => '<option value="' + k + '" ' + (selectedBook === k ? 'selected' : '') + '>' + bookName(l, k) + '</option>')
            .join('') +
          '</select></label>'
        : '<span class="la-label">' + bookName(l, books[0]) + '</span>';
    const compareBase = comparison === 'opening' ? l.opening : b;
    const compare =
      '<div class="la-compare">' +
      selectBook +
      '<label class="la-field">Compare with <select id="la-compare"><option value="previous">Previous step</option><option value="opening" ' +
      (comparison === 'opening' ? 'selected' : '') +
      '>Chapter opening</option></select></label></div>';
    const lenses: [string, string][] = [
      ['balances', 'Account balances'],
      ['reports', 'Balance sheet & P&L'],
      ['controls', 'Controls'],
      ['taccounts', 'T-accounts'],
    ];
    const lensBody =
      lens === 'balances'
        ? compare + balances(l, compareBase, s, selectedBook)
        : lens === 'reports'
          ? compare + financials(l, compareBase, s, selectedBook)
          : lens === 'controls'
            ? controls(l, s)
            : '<div class="la-compare">' +
              selectBook +
              '<label class="la-field">Account <select id="la-account">' +
              ids
                .map((id) => '<option value="' + id + '" ' + (id === selectedAccount ? 'selected' : '') + '>' + nameOf(l, id) + '</option>')
                .join('') +
              '</select></label></div>' +
              tAccount(l, s, selectedAccount);
    const more = detail(
      'more',
      'More views of the books',
      '<div class="la-tabs" role="group" aria-label="Views">' +
        lenses
          .map(([k, t]) => '<button type="button" id="la-tab-' + k + '" data-lens="' + k + '" aria-pressed="' + (k === lens) + '">' + t + '</button>')
          .join('') +
        '</div><div class="la-panel">' +
        lensBody +
        '</div>',
      'la-more'
    );
    const history = detail(
      'history',
      'Transaction history · ' + s.history.length + (s.history.length === 1 ? ' step' : ' steps'),
      s.history.length
        ? '<ol class="la-history">' +
            s.history
              .map(
                (h, i) =>
                  '<li><button type="button" data-step="' +
                  (i + 1) +
                  '">' +
                  h.title +
                  '</button><code>' +
                  h.id +
                  '</code><span>' +
                  (h.journals.length ? h.journals.length + (h.journals.length === 1 ? ' journal' : ' journals') : 'no posting') +
                  '</span></li>'
              )
              .join('') +
            '</ol>'
        : '<p>History begins when you take the first step.</p>'
    );
    const quiz =
      '<section class="la-quiz"><span class="la-label">Check your understanding</span><h3>' +
      l.question +
      '</h3><div>' +
      l.choices
        .map((x, i) => '<button type="button" id="la-choice-' + i + '" data-answer="' + i + '" aria-pressed="' + (answer === i) + '">' + x + '</button>')
        .join('') +
      '</div>' +
      (answer >= 0
        ? '<p role="status"><b>' + (answer === l.answer ? 'Correct. ' : 'Not quite. ') + '</b>' + l.why + '</p>'
        : '') +
      '</section>';
    const refs = l.sources
      .map((k) => {
        const [a, t, link] = sources[k];
        return '<li><span>' + a + '</span><a href="' + link + '" target="_blank" rel="noopener">' + t + '</a></li>';
      })
      .join('');

    shell.innerHTML =
      '<div class="la-wrap"><a href="#la-sources" class="la-source-link">Sources</a><div class="la-layout"><aside class="la-side" aria-label="Chapters"><button id="la-menu" type="button" aria-expanded="' +
      chapterMenu +
      '" aria-controls="la-directory">' +
      glyph('book') +
      ' Chapters <b>' +
      pad(ci + 1) +
      ' / ' +
      pad(course.length) +
      '</b></button><div class="la-directory ' +
      (chapterMenu ? 'open' : '') +
      '" id="la-directory">' +
      nav +
      '</div></aside><section class="la-reader" id="la-reader"><div class="la-chapter-meta" tabindex="-1" id="chapter-' +
      l.id +
      '"><span>Chapter ' +
      pad(ci + 1) +
      '</span><i></i><span>' +
      (course[ci].group === 'core' ? 'Core transaction' : 'Further topic') +
      '</span></div><h2 tabindex="-1" id="la-heading" data-chapter="' +
      l.id +
      '">' +
      l.name +
      '</h2><p class="la-intro">' +
      l.intro +
      '</p><p class="la-assume"><span class="la-tag">Illustration</span> ' +
      l.assumptions +
      '</p><div class="la-work">' +
      controlsCard +
      ledgerCard +
      task +
      pair +
      lower +
      '</div>' +
      more +
      history +
      quiz +
      '<div class="la-reading"><h3>Notes</h3>' +
      l.notes.map(([t, body], i) => detail('note' + i, t, '<p>' + body + '</p>')).join('') +
      '</div><section class="la-references" id="la-sources" tabindex="-1"><h3>Sources</h3><p>Fictional banks, people and balances. Each chapter starts from its own opening books.</p><ul>' +
      refs +
      '</ul></section></section></div></div>';
    if (focus)
      (shell.querySelector<HTMLElement>('#' + focus) ?? shell.querySelector<HTMLElement>('#la-heading'))?.focus({
        preventScroll: true,
      });
  }
  function tryAction(kind: string) {
    const l = current(),
      s = replay(l, cursor);
    const attempt = course[ci].build(amount, kind).stages.find((st) => st.id.endsWith('-' + kind));
    if (!attempt) return;
    try {
      apply(s, attempt, l.pairs, l.rail);
      trial = 'Allowed by the evidence on file.';
    } catch (err) {
      trial = /Unsafe/.test((err as Error).message) ? refusals[kind][1] : 'Refused. ' + (err as Error).message;
    }
  }
  shell.addEventListener('click', (ev) => {
    const target = (ev.target as Element).closest<HTMLElement>('button,a,summary');
    if (!target) return;
    const id = target.id,
      data = target.dataset;
    if (target.matches('.la-source-link')) {
      ev.preventDefault();
      shell.querySelector<HTMLElement>('#la-sources')?.focus();
      return;
    }
    if (target.tagName === 'SUMMARY') {
      const k = target.parentElement?.dataset.keep;
      if (k) {
        if ((target.parentElement as HTMLDetailsElement).open) openSections.delete(k);
        else openSections.add(k);
      }
      return;
    }
    if (data.ch !== undefined || id === 'la-next-ch') {
      jump(data.ch !== undefined ? Number(data.ch) : ci + 1);
      render('la-heading');
      shell.querySelector('#la-reader')?.scrollIntoView({ block: 'start' });
      return;
    }
    const before = cursor;
    if (data.step !== undefined) cursor = Number(data.step);
    else if (id === 'la-next') cursor++;
    else if (id === 'la-prev') cursor--;
    else if (id === 'la-reset' || id === 'la-again') {
      jump(ci, true, 'replace');
    } else if (data.lens) lens = data.lens;
    else if (data.answer !== undefined) answer = Number(data.answer);
    else if (data.try) tryAction(data.try);
    else if (id === 'la-edit') {
      if (openSections.has('amount')) openSections.delete('amount');
      else openSections.add('amount');
    } else if (id === 'la-menu') chapterMenu = !chapterMenu;
    else return;
    if (cursor !== before) resetStep();
    const end = cursor === current().stages.length;
    const focusId =
      id === 'la-edit' && openSections.has('amount')
        ? 'la-input'
        : id === 'la-next' && end
          ? ci + 1 < course.length
            ? 'la-next-ch'
            : 'la-again'
          : id === 'la-prev' && cursor === 0
            ? 'la-next'
            : id || (data.step !== undefined ? 'la-step-' + cursor : '');
    render(focusId || undefined);
    if (data.try) shell.querySelector<HTMLElement>('[data-try="' + data.try + '"]')?.focus({ preventScroll: true });
  });
  shell.addEventListener('change', (ev) => {
    const el = ev.target as HTMLSelectElement;
    if (el.id === 'la-timeline') {
      cursor = Number(el.value);
      resetStep();
    } else if (el.id === 'la-compare') comparison = el.value;
    else if (el.id === 'la-book') selectedBook = el.value as Book;
    else if (el.id === 'la-account') selectedAccount = el.value;
    else if (el.id === 'la-cash-sample') wrongCustomer = el.value === 'other';
    else if (el.id === 'la-sample') sample = el.value;
    else if (el.id === 'la-variant') {
      const before = current().stages;
      variant = el.value;
      const after = current().stages;
      // Steps before the variants diverge are shared, so the reader keeps their place up to there.
      let common = 0;
      while (
        common < before.length &&
        common < after.length &&
        before[common].id === after[common].id &&
        before[common].text === after[common].text
      )
        common++;
      cursor = Math.min(cursor, common);
      answer = -1;
      resetStep();
    } else return;
    render(el.id);
  });
  shell.addEventListener('submit', (ev) => {
    const form = ev.target as HTMLFormElement;
    if (form.matches('.la-count-form')) {
      ev.preventDefault();
      const location = form.dataset.location!;
      const input = form.querySelector('input')!;
      const counts = { ...countsByStep.get(cursor) };
      try {
        if (input.value.trim()) counts[location] = parseAmount(input.value);
        else delete counts[location];
        countsByStep.set(cursor, counts);
        render(input.id);
      } catch (err) {
        input.setAttribute('aria-invalid', 'true');
        shell.querySelector('#la-count-result-' + location)!.textContent = (err as Error).message;
        input.focus();
      }
      return;
    }
    if (form.id !== 'la-amount-form') return;
    ev.preventDefault();
    const l = current(),
      input = shell.querySelector<HTMLInputElement>('#la-input')!;
    try {
      const n = parseAmount(input.value);
      if (n < l.min || n > l.max)
        throw Error('Choose ' + symbol(l.unit) + decimal(l.min) + ' to ' + symbol(l.unit) + decimal(l.max) + '.');
      amount = n;
      countsByStep.clear();
      resetStep();
      cursor = 0;
      answer = -1;
      openSections.delete('amount');
      render('la-edit');
    } catch (err) {
      input.setAttribute('aria-invalid', 'true');
      shell.querySelector('#la-error')!.textContent = (err as Error).message;
      input.focus();
    }
  });
  window.addEventListener(
    'hashchange',
    () => {
      const index = chapterIndex(requested());
      if (index < 0 || index === ci) return;
      jump(index, false);
      canonicalUrl();
      render('la-heading');
      shell.querySelector('#la-reader')?.scrollIntoView({ block: 'start' });
    },
    { signal }
  );
  render();
}
