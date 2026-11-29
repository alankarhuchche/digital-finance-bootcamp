import { MODULE_INDEX, CATEGORIES } from '../content/registry';
import { isComplete } from '../progress';
import { staggerEntrance } from '../animate';
import { renderRailExplorer } from '../viz/railExplorer';
import { renderBankRouteMap } from '../viz/bankRouteMap';
import { isPlainClick, paymentJourneyPath } from '../utils/share';
import { focusSection, writeHistory } from '../utils/navigation';

const routeReading: Record<string, { href: string; label: string }> = {
  domestic: { href: '/topic/existing-rails#uk-payment-rails', label: 'Compare UK payment rails →' },
  tokenised: { href: '/topic/settlement#bond-settlement', label: 'Work through a bond settlement →' },
  'cross-border': { href: paymentJourneyPath('compare', 'bank-only'), label: 'Compare four ways to pay this supplier →' },
  stablecoin: { href: paymentJourneyPath('sandwich'), label: 'Follow the stablecoin route to a bank account →' },
};

export function renderHomePage(
  app: HTMLElement,
  navigate: (path: string) => void,
  onRendered: () => void
): void {
  document.title = 'Banking Rails to Digital Finance';

  app.innerHTML = `
    <div class="landing-header">
      <h1 class="landing-title">Banking Rails<br>to Digital Finance</h1>
      <p class="landing-thesis">Today's payments digitised the instruction. Digital finance digitises the instrument, the rules, the settlement and the audit trail.</p>
      <p class="landing-positioning">An authored practitioner reference for where today's payment rails end and where digital finance genuinely changes settlement, liquidity and reconciliation. Not a course, not a vendor pitch.</p>
      <nav class="landing-actions" aria-label="Get started">
        <a class="jump-link landing-primary" href="${paymentJourneyPath('correspondent')}">Follow a £1,000 payment</a>
        <a class="jump-link" href="#topics-section">Browse all topics</a>
      </nav>
    </div>

    <div class="hero-contrast">
      <div class="hero-card">
        <div class="hero-card-label">What the customer sees</div>
        <div class="hero-card-body hero-card-customer">
          <span class="hero-keyword">Tap. Approved. Paid.</span>
        </div>
      </div>
      <div class="hero-card">
        <div class="hero-card-label">What the banking system does underneath</div>
        <div class="hero-card-body hero-card-system">
          <span class="hero-detail">Authorisation, scheme messaging, ledger updates, clearing, settlement, interchange, reconciliation, fraud controls.</span>
        </div>
      </div>
      <div class="hero-card">
        <div class="hero-card-label">What digital finance changes</div>
        <div class="hero-card-body hero-card-digital">
          <span class="hero-detail">Tokenised money, programmable rules, shared ledgers, atomic settlement, richer audit trails, new control models.</span>
        </div>
      </div>
    </div>

    <nav class="homepage-jump" aria-label="Jump to section">
      <a href="#route-section" class="jump-link">Route map</a>
      <a href="#rails-section" class="jump-link">Explore rails</a>
      <a href="#finality-section" class="jump-link">See finality gap</a>
    </nav>

    <section class="brm-section" id="route-section" tabindex="-1">
      <h2 class="section-heading">From instruction to evidence</h2>
      <p class="brm-supporting">One instruction can travel through many rails. The bank's job is to choose the route that satisfies liability, liquidity, finality, compliance, reconciliation and evidence.</p>
      <div id="bankRouteMapMount"></div>
      <div class="brm-topics-cta">
        <a href="#topics-section" class="brm-topics-link">Browse all topics →</a>
      </div>
    </section>

    <section class="rail-explorer-section" id="rails-section" tabindex="-1">
      <h2 class="section-heading">Explore the rails</h2>
      <p class="section-intro">Ten rails, compared on what actually matters operationally: what moves, where finality sits, who carries settlement risk in the gap, and where reconciliation still happens by hand.</p>
      <div id="railExplorerMount"></div>
    </section>

    <section class="finality-section" id="finality-section" tabindex="-1">
      <h2 class="section-heading">Payment speed is not settlement speed</h2>
      <p class="section-intro">A payment can feel complete before it is legally final, funded and reconciled. Select a rail to see where the customer experience ends and where the banking operation actually completes.</p>
      <div id="finalityMount">
        <p class="finality-loading" style="color: var(--text-dim); font-size: 13px;">Loading settlement gap visualiser…</p>
      </div>
    </section>

    ${renderRecentlyUpdated()}

    <section id="topics-section" tabindex="-1" aria-label="All topics">
      <p class="landing-start">Start with <strong>Payments fundamentals</strong> if you're new, or jump to any topic. Topics build on each other in the order shown, but each one stands on its own.</p>
      <div id="topicIndex">${renderCategoryIndex()}</div>
    </section>
  `;

  const mapLink = app.querySelector<HTMLAnchorElement>('.brm-topics-link')!;
  const routeMapMount = app.querySelector<HTMLElement>('#bankRouteMapMount');
  if (routeMapMount) renderBankRouteMap(routeMapMount, scenario => {
    const destination = routeReading[scenario.id];
    mapLink.href = destination?.href ?? '#topics-section';
    mapLink.textContent = destination?.label ?? 'Browse all topics →';
  });

  app.querySelectorAll<HTMLAnchorElement>('.jump-link, .brm-topics-link').forEach(link => {
    link.addEventListener('click', e => {
      if (!isPlainClick(e)) return;
      e.preventDefault();
      if (link.pathname !== location.pathname) {
        navigate(link.pathname + link.search + link.hash);
        return;
      }
      if (link.hash !== location.hash) writeHistory(link.hash);
      focusSection(link.hash, matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');
    });
  });

  // Rail Explorer — load immediately (already bundled)
  const explorerMount = app.querySelector<HTMLElement>('#railExplorerMount');
  if (explorerMount) renderRailExplorer(explorerMount);

  // Finality Visualiser — lazy-load when section enters viewport
  const finalityMount = app.querySelector<HTMLElement>('#finalityMount');
  if (finalityMount) {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          observer.disconnect();
          import('../viz/finalityVisualiser').then(({ renderFinalityVisualiser }) => {
            finalityMount.innerHTML = '';
            renderFinalityVisualiser(finalityMount);
          });
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(finalityMount);
  }

  bindTopicCards(app, navigate);
  staggerEntrance(app, '.topic-card', 30);
  onRendered();
}

function renderCategoryIndex(): string {
  return CATEGORIES.map(cat => {
    const topics = cat.ids
      .map(id => MODULE_INDEX.find(x => x.id === id))
      .filter((m): m is (typeof MODULE_INDEX)[number] => !!m);

    if (topics.length === 0) return '';

    return `
      <div class="category-section" data-cat="${cat.label}">
        <div class="category-label">${cat.label}</div>
        <div class="topic-grid">
          ${topics.map(renderTopicCard).join('')}
        </div>
      </div>
    `;
  }).join('');
}

function renderTopicCard(m: (typeof MODULE_INDEX)[number]): string {
  const done = m.ready && m.id !== 'glossary' && isComplete(m.id);
  const badgeLabel = m.changeType === 'new' ? 'New' : m.changeType === 'expanded' ? 'Expanded' : m.changeType === 'updated' ? 'Updated' : '';
  return `
    <div class="topic-card anim-stagger ${done ? 'topic-card-done' : ''}" data-id="${m.id}" data-ready="${m.ready}" role="button" tabindex="0">
      <div class="topic-info">
        ${badgeLabel ? `<span class="topic-badge topic-badge-${m.changeType}">${badgeLabel}</span>` : ''}
        <h3>${m.title}</h3>
        <p>${m.summary}</p>
      </div>
      ${done ? '<span class="topic-check">✓</span>' : '<span class="topic-go">▸</span>'}
    </div>
  `;
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${d} ${months[m - 1]} ${y}`;
}

function renderRecentlyUpdated(): string {
  const updated = MODULE_INDEX
    .filter(m => m.changeType)
    .sort((a, b) => {
      if (a.updatedAt && b.updatedAt) return b.updatedAt.localeCompare(a.updatedAt);
      if (a.updatedAt) return -1;
      if (b.updatedAt) return 1;
      return 0;
    })
    .slice(0, 5);

  if (updated.length === 0) return '';

  const items = updated.map(m => {
    const badge = m.changeType === 'new' ? 'New' : m.changeType === 'expanded' ? 'Expanded' : 'Updated';
    const date = m.updatedAt ? formatDate(m.updatedAt) : '';
    return `
      <div class="recently-updated-item" data-id="${m.id}" role="button" tabindex="0" aria-label="Go to ${m.title}">
        <div class="recently-updated-meta">
          <span class="topic-badge topic-badge-${m.changeType}">${badge}</span>
          <span>${m.title}</span>
          ${date ? `<span>·</span><span>${date}</span>` : ''}
        </div>
        ${m.changeSummary ? `<p class="recently-updated-summary">${m.changeSummary}</p>` : ''}
      </div>`;
  }).join('');

  return `
    <div class="recently-updated">
      <p class="recently-updated-heading">Recently updated</p>
      <div class="recently-updated-list">${items}</div>
    </div>`;
}

function bindTopicCards(app: HTMLElement, navigate: (path: string) => void): void {
  app.querySelectorAll<HTMLElement>('.topic-card[data-ready="true"]').forEach(card => {
    const handler = () => navigate(`/topic/${card.dataset.id!}`);
    card.addEventListener('click', handler);
    card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handler(); } });
  });
  app.querySelectorAll<HTMLElement>('.recently-updated-item').forEach(item => {
    const handler = () => navigate(`/topic/${item.dataset.id!}`);
    item.addEventListener('click', handler);
    item.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handler(); } });
  });
}
