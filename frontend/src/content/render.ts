import type { ModuleContent, ContentBlock } from './types';
import { MODULE_INDEX, findCategory } from './registry';
import { RELATED_READING } from './relatedReading';
import { topicSections } from './sections';
import { renderGlossary } from '../viz/glossary';
import { renderStack } from '../viz/stack';
import { renderScatter } from '../viz/scatter';
import { renderFlow } from '../viz/flow';
import { renderMatrix } from '../viz/matrix';
import { renderTimeline } from '../viz/timeline';
import { renderRegionMap } from '../viz/regionMap';
import { renderCaseStudy } from '../viz/caseStudy';
import { renderScale } from '../viz/scale';
import { renderQuiz } from '../viz/quiz';
import { renderMoneyCards } from '../viz/moneyCards';
import { renderCallout } from '../viz/callout';
import { renderComparison } from '../viz/comparison';
import { renderWhatMovesVisual } from '../viz/whatMovesVisual';
import { renderSwiftRoleMap } from '../viz/swiftRoleMap';
import { renderGbtdExplorer } from '../viz/gbtdExplorer';
import { renderGbtdHook } from '../viz/gbtdHook';
import { renderGbtdScene } from '../viz/gbtdScene';
import { renderChapter, renderChapterNav } from '../viz/chapters';
import { renderStatusCards } from '../viz/statusCards';
import { renderUseCaseAtlas } from '../viz/useCaseAtlas';
import { renderChatWidget } from '../chat';
import { passages, reference } from '../assistant/pageText';
import { buildTopicLink, buildTopicSummaryText, buildLinkedInSnippet, copyAndToast, isPlainClick } from '../utils/share';
import { enhanceTerms } from '../viz/termHelp';

function formatTopicDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${d} ${months[m - 1]} ${y}`;
}

export async function renderModule(container: HTMLElement, mod: ModuleContent, signal: AbortSignal, custom?: {
  mountLab: (body: HTMLElement, signal: AbortSignal) => void;
  chapterTexts: () => { heading: string; body: string }[];
}): Promise<void> {
  // Apply or remove wide layout class before rendering
  container.classList.toggle('topic-layout-wide', mod.layout === 'wide');

  if (signal.aborted) return;
  const curIdx = MODULE_INDEX.findIndex(m => m.id === mod.id);
  const category = findCategory(mod.id);
  const topicUrl = buildTopicLink(mod.id);

  const updateLine = (mod.updatedAt || mod.changeSummary)
    ? `<p class="topic-update-line">${mod.updatedAt ? `Updated ${formatTopicDate(mod.updatedAt)}` : ''}${mod.updatedAt && mod.changeSummary ? ' · ' : ''}${mod.changeSummary ?? ''}</p>`
    : '';

  container.innerHTML = `
    <button class="back-btn" id="backBtn">← All topics</button>
    <div class="topic-header">
      <span class="eyebrow">${category ?? 'TOPIC'}</span>
      <h1>${mod.title}</h1>
      <p class="sub">${mod.summary}</p>
      ${updateLine}
      <div class="share-actions">
        <button class="share-btn" data-action="link" aria-label="Copy link">Copy link</button>
        <button class="share-btn" data-action="summary" aria-label="Copy summary">Copy summary</button>
        <button class="share-btn" data-action="linkedin" aria-label="Copy LinkedIn snippet">LinkedIn snippet</button>
      </div>
    </div>
    <div class="topic-body" id="topicBody"></div>
  `;

  // Bind share actions
  container.querySelectorAll<HTMLElement>('.share-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.action;
      if (action === 'link') {
        copyAndToast(location.href, 'link');
      } else if (action === 'summary') {
        copyAndToast(buildTopicSummaryText(mod.title, mod.summary, topicUrl), 'summary');
      } else if (action === 'linkedin') {
        copyAndToast(buildLinkedInSnippet(mod.title, mod.summary, topicUrl), 'LinkedIn snippet');
      }
    });
  });

  const body = container.querySelector<HTMLElement>('#topicBody')!;

  // In-content links to other topics navigate in place; modified clicks keep browser behaviour.
  body.addEventListener('click', (e) => {
    const link = (e.target as Element).closest<HTMLAnchorElement>('a[data-topic]');
    if (!link || !isPlainClick(e)) return;
    e.preventDefault();
    window.dispatchEvent(new CustomEvent('navigate', { detail: link.pathname + link.search + link.hash }));
  });

  // Once a topic starts using chapter headings, block headings inside chapters drop to h3.
  let inChapter = false;
  const headings = new Map(topicSections(mod.blocks).map(section => [section.index, section.id]));
  const sections: HTMLElement[] = [];
  custom?.mountLab(body, signal);
  for (const [index, block] of (custom ? [] : mod.blocks).entries()) {
    if (block.kind === 'chapter') inChapter = true;
    const section = document.createElement('section');
    section.className = 'block';
    body.appendChild(section);
    sections.push(section);
    await renderBlock(section, block, topicUrl, inChapter ? 'h3' : 'h2', headings.get(index));
    if (signal.aborted) return;
  }

  const related = RELATED_READING[mod.id];
  if (related) {
    const aside = document.createElement('aside');
    aside.className = 'related-reading';
    aside.setAttribute('aria-label', 'Related reading');
    const link = document.createElement('a');
    link.href = `/topic/${related.destination}`;
    link.dataset.topic = related.destination.split('#')[0];
    link.textContent = related.label;
    aside.append(link);
    body.append(aside);
  }

  // Previous / Next topic navigation
  const nav = document.createElement('div');
  nav.className = 'topic-nav';
  let navHtml = '';

  if (curIdx > 0) {
    const prev = MODULE_INDEX[curIdx - 1];
    navHtml += `<a class="topic-nav-btn topic-nav-prev" href="/topic/${prev.id}" data-id="${prev.id}">← ${prev.title}</a>`;
  } else {
    navHtml += '<span></span>';
  }

  if (curIdx >= 0 && curIdx < MODULE_INDEX.length - 1) {
    const next = MODULE_INDEX[curIdx + 1];
    if (next && next.ready) {
      navHtml += `<a class="topic-nav-btn topic-nav-next" href="/topic/${next.id}" data-id="${next.id}">${next.title} →</a>`;
    }
  }

  nav.innerHTML = navHtml;
  container.appendChild(nav);

  nav.querySelectorAll<HTMLElement>('.topic-nav-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      if (!isPlainClick(e)) return;
      e.preventDefault();
      window.dispatchEvent(new CustomEvent('navigate', { detail: `/topic/${btn.dataset.id}` }));
    });
  });

  const referenceFor = (question: string): string => {
    // The lab draws one step of one chapter at a time, so the assistant gets the screen and every chapter.
    const blocks: ContentBlock[] = custom
      ? [{ kind: 'text', heading: 'On screen now', body: body.innerText }, ...custom.chapterTexts().map(text => ({ kind: 'text' as const, ...text }))]
      : mod.blocks;
    const inView = (index: number): boolean => {
      if (custom) return index === 0;
      const box = sections[index].getBoundingClientRect();
      return box.top < innerHeight * 0.7 && box.bottom > innerHeight * 0.2;
    };
    return reference(mod, passages(blocks, index => sections[index].innerText, inView), question);
  };
  renderChatWidget(container, mod.id, mod.title, referenceFor, {
    serverContext: mod.chat?.context === 'server',
    suggestions: mod.chat?.suggestions,
  });
}

async function renderBlock(section: HTMLElement, block: ContentBlock, topicUrl: string, level: 'h2' | 'h3', anchor?: string): Promise<void> {
  if ('heading' in block && block.heading) {
    const h = document.createElement(level);
    h.className = level === 'h3' ? 'block-heading block-subheading' : 'block-heading';
    if (anchor) { h.id = anchor; h.tabIndex = -1; }
    h.textContent = block.heading;
    section.appendChild(h);
  }

  const mount = document.createElement('div');
  section.appendChild(mount);

  switch (block.kind) {
    case 'glossary':
      renderGlossary(mount, block.data);
      break;
    case 'text':
      mount.innerHTML = `<div class="prose">${enhanceTerms(block.body)}</div>`;
      break;
    case 'stack':
      renderStack(mount, block.data, block.note);
      break;
    case 'scatter':
      renderScatter(mount, block.data);
      break;
    case 'flow':
      renderFlow(mount, block.data);
      break;
    case 'matrix':
      renderMatrix(mount, block.data);
      break;
    case 'timeline':
      renderTimeline(mount, block.data);
      break;
    case 'map':
      await renderRegionMap(mount, block.data);
      break;
    case 'case':
      renderCaseStudy(mount, block.data);
      break;
    case 'scale':
      renderScale(mount, block.data);
      break;
    case 'quiz':
      renderQuiz(mount, block.data);
      break;
    case 'money-cards':
      renderMoneyCards(mount, block.data);
      break;
    case 'callout':
      renderCallout(mount, block.data, topicUrl);
      break;
    case 'comparison':
      renderComparison(mount, block.data, block.heading);
      break;
    case 'what-moves-visual':
      renderWhatMovesVisual(mount);
      break;
    case 'swift-role-map':
      renderSwiftRoleMap(mount);
      break;
    case 'gbtd-explorer':
      renderGbtdExplorer(mount);
      break;
    case 'gbtd-hook':
      renderGbtdHook(mount, block.data);
      break;
    case 'gbtd-scene':
      renderGbtdScene(mount, block.data);
      break;
    case 'chapter':
      renderChapter(mount, block.data);
      break;
    case 'chapter-nav':
      renderChapterNav(mount, block.data);
      break;
    case 'status-cards':
      renderStatusCards(mount, block.data);
      break;
    case 'usecase-atlas':
      renderUseCaseAtlas(mount, block.data);
      break;
    case 'sc-scene': {
      // Loaded on demand: the Stablecoins scenes and their CSS are a separate chunk. If the chunk
      // can't load (for example after a redeploy), the rest of the topic still renders.
      try {
        const { renderScScene } = await import('../viz/stablecoins/index');
        renderScScene(mount, block.scene);
      } catch {
        mount.innerHTML = '<p class="sources-line">This interactive couldn’t load. Reload the page to try again.</p>';
      }
      break;
    }
  }
}
