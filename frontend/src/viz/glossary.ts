import type { GlossaryEntry } from '../content/glossary';
import { glossaryMatches } from '../content/reference';
import { MODULE_INDEX } from '../content/registry';

export function renderGlossary(container: HTMLElement, entries: GlossaryEntry[]): void {
  container.innerHTML = `
    <label class="field-label" for="glossaryFilter">Find a term</label>
    <input class="field-input" id="glossaryFilter" type="search" placeholder="Term, acronym or definition">
    <p class="reference-status" role="status"></p>
    <div class="glossary-list"></div>`;
  const filter = container.querySelector<HTMLInputElement>('input')!;
  const list = container.querySelector<HTMLElement>('.glossary-list')!;
  const status = container.querySelector<HTMLElement>('[role=status]')!;
  const rows = entries.map(entry => {
    const row = document.createElement('article');
    row.className = 'glossary-entry';
    row.id = `term-${entry.id}`;
    row.tabIndex = -1;
    const heading = document.createElement('h2');
    const permalink = document.createElement('a');
    permalink.href = `#${row.id}`;
    permalink.textContent = entry.term;
    heading.append(permalink);
    const definition = document.createElement('p');
    definition.textContent = entry.definition;
    const links = document.createElement('div');
    links.className = 'glossary-links';
    for (const path of entry.topics) {
      const [id] = path.split('#');
      const topic = MODULE_INDEX.find(item => item.id === id);
      if (!topic) continue;
      const link = document.createElement('a');
      link.href = `/topic/${path}`;
      link.dataset.topic = id;
      link.textContent = topic.title;
      links.append(link);
    }
    row.append(heading, definition, links);
    list.append(row);
    return row;
  });
  function update() {
    let count = 0;
    entries.forEach((entry, index) => {
      rows[index].hidden = !glossaryMatches(entry, filter.value);
      if (!rows[index].hidden) count++;
    });
    status.textContent = count ? `${count} ${count === 1 ? 'term' : 'terms'}` : 'No matching terms. Try a shorter word or acronym.';
  }
  filter.addEventListener('input', update);
  update();
}
