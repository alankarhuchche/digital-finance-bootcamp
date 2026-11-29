import { searchReference } from '../content/reference';
import { MODULE_INDEX } from '../content/registry';
import { isPlainClick } from '../utils/share';

export function bindSidebarSearch(sidebar: HTMLElement, navigate: (path: string) => void): void {
  const input = sidebar.querySelector<HTMLInputElement>('#sidebarSearch')!;
  const catalogue = sidebar.querySelector<HTMLElement>('#sidebarNav')!;
  const results = sidebar.querySelector<HTMLElement>('#referenceSearchResults')!;
  const status = sidebar.querySelector<HTMLElement>('#searchCount')!;
  let sections: Record<string, { id: string; title: string }[]> = {};
  let loading: Promise<void> | undefined;

  function update() {
    const query = input.value.trim();
    catalogue.hidden = !!query;
    results.hidden = !query;
    results.replaceChildren();
    status.textContent = '';
    if (!query) return;
    const matches = searchReference(query, MODULE_INDEX, sections);
    const shown = matches.slice(0, 30);
    status.textContent = matches.length > shown.length ? `First ${shown.length} of ${matches.length} matches`
      : matches.length ? `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}`
      : 'No matches. Try another term.';
    for (const match of shown) {
      const link = document.createElement('a');
      link.className = 'nav-item search-result';
      link.href = match.href;
      const label = document.createElement('span');
      label.textContent = match.label;
      const context = document.createElement('small');
      context.textContent = match.context;
      link.append(label, context);
      results.append(link);
    }
  }

  input.addEventListener('input', () => {
    update();
    if (input.value.trim() && !loading) {
      loading = import('../generated/topic-sections.json').then(module => {
        sections = module.default;
        if (input.isConnected) update();
      }).catch(() => { loading = undefined; });
    }
  });
  input.addEventListener('keydown', event => {
    const first = results.querySelector<HTMLAnchorElement>('a');
    if (event.key === 'Enter' && first && !event.isComposing) {
      event.preventDefault();
      navigate(first.pathname + first.hash);
    }
  });
  results.addEventListener('click', event => {
    const link = (event.target as Element).closest<HTMLAnchorElement>('a');
    if (!link || !isPlainClick(event)) return;
    event.preventDefault();
    navigate(link.pathname + link.hash);
  });
}
