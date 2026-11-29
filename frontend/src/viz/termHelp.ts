import { glossaryFor } from '../content/reference';
import { TERM_DEFINITIONS } from '../content/termDefinitions';

// Sorted longest-alias-first so longer matches win over shorter overlapping ones.
const sortedDefs = [...TERM_DEFINITIONS]
  .flatMap(d => d.aliases.map(a => ({ alias: a, def: d })))
  .sort((a, b) => b.alias.length - a.alias.length);

/**
 * Wraps the first occurrence of each known term alias in a definition button.
 *
 * Safe design: splits the input into text segments and HTML-tag segments,
 * then finds all matches in the *original* text segments using range tracking.
 * Generated HTML is never re-scanned, so a term's definition text cannot
 * accidentally match another term inside an injected attribute value.
 */
export function enhanceTerms(rawInput: string): string {
  // Split into alternating [text, <tag>, text, <tag>, ...] segments.
  // HTML tags are passed through verbatim; only text segments are processed.
  const TAG_RE = /(<[^>]+>)/g;
  const segments = rawInput.split(TAG_RE);

  // One enhancement per term across the whole call (consistent with previous behaviour).
  const seenTerms = new Set<string>();

  let interactiveDepth = 0;
  const processed = segments.map(seg => {
    if (seg === '') return seg;
    if (seg.startsWith('<')) {
      if (/^<(a|button|summary)(?:\s|>)/i.test(seg)) interactiveDepth++;
      if (/^<\/(a|button|summary)\s*>/i.test(seg)) interactiveDepth--;
      return seg;
    }
    if (interactiveDepth > 0) return seg;

    // Find all non-overlapping term matches within this text segment.
    // Positions refer to the original segment, not any generated HTML.
    type Match = {
      start: number;
      end: number;
      matchText: string;
      def: (typeof sortedDefs)[0]['def'];
    };
    const matches: Match[] = [];

    for (const { alias, def } of sortedDefs) {
      if (seenTerms.has(def.term)) continue;

      const escapedAlias = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(?<![\\w/\\-])${escapedAlias}(?![\\w/\\-"<])`, 'g');

      let m: RegExpExecArray | null;
      while ((m = re.exec(seg)) !== null) {
        const start = m.index;
        const end = start + m[0].length;
        // Only record if this range does not overlap an already-claimed match.
        if (!matches.some(e => start < e.end && end > e.start)) {
          matches.push({ start, end, matchText: m[0], def });
          seenTerms.add(def.term);
          break; // first occurrence only — move on to the next term
        }
      }
    }

    if (matches.length === 0) return seg; // no matches — pass through unchanged

    // Build the output from sorted ranges in a single pass.
    // Text between matches is copied verbatim from the original segment;
    // it is never fed back through term matching.
    matches.sort((a, b) => a.start - b.start);
    const parts: string[] = [];
    let pos = 0;

    for (const { start, end, matchText, def } of matches) {
      if (start > pos) parts.push(seg.slice(pos, start));

      const fullFormAttr = def.fullForm ? ` data-full="${escAttr(def.fullForm)}"` : '';
      const entry = glossaryFor(def.term);
      const path = entry ? `/topic/glossary#term-${entry.id}` : def.glossaryId ? `/topic/${def.glossaryId}` : '';
      const glossaryAttr = path ? ` data-glossary="${escAttr(path)}"` : '';

      parts.push(
        `<span class="term-wrap"><button type="button" class="term-help" aria-expanded="false"` +
        ` aria-label="Define ${escAttr(matchText)}"` +
        ` data-term="${escAttr(def.term)}"${fullFormAttr}${glossaryAttr}` +
        ` data-simple="${escAttr(def.simple)}">${matchText}</button></span>`
      );
      pos = end;
    }

    if (pos < seg.length) parts.push(seg.slice(pos));
    return parts.join('');
  });

  return processed.join('');
}

let open: { button: HTMLButtonElement; panel: HTMLElement } | null = null;

function closeDefinition(): void {
  if (!open) return;
  open.button.setAttribute('aria-expanded', 'false');
  open.button.removeAttribute('aria-controls');
  open.panel.remove();
  open = null;
}

// One delegated handler also covers the terms created when a reader switches scenes.
document.addEventListener('click', event => {
  const target = event.target;
  if (!(target instanceof Element) || open?.panel.contains(target)) return;
  const button = target.closest<HTMLButtonElement>('button.term-help');
  const alreadyOpen = button && button === open?.button;
  closeDefinition();
  if (!button || alreadyOpen) return;

  const { term, full, simple, glossary } = button.dataset;
  const panel = document.createElement('span');
  panel.id = 'term-definition-panel';
  panel.className = 'term-help__popover';
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-label', 'Definition of ' + term);
  const label = document.createElement('span');
  label.className = 'term-help__full';
  label.textContent = full ? `${term} — ${full}` : term ?? '';
  const definition = document.createElement('span');
  definition.className = 'term-help__text';
  definition.textContent = simple ?? '';
  panel.append(label, definition);
  if (glossary) {
    const link = document.createElement('a');
    link.className = 'term-help__link';
    link.href = glossary;
    link.textContent = glossary.includes('#term-') ? 'View glossary entry' : 'Read the topic';
    panel.append(link);
  }
  button.after(panel);
  button.setAttribute('aria-expanded', 'true');
  button.setAttribute('aria-controls', panel.id);
  open = { button, panel };
  const box = panel.getBoundingClientRect();
  const left = Math.max(8, Math.min(box.left, innerWidth - box.width - 8));
  panel.style.left = (left - box.left) + 'px';
  if (box.bottom > innerHeight - 8 && button.getBoundingClientRect().top > box.height + 8) {
    panel.style.top = 'auto';
    panel.style.bottom = '100%';
    panel.style.margin = '0 0 6px';
  }
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !open) return;
  if (open.panel.contains(document.activeElement)) open.button.focus();
  closeDefinition();
});

function escAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
