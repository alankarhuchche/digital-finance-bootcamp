import './style.css';
import { MODULE_INDEX, CATEGORIES, loadModuleContent } from './content/registry';
import { renderModule } from './content/render';
import { isComplete, toggleComplete, completedCount } from './progress';
import { bindSidebarSearch } from './viz/sidebarSearch';
import { isPlainClick } from './utils/share';
import { destroyChatWidget } from './chat';
import { renderHomePage } from './pages/home';
import { renderAboutPage } from './pages/about';
import { focusSection, pageChangedOnTraversal, writeHistory } from './utils/navigation';

const app = document.querySelector<HTMLDivElement>('#app')!;
const sidebar = document.querySelector<HTMLElement>('#sidebar')!;
const hamburger = document.querySelector<HTMLElement>('#hamburger')!;
const overlay = document.querySelector<HTMLElement>('#sidebarOverlay')!;

const sessionStart = Date.now();
const learningTopics = MODULE_INDEX.filter(topic => topic.ready && topic.id !== 'glossary');
const mobileMenu = matchMedia('(max-width: 768px)');

// ── Routing ──────────────────────────────────────────────────

function navigate(path: string): void {
  writeHistory(path);
  window.scrollTo(0, 0);
  route(location.pathname);
}

let activeRoute: AbortController;

function route(path: string): void {
  activeRoute?.abort();
  activeRoute = new AbortController();
  destroyChatWidget();
  closeSidebar();
  app.classList.remove('topic-layout-wide', 'accounting-topic');
  if (path === '/contact') {
    renderContact();
  } else if (path === '/about') {
    renderAboutPage(app, navigate);
  } else if (path.startsWith('/topic/')) {
    openTopic(path.slice('/topic/'.length), activeRoute.signal);
  } else if (path.startsWith('/module/')) {
    writeHistory(`/topic/${path.slice('/module/'.length)}${location.search}${location.hash}`, 'replace');
    route(location.pathname);
    return;
  } else if (path === '/' || path === '') {
    renderHomePage(app, navigate, () => renderSidebar());
    if (location.hash) focusSection(location.hash);
  } else {
    renderNotFound();
  }
  updateSidebarActive(path);
}

window.addEventListener('popstate', () => {
  if (pageChangedOnTraversal()) route(location.pathname);
  else if (location.hash) focusSection(location.hash);
});
window.addEventListener('navigate', ((e: CustomEvent) => navigate(e.detail)) as EventListener);

// ── Sidebar ──────────────────────────────────────────────────

function renderSidebar(): void {
  const total = learningTopics.length;
  const done = completedCount(learningTopics);

  sidebar.innerHTML = `
    <div class="sidebar-header">
      <button class="sidebar-close" id="sidebarClose" type="button" aria-label="Close navigation">✕</button>
      <a class="sidebar-brand-link" id="sidebarHome" href="/" aria-label="Go to homepage">
        <p class="sidebar-brand">Banking Rails</p>
        <h2 class="sidebar-title">to Digital Finance</h2>
      </a>
    </div>
    <div class="sidebar-search">
      <input class="search-input" id="sidebarSearch" type="search" placeholder="Search topics and terms…" autocomplete="off" aria-label="Search topics, sections and glossary terms" />
    </div>
    <div class="progress-row">
      <span class="progress-label">${done}/${total} explored</span>
      <div class="progress-track-sm"><div class="progress-fill-sm" style="width:${(done / total) * 100}%"></div></div>
    </div>
    <nav class="sidebar-nav" id="sidebarNav" aria-label="Topic navigation">
      ${CATEGORIES.map(cat => {
        const catTotal = cat.ids.filter(id => id !== 'glossary').length;
        const catDone = cat.ids.filter(id => id !== 'glossary' && isComplete(id)).length;
        const progress = catTotal > 0 ? `<span class="nav-category-progress">${catDone}/${catTotal}</span>` : '';
        return `
        <div class="nav-category">${cat.label}${progress}</div>
        ${cat.ids.map(id => {
          const m = MODULE_INDEX.find(x => x.id === id);
          if (!m) return '';
          const checked = m.ready && m.id !== 'glossary' && isComplete(m.id);
          return `<a href="/topic/${m.id}" class="nav-item${checked ? ' nav-item-done' : ''}" data-id="${m.id}" data-path="/topic/${m.id}">
            <span>${m.title}</span>
            ${checked ? '<span class="nav-item-check">✓</span>' : ''}
          </a>`;
        }).join('')}
      `;}).join('')}
    </nav>
    <p class="reference-status sidebar-status" id="searchCount" role="status"></p>
    <nav class="sidebar-nav" id="referenceSearchResults" aria-label="Search results" hidden></nav>
    <div class="sidebar-footer">
      <div class="sidebar-stats">
        <span>Session: <span id="sessionTime">&lt;1 min</span></span>
        <span id="visitCount"></span>
      </div>
      <div class="sidebar-links">
        <button class="sidebar-nav-btn" id="sidebarHomeLink">Home</button>
        <span class="sidebar-link-sep">·</span>
        <button class="sidebar-nav-btn" id="sidebarAbout">About</button>
        <span class="sidebar-link-sep">·</span>
        <button class="sidebar-nav-btn" id="sidebarContact">Contact</button>
      </div>
      <div class="sidebar-author">
        Built by <a href="https://www.linkedin.com/in/alankar-huchche" target="_blank" rel="noopener" class="sidebar-author-link">Alankar Huchche</a>
      </div>
    </div>
  `;

  sidebar.querySelectorAll<HTMLElement>('.nav-item').forEach(item => {
    item.addEventListener('click', e => {
      if (!isPlainClick(e)) return;
      e.preventDefault();
      navigate(item.dataset.path!);
    });
  });

  // Brand → home
  const brandEl = sidebar.querySelector<HTMLElement>('#sidebarHome')!;
  brandEl.addEventListener('click', e => {
    if (!isPlainClick(e)) return;
    e.preventDefault();
    navigate('/');
  });

  // Footer home link
  sidebar.querySelector<HTMLElement>('#sidebarHomeLink')!.addEventListener('click', () => navigate('/'));
  sidebar.querySelector<HTMLElement>('#sidebarAbout')!.addEventListener('click', () => navigate('/about'));
  sidebar.querySelector<HTMLElement>('#sidebarContact')!.addEventListener('click', () => navigate('/contact'));

  sidebar.querySelector<HTMLElement>('#sidebarClose')!.addEventListener('click', () => closeSidebar(true));
  bindSidebarSearch(sidebar, navigate);

  startSessionTimer();
  recordVisitCount();
}

function updateSidebarActive(path: string): void {
  sidebar.querySelectorAll('.nav-item').forEach(item => {
    item.classList.toggle('active', (item as HTMLElement).dataset.path === path);
  });
}

function closeSidebar(restoreFocus = false): void {
  const wasOpen = sidebar.classList.contains('open');
  sidebar.classList.remove('open');
  overlay.classList.remove('open');
  hamburger.setAttribute('aria-expanded', 'false');
  hamburger.setAttribute('aria-label', 'Open navigation');
  sidebar.inert = mobileMenu.matches;
  app.inert = false;
  if (wasOpen && restoreFocus && mobileMenu.matches) hamburger.focus();
}

hamburger.addEventListener('click', () => {
  if (sidebar.classList.contains('open')) { closeSidebar(true); return; }
  sidebar.classList.add('open');
  overlay.classList.add('open');
  sidebar.inert = false;
  app.inert = true;
  hamburger.setAttribute('aria-expanded', 'true');
  hamburger.setAttribute('aria-label', 'Close navigation');
  sidebar.querySelector<HTMLInputElement>('#sidebarSearch')?.focus();
});
overlay.addEventListener('click', () => closeSidebar(true));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && sidebar.classList.contains('open')) {
    event.preventDefault();
    closeSidebar(true);
  }
});
mobileMenu.addEventListener('change', () => closeSidebar());

// ── Topic view ───────────────────────────────────────────────

async function openTopic(id: string, signal: AbortSignal): Promise<void> {
  app.innerHTML = `<div class="loading-state"><span class="loading-dot"></span><span class="loading-dot"></span><span class="loading-dot"></span></div>`;

  const content = await loadModuleContent(id);
  if (signal.aborted) return;
  if (content) {
    const meta = MODULE_INDEX.find(m => m.id === id);
    if (meta) {
      content.updatedAt = meta.updatedAt;
      content.changeType = meta.changeType;
      content.changeSummary = meta.changeSummary;
    }
  }
  if (!content) {
    document.title = 'Not found — Banking Rails to Digital Finance';
    app.innerHTML = `
      <div class="not-found">
        <h1>Topic not found</h1>
        <p class="sub">The requested topic does not exist. It may have been renamed or removed.</p>
        <button class="back-btn" id="backBtn">← All topics</button>
      </div>
    `;
    app.querySelector<HTMLElement>('#backBtn')!.addEventListener('click', () => navigate('/'));
    return;
  }
  document.title = content.title + ' — Banking Rails to Digital Finance';
  const lab = id === 'bank-accounting' ? await import('./accounting/lab') : undefined;
  if (signal.aborted) return;
  if (lab) app.classList.add('accounting-topic');
  await renderModule(app, content, signal, lab);
  if (signal.aborted) return;
  app.querySelector<HTMLElement>('#backBtn')!.addEventListener('click', () => navigate('/'));

  if (learningTopics.some(topic => topic.id === id)) {
    const footer = document.createElement('div');
    footer.className = 'complete-footer';
    app.appendChild(footer);
    renderCompleteButton(footer, id);
  }
  if (location.hash) focusSection(location.hash);
}

function renderCompleteButton(footer: HTMLElement, moduleId: string): void {
  const done = isComplete(moduleId);
  footer.innerHTML = `
    <button class="complete-btn ${done ? 'complete-btn-done' : ''}" id="completeBtn">
      ${done ? '✓ Explored — tap to unmark' : 'Mark as explored'}
    </button>
  `;
  footer.querySelector<HTMLButtonElement>('#completeBtn')!.addEventListener('click', () => {
    toggleComplete(moduleId);
    renderCompleteButton(footer, moduleId);
    renderSidebar();
    updateSidebarActive(location.pathname);
  });
}

// ── Not found ────────────────────────────────────────────────

function renderNotFound(): void {
  document.title = 'Page not found — Banking Rails to Digital Finance';
  app.innerHTML = `
    <div class="not-found">
      <h1>Page not found</h1>
      <p class="sub">This URL doesn't match any topic or page on this site.</p>
      <button class="back-btn" id="backBtn">← All topics</button>
    </div>
  `;
  app.querySelector<HTMLElement>('#backBtn')!.addEventListener('click', () => navigate('/'));
}

// ── Contact ──────────────────────────────────────────────────

function renderContact(): void {
  document.title = 'Contact — Banking Rails to Digital Finance';
  app.innerHTML = `
    <button class="back-btn" id="backBtn">← All topics</button>
    <div class="topic-header">
      <span class="eyebrow">Contact</span>
      <h1>Get in touch</h1>
      <p class="sub">Found a bug, have a suggestion, or just want to say hi?</p>
    </div>
    <form id="contactForm" class="contact-form">
      <label class="field-label" for="cf-name">Name</label>
      <input class="field-input" id="cf-name" name="name" type="text" autocomplete="name" />

      <label class="field-label" for="cf-email">Email *</label>
      <input class="field-input" id="cf-email" name="email" type="email" autocomplete="email" required />

      <label class="field-label" for="cf-message">Message *</label>
      <textarea class="field-input field-textarea" id="cf-message" name="message" rows="5" required></textarea>

      <input class="hp-field" id="cf-hp" name="honeypot" type="text" tabindex="-1" autocomplete="off" />

      <button class="submit-btn" type="submit">Send message</button>
      <div id="contactStatus" class="contact-status"></div>
    </form>
  `;

  app.querySelector<HTMLElement>('#backBtn')!.addEventListener('click', () => navigate('/'));

  const form = app.querySelector<HTMLFormElement>('#contactForm')!;
  const statusEl = app.querySelector<HTMLElement>('#contactStatus')!;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = form.querySelector<HTMLButtonElement>('.submit-btn')!;
    submitBtn.disabled = true;
    statusEl.textContent = '';
    statusEl.className = 'contact-status';

    const payload = {
      name: (form.elements.namedItem('name') as HTMLInputElement).value,
      email: (form.elements.namedItem('email') as HTMLInputElement).value,
      message: (form.elements.namedItem('message') as HTMLTextAreaElement).value,
      honeypot: (form.elements.namedItem('honeypot') as HTMLInputElement).value,
    };

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.status === 'ok') {
        statusEl.textContent = 'Sent, thanks!';
        statusEl.className = 'contact-status status-ok';
        form.reset();
      } else {
        statusEl.textContent = data.error ?? 'Something went wrong. Try again in a moment.';
        statusEl.className = 'contact-status status-error';
      }
    } catch {
      statusEl.textContent = 'Could not reach the server. Try again in a moment.';
      statusEl.className = 'contact-status status-error';
    } finally {
      submitBtn.disabled = false;
    }
  });
}

// ── Visit counter (only once per session) ────────────────────

let visitRecorded = false;
async function recordVisitCount(): Promise<void> {
  const el = sidebar.querySelector<HTMLSpanElement>('#visitCount');
  if (!el) return;
  try {
    const method = visitRecorded ? 'GET' : 'POST';
    const res = await fetch('/api/visits', { method });
    if (!res.ok) { el.style.display = 'none'; return; }
    const data = await res.json();
    const count = data?.count;
    if (typeof count !== 'number' || count < 0) { el.style.display = 'none'; return; }
    el.textContent = `${count} visits`;
    visitRecorded = true;
  } catch {
    el.style.display = 'none';
  }
}

// ── Session timer ────────────────────────────────────────────

let timerStarted = false;
function startSessionTimer(): void {
  if (timerStarted) return;
  timerStarted = true;
  updateSessionDisplay();
  setInterval(updateSessionDisplay, 60_000);
}

function updateSessionDisplay(): void {
  const el = sidebar.querySelector<HTMLSpanElement>('#sessionTime');
  if (!el) return;
  const mins = Math.floor((Date.now() - sessionStart) / 60_000);
  el.textContent = mins < 1 ? '<1 min' : `${mins} min`;
}

// ── Boot ─────────────────────────────────────────────────────

renderSidebar();
route(location.pathname);
