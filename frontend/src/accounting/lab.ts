import './lab.css';
import { writeHistory } from '../utils/navigation.ts';
import { course } from './course.ts';
import { accounts, bookNames, money, decimal, parseAmount, symbol, value } from './model.ts';
import type { Book } from './model.ts';
import { replay } from './engine.ts';
import { diagram, journals, balances, financials, tAccount, evidence } from './views.ts';
import { sources } from './sources.ts';
import { glyph } from './art.ts';

export function accountingChatContext(): string {
  return course.map((chapter) => {
    const lesson = chapter.build(chapter.start, 'retry');
    return [lesson.title, lesson.intro, ...lesson.stages.map((stage) => stage.text), lesson.why].join(' ');
  }).join('\n');
}

export function mountLab(root: HTMLElement, signal?: AbortSignal) {
  const requestedChapter = () => location.hash.startsWith('#chapter-')
    ? location.hash.slice('#chapter-'.length)
    : new URLSearchParams(location.search).get('chapter');
  let ci = Math.max(
    0,
    course.findIndex((c) => c.id === requestedChapter())
  );
  let amount = course[ci].start,
    cursor = 0,
    lens = 'journal',
    selectedBook: Book = 'alder',
    selectedAccount = '',
    answer = -1;
  let recovery = 'retry',
    fault = 'clean',
    comparison = 'previous',
    chapterMenu = false;
  let wrongCustomer = false;
  const countsByStep = new Map<number, Record<string, bigint>>();
  const openSections = new Set<string>();
  // The most recent posting opens by default, so the reader sees it without a tap. Closing it is remembered.
  const closedSections = new Set<string>();
  const tabs = [
    ['journal', 'Journal'],
    ['balances', 'Account balances'],
    ['reports', 'Balance sheet & P&L'],
    ['checks', 'Reconciliation'],
  ];
  root.innerHTML = '<div class="accounting-lab"></div>';
  const shell = root.querySelector<HTMLElement>('.accounting-lab')!;
  const current = () => course[ci].build(amount, recovery);
  function jump(index: number, updateUrl = true, historyMode: 'push' | 'replace' = 'push') {
    ci = index;
    amount = course[ci].start;
    cursor = 0;
    lens = 'journal';
    selectedBook = 'alder';
    selectedAccount = '';
    answer = -1;
    recovery = 'retry';
    fault = 'clean';
    comparison = 'previous';
    chapterMenu = false;
    openSections.clear();
    closedSections.clear();
    countsByStep.clear();
    wrongCustomer = false;
    const url = new URL(location.href);
    if (updateUrl && url.protocol !== 'file:') {
      url.searchParams.set('chapter', course[ci].id);
      url.hash = '';
      writeHistory(url, historyMode);
    }
  }
  let previousCursor = 0;
  let previousChapter = ci;
  function render(focus?: string) {
    const animateMovement = ci === previousChapter && cursor > previousCursor;
    previousCursor = cursor;
    previousChapter = ci;
    const l = current(),
      s = replay(l, cursor),
      b = replay(l, Math.max(cursor - 1, 0)),
      e = s.history.at(-1);
    const books = [...new Set(Object.keys(s.gl).map((id) => accounts[id].book))];
    if (!books.includes(selectedBook)) selectedBook = books[0];
    const ids = Object.keys(s.gl).filter((id) => accounts[id].book === selectedBook);
    if (!ids.includes(selectedAccount)) selectedAccount = ids[0];
    const selectBook =
      books.length > 1
        ? '<label class="la-field">Book <select id="la-book">' +
          books
            .map(
              (k) =>
                '<option value="' +
                k +
                '" ' +
                (selectedBook === k ? 'selected' : '') +
                '>' +
                bookNames[k] +
                '</option>'
            )
            .join('') +
          '</select></label>'
        : '<span class="la-label">' + bookNames[books[0]] + '</span>';
    const detail = (key: string, summary: string, body: string) =>
      '<details data-keep="' +
      key +
      '" ' +
      (openSections.has(key) || (key === 'last-journal' && !closedSections.has(key)) ? 'open' : '') +
      '><summary>' +
      summary +
      '</summary>' +
      body +
      '</details>';
    const courseNav = course
      .map(
        (c, i) =>
          '<button type="button" id="la-ch-' +
          i +
          '" data-ch="' +
          i +
          '" ' +
          (ci === i ? 'aria-current="page"' : '') +
          '><span>' +
          String(i + 1).padStart(2, '0') +
          '</span>' +
          c.name +
          '</button>'
      )
      .join('');
    const stageTitles = ['Opening', ...l.stages.map((st) => st.title)];
    const picker =
      '<select id="la-account" aria-label="Choose a T-account">' +
      ids
        .map(
          (id) =>
            '<option value="' +
            id +
            '" ' +
            (id === selectedAccount ? 'selected' : '') +
            '>' +
            accounts[id].name +
            '</option>'
        )
        .join('') +
      '</select>';
    const tPanel = detail(
      'taccounts',
      'Explore a T-account',
      (lens === 'journal' && books.length > 1 ? selectBook : '') +
        picker +
        tAccount(s, l, selectedAccount)
    );
    let view = '';
    const compareBase = comparison === 'opening' ? l.opening : b;
    const compareControls =
      '<div class="la-compare">' +
      selectBook +
      '<label class="la-field">Compare with <select id="la-compare"><option value="previous">Previous step</option><option value="opening" ' +
      (comparison === 'opening' ? 'selected' : '') +
      '>Chapter opening</option></select></label></div>';
    if (lens === 'journal') {
      const previousPosting =
        e && !e.journals.length ? s.history.findLast((h) => h.journals.length > 0) : undefined;
      const firstPosting = !previousPosting && !e?.journals.length && l.cashLocations
        ? l.stages.find((stage) => stage.journals.length > 0)
        : undefined;
      // A posted journal shows the balances before and after its own step, from the lesson stages.
      const postedIndex = previousPosting ? l.stages.indexOf(previousPosting) : -1;
      const postedJournals =
        previousPosting && postedIndex >= 0
          ? journals(previousPosting, replay(l, postedIndex), replay(l, postedIndex + 1))
          : previousPosting
            ? journals(previousPosting)
            : '';
      view =
        (firstPosting
          ? '<p class="la-hint">Upcoming journal · ' + firstPosting.title + ' · not yet posted</p>' + journals(firstPosting)
          : journals(e, b, s)) +
        (previousPosting
          ? detail(
              'last-journal',
              'Most recent posting · ' + previousPosting.title,
              postedJournals
            )
          : '') +
        tPanel;
    }
    if (lens === 'balances') view = compareControls + balances(compareBase, s, selectedBook) + tPanel;
    if (lens === 'reports') view = compareControls + financials(compareBase, s, selectedBook);
    if (lens === 'checks')
      view = evidence(l, s, e, fault, countsByStep.get(cursor) ?? {}, wrongCustomer);
    const dollarPosition = value(s, 'usdFunds') - value(s, 'usdDeposits');
    const exposure =
      '<div class="la-public"><b>Net dollar position ' +
      money(dollarPosition, 'USD') +
      '</b><span>Dollar settlement assets less customer dollar deposits.</span></div>';
    const outcome = l.id === 'fx' ? exposure : '';
    const choices = l.choices
      .map(
        (x, i) =>
          '<button type="button" id="la-choice-' +
          i +
          '" data-answer="' +
          i +
          '" aria-pressed="' +
          (answer === i) +
          '">' +
          x +
          '</button>'
      )
      .join('');
    const refList = l.sources
      .map((k) => {
        const [a, t, link] = sources[k];
        return (
          '<li><span>' +
          a +
          '</span><a href="' +
          link +
          '" target="_blank" rel="noopener">' +
          t +
          '</a></li>'
        );
      })
      .join('');
    shell.innerHTML =
      '<div class="la-wrap"><a href="#la-sources" class="la-source-link">Sources</a>' +
      '<div class="la-layout"><aside class="la-side" aria-label="Chapters"><button id="la-menu" type="button" aria-expanded="' +
      chapterMenu +
      '">' +
      glyph('book') +
      ' Chapters <b>' +
      String(ci + 1).padStart(2, '0') +
      ' / ' +
      String(course.length).padStart(2, '0') +
      '</b></button><div class="la-directory ' +
      (chapterMenu ? 'open' : '') +
      '"><h2>Chapters</h2><nav>' +
      courseNav +
      '</nav></div></aside>' +
      '<section class="la-reader" id="la-reader"><div class="la-chapter-meta" tabindex="-1" id="chapter-' +
      l.id +
      '"><span>CHAPTER ' +
      String(ci + 1).padStart(2, '0') +
      '</span><i></i><span>' +
      l.name +
      '</span></div><h2 tabindex="-1" id="la-heading">' +
      l.title +
      '</h2><p class="la-intro">' +
      l.intro +
      '</p>' +
      '<div class="la-simulator"><div class="la-sim-head"><h3>Transaction simulator</h3><button type="button" class="la-edit" id="la-edit" aria-label="Edit transaction amount" aria-expanded="' +
      openSections.has('amount') +
      '">' +
      glyph('sliders') +
      '<span>Edit amount</span> <b>' +
      money(amount, l.unit) +
      '</b></button></div>' +
      (openSections.has('amount')
        ? '<form id="la-amount-form" class="la-editor" novalidate><label>Transaction amount (' +
          l.unit +
          ') <input id="la-input" aria-describedby="la-error" inputmode="decimal" value="' +
          decimal(amount) +
          '"></label><button class="la-primary">Apply</button><span id="la-error" role="status">Range ' +
          money(l.min, l.unit) +
          ' to ' +
          money(l.max, l.unit) +
          '. Applying starts this chapter again.</span></form>'
        : '') +
      (l.id === 'fx'
        ? '<label class="la-recovery la-field">Customer quote <select id="la-fx"><option value="standard">Standard · $1.20 per £1</option><option value="preferential" ' +
          (recovery === 'preferential' ? 'selected' : '') +
          '>Preferential · $1.30 per £1</option></select></label>'
        : '') +
      (l.id === 'exceptions'
        ? '<label class="la-recovery la-field">Investigated outcome <select id="la-recovery">' +
          [
            ['retry', 'Definitive rejection, then retry'],
            ['refund', 'Definitive rejection, then refund'],
            ['late', 'Late settlement confirmation'],
          ]
            .map(
              ([v, t]) =>
                '<option value="' + v + '" ' + (v === recovery ? 'selected' : '') + '>' + t + '</option>'
            )
            .join('') +
          '</select></label>'
        : '') +
      '<div class="la-play"><button type="button" class="la-round" id="la-prev" aria-label="Previous step" ' +
      (cursor === 0 ? 'disabled' : '') +
      '>' +
      glyph('back') +
      '</button><div class="la-play-label"><small>STEP ' +
      (cursor + 1) +
      ' OF ' +
      stageTitles.length +
      '</small><strong>' +
      stageTitles[cursor] +
      '</strong></div><button type="button" class="la-reset" id="la-reset" aria-label="Reset chapter">' +
      glyph('reset') +
      '</button>' +
      (cursor < l.stages.length
        ? '<button type="button" class="la-primary" id="la-next">Next step ' +
          glyph('next') +
          '</button>'
        : ci + 1 < course.length
          ? '<button type="button" class="la-primary" id="la-next-ch">Next chapter ' +
            glyph('next') +
            '</button>'
          : '<button type="button" class="la-primary" id="la-again">Replay chapter</button>') +
      '</div>' +
      '<div class="la-track" aria-label="Transaction timeline">' +
      stageTitles
        .map(
          (t, i) =>
            '<button type="button" id="la-step-' +
            i +
            '" data-step="' +
            i +
            '" title="' +
            t +
            '" aria-label="Step ' +
            (i + 1) +
            ', ' +
            t +
            '" ' +
            (cursor === i ? 'aria-current="step"' : '') +
            ' class="' +
            (i <= cursor ? 'done' : '') +
            '"></button>'
        )
        .join('') +
      '</div>' +
      '<label class="la-mobile-steps">Transaction timeline <select id="la-timeline">' +
      stageTitles
        .map(
          (t, i) =>
            '<option value="' +
            i +
            '" ' +
            (i === cursor ? 'selected' : '') +
            '>' +
            String(i + 1) +
            ' · ' +
            t +
            '</option>'
        )
        .join('') +
      '</select></label>' +
      '<p class="la-narration" aria-live="polite">' +
      (e?.text ?? l.openingText) +
      '</p>' +
      outcome +
      '</div>' +
      '<div class="la-inspect"><h3>General ledger and controls</h3><div class="la-tabs" role="group" aria-label="Accounting views">' +
      tabs
        .map(
          ([k, t]) =>
            '<button type="button" id="la-tab-' +
            k +
            '" data-lens="' +
            k +
            '" aria-pressed="' +
            (k === lens) +
            '">' +
            t +
            '</button>'
        )
        .join('') +
      '</div><div class="la-panel">' +
      view +
      '</div></div>' +
      diagram(l, b, s, e, animateMovement) +
      detail(
        'history',
        'Transaction history · ' + s.history.length,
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
                    h.journals.length +
                    ' journal' +
                    (h.journals.length === 1 ? '' : 's') +
                    '</span></li>'
                )
                .join('') +
              '</ol>'
          : '<p>History begins when you take the first step.</p>'
      ) +
      '<section class="la-quiz"><span class="la-label">Check your understanding</span><h3>' +
      l.question +
      '</h3><div>' +
      choices +
      '</div>' +
      (answer >= 0
        ? '<p role="status"><b>' +
          (answer === l.answer ? 'Correct. ' : 'Try another answer. ') +
          '</b>' +
          l.why +
          '</p>'
        : '') +
      '</section>' +
      '<div class="la-reading"><h3>Accounting notes</h3>' +
      l.notes.map(([t, body], i) => detail('note' + i, t, '<p>' + body + '</p>')).join('') +
      '</div>' +
      '<section class="la-references" id="la-sources" tabindex="-1"><h3>Sources & assumptions</h3><p>Fictional banks and illustrative balances. Each chapter supplies its own opening books. Account names, posting times and settlement agreements vary by bank.</p><ul>' +
      refList +
      '</ul></section>' +
      '</section></div></div>';
    shell.querySelector('#la-heading')?.setAttribute('data-chapter', course[ci].id);
    if (focus)
      (
        shell.querySelector<HTMLElement>('#' + focus) ?? shell.querySelector<HTMLElement>('#la-heading')
      )?.focus({ preventScroll: true });
  }
  shell.addEventListener('click', (e) => {
    const target = (e.target as Element).closest<HTMLElement>('button,a,summary');
    if (!target) return;
    const id = target.id,
      data = target.dataset;
    if (target.matches('.la-source-link')) {
      e.preventDefault();
      shell.querySelector<HTMLElement>('#la-sources')?.focus();
      return;
    }
    if (target.tagName === 'SUMMARY') {
      const k = target.parentElement?.dataset.keep;
      if (k) {
        if ((target.parentElement as HTMLDetailsElement).open) {
          openSections.delete(k);
          if (k === 'last-journal') closedSections.add(k);
        } else {
          openSections.add(k);
          closedSections.delete(k);
        }
      }
      return;
    }
    if (data.ch !== undefined || id === 'la-next-ch') {
      jump(data.ch !== undefined ? Number(data.ch) : ci + 1);
      render('la-heading');
      shell.querySelector('#la-reader')?.scrollIntoView({ block: 'start' });
      return;
    }
    if (data.step !== undefined) cursor = Number(data.step);
    else if (id === 'la-next') cursor++;
    else if (id === 'la-prev') cursor--;
    else if (id === 'la-reset' || id === 'la-again') {
      jump(ci, true, 'replace');
    } else if (data.lens) lens = data.lens;
    else if (data.answer !== undefined) answer = Number(data.answer);
    else if (id === 'la-edit') {
      if (openSections.has('amount')) openSections.delete('amount');
      else openSections.add('amount');
    } else if (id === 'la-menu') chapterMenu = !chapterMenu;
    else return;
    render(
      id === 'la-edit' && openSections.has('amount')
        ? 'la-input'
        : id === 'la-next' && cursor === current().stages.length
          ? ci + 1 < course.length
            ? 'la-next-ch'
            : 'la-again'
          : id
    );
  });
  shell.addEventListener('change', (e) => {
    const el = e.target as HTMLSelectElement;
    if (el.id === 'la-timeline') cursor = Number(el.value);
    else if (el.id === 'la-compare') comparison = el.value;
    else if (el.id === 'la-book') selectedBook = el.value as Book;
    else if (el.id === 'la-account') selectedAccount = el.value;
    else if (el.id === 'la-cash-sample') wrongCustomer = el.value === 'other';
    else if (el.id === 'la-fault') fault = el.value;
    else if (el.id === 'la-fx') {
      recovery = el.value;
      cursor = 0;
      answer = -1;
    } else if (el.id === 'la-recovery') {
      recovery = el.value;
      cursor = Math.min(cursor, 2);
      answer = -1;
    } else return;
    render(el.id);
  });
  shell.addEventListener('submit', (e) => {
    const form = e.target as HTMLFormElement;
    if (form.matches('.la-count-form')) {
      e.preventDefault();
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
    e.preventDefault();
    const l = current(),
      input = shell.querySelector<HTMLInputElement>('#la-input')!;
    try {
      const n = parseAmount(input.value);
      if (n < l.min || n > l.max)
        throw Error(
          'Choose ' + symbol(l.unit) + decimal(l.min) + ' to ' + symbol(l.unit) + decimal(l.max) + '.'
        );
      amount = n;
      countsByStep.clear();
      wrongCustomer = false;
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
  window.addEventListener('hashchange', () => {
    const index = course.findIndex((chapter) => chapter.id === requestedChapter());
    if (index < 0 || index === ci) return;
    jump(index, false);
    render('la-heading');
    shell.querySelector('#la-reader')?.scrollIntoView({ block: 'start' });
  }, { signal });
  render();
}
