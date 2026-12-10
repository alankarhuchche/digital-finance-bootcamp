// pageText.ts
// What the page assistant is given to answer from. It says "That isn't covered on this page" when
// its text doesn't hold an answer, so passages() reads every block, and reference() picks the
// passages that bear on the question.

import type { ContentBlock, ModuleContent } from '../content/types';
import { gbtdHookPlainText, gbtdScenePlainText, useCaseAtlasPlainText } from '../data/gbtdStoryText.ts';

/**
 * The most text sent with a question. Under half of the topics fit whole. For the rest, the closest
 * passages got better answers than the whole page when both were tried, and they cost less to send.
 */
export const MAX_REFERENCE = 8_000;

export interface Passage {
  /** The chapter and section it sits under. */
  heading: string;
  text: string;
  /** The reader has it on screen. */
  inView: boolean;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' };

export function plain(html: string): string {
  return html
    .replace(/<\/(p|li|h\d|div|tr)>|<br\s*\/?>/g, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&(amp|lt|gt|quot|nbsp);/g, (_, name: string) => ENTITIES[name])
    .trim();
}

const pairs = (rows: [string, string | undefined][]): string =>
  rows.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join('. ');

/** There is no default case: a new block kind fails the type check until its text is added here. */
function blockText(block: ContentBlock, rendered: () => string): string | string[] {
  switch (block.kind) {
    case 'text':
      return block.body;
    case 'callout':
      return block.data.body;
    case 'glossary':
      return block.data.map(e => `${e.term}: ${e.definition}`);
    case 'stack':
      return [...block.data.map(l => `${l.label}: ${l.detail}${l.examples ? ` Examples: ${l.examples}` : ''}`), block.note ?? ''];
    case 'scatter':
      return [
        `Axes: ${block.data.axisX} and ${block.data.axisY}`,
        ...block.data.points.map(p => `${p.label}: ${p.detail.title}. ${pairs(p.detail.fields.map(f => [f.k, f.v]))}`),
      ];
    case 'flow':
      return [...block.data.boxes.map(b => `${b.caption}: ${b.value}${b.detail ? `. ${b.detail}` : ''}`), block.data.caption ?? ''];
    case 'matrix':
      return block.data.items.map(i => `${i.label}. ${pairs(i.values.map((v, n) => [block.data.columns[n] ?? '', v]))}`);
    case 'timeline':
      return block.data.events.map(e => `${e.date}${e.status === 'upcoming' || e.status === 'deadline' ? ` (${e.status})` : ''}: ${e.title}. ${e.detail}`);
    case 'map':
      return [
        ...block.data.initiatives.map(i => `${i.country}: ${i.name ? `${i.name}, ` : ''}${i.status === 'none' ? 'no active project' : i.status}`),
        ...block.data.crossBorderProjects.map(p => `${p.name}: ${p.description} Participants: ${p.participants}`),
      ];
    case 'case':
      return [
        `${block.data.title} (${block.data.dateRange})`,
        block.data.whatHappened,
        block.data.whyItMatters,
        `Source: ${block.data.source}. Verified as of ${block.data.verifiedAsOf}`,
      ];
    case 'scale':
      return [...block.data.items.map(i => `${i.label}: ${i.value} (${block.data.unit})${i.detail ? `. ${i.detail}` : ''}`), block.data.note ?? ''];
    case 'money-cards':
      return block.data.cards.map(c => `${c.label} (${c.riskLabel}). ${pairs(c.fields.map(f => [f.k, f.v]))}. ${c.detail}`);
    case 'comparison':
      return block.data.columns.map(c => `${c.title}${c.subtitle ? ` (${c.subtitle})` : ''}. ${pairs(c.points.map(p => [p.label, p.value]))}`);
    case 'chapter':
      return block.data.job ?? block.data.title;
    case 'status-cards':
      return block.data.cards.map(c => `${c.title} (${c.status}): ${c.body}${c.who ? ` According to: ${c.who}` : ''}`);
    case 'usecase-atlas':
      return useCaseAtlasPlainText(block.data);
    case 'gbtd-hook':
      return gbtdHookPlainText(block.data);
    case 'gbtd-scene':
      return gbtdScenePlainText(block.data);
    case 'what-moves-visual':
    case 'swift-role-map':
    case 'gbtd-explorer':
    case 'sc-scene':
      return rendered();
    // Left out on purpose: the assistant shouldn't hand over quiz answers, and the chapter list
    // repeats the chapter headings.
    case 'quiz':
    case 'chapter-nav':
      return '';
  }
}

/**
 * @param rendered the text on screen for a block. Used for visuals that keep their words in code rather
 *   than in the block's data, in whatever state the reader has left them.
 */
export function passages(blocks: ContentBlock[], rendered: (index: number) => string, inView: (index: number) => boolean): Passage[] {
  let chapter = '';
  let section = '';
  return blocks.flatMap((block, index) => {
    const lines = [blockText(block, () => rendered(index))].flat().flatMap(t => plain(t).split('\n')).map(t => t.trim()).filter(Boolean);
    if (block.kind === 'chapter') {
      chapter = `Chapter ${block.data.num}: ${block.data.title}`;
      section = '';
    } else if (lines.length && 'heading' in block && block.heading) section = block.heading;
    const heading = [chapter, section].filter(Boolean).join(' · ');
    return lines.map(text => ({ heading, text, inView: inView(index) }));
  });
}

// Words that say nothing about which passage is wanted, including those used to ask about a whole page.
const COMMON = new Set((
  'about after all also am an and any are article as at be because been before between but by can could describe did do does ' +
  'each explain for from get give go had has have he help her him his how if in into is it its just key like made main make may me ' +
  'mean means more most much my no not of on one only or other our out over overview page plain please point points say says section ' +
  'she should show simple so some such summarise summarize summary takeaway takeaways tell terms than that the their them then there ' +
  'these they this those through tldr to topic under up us use very was we were what when where which while who why will with without ' +
  'work works would you your'
).split(' '));

/** Word stems to match on: "settles", "settled" and "settlement" all become "settle". The US is kept apart from "us". */
function stems(text: string): Set<string> {
  const words = text.replace(/\bUS\b/g, 'usa').toLowerCase().match(/[a-z0-9]+(?:[+&/][a-z0-9]+)*/g) ?? [];
  return new Set(words.filter(w => w.length > 1 && !COMMON.has(w)).map(w => w.replace(/s$/, '').slice(0, 6)));
}

/**
 * The page's title, summary and outline, then as many passages as fit. Those that share the question's rarer
 * words come first, then the rest of their section, then what's on screen, then the page from the top.
 */
export function reference(topic: Pick<ModuleContent, 'title' | 'summary'>, all: Passage[], question: string): string {
  const headings = (list: Passage[]) => [...new Set(list.map(p => p.heading))].filter(Boolean).join('; ');
  const onScreen = headings(all.filter(p => p.inView));
  const top = [`# ${topic.title}`, topic.summary, `Sections: ${headings(all)}`, onScreen && `On the visitor's screen now: ${onScreen}`].filter(Boolean).join('\n');

  const found = all.map(p => stems(`${p.heading} ${p.text}`));
  const match = all.map(() => 0);
  for (const stem of stems(question)) {
    const uses = found.filter(words => words.has(stem)).length;
    found.forEach((words, at) => { if (words.has(stem)) match[at] += Math.log(1 + all.length / uses); });
  }
  const bestIn = new Map<string, number>();
  all.forEach((p, at) => bestIn.set(p.heading, Math.max(bestIn.get(p.heading) ?? 0, match[at])));

  let room = MAX_REFERENCE - top.length;
  const kept = all
    .map((passage, at) => ({ ...passage, at, score: match[at] + bestIn.get(passage.heading)! / 2 }))
    .sort((a, b) => b.score - a.score || Number(b.inView) - Number(a.inView) || a.at - b.at)
    .filter(({ heading, text }) => {
      const size = heading.length + text.length + 6;
      if (size > room) return false;
      room -= size;
      return true;
    })
    .sort((a, b) => a.at - b.at);

  // Headings are marked, or the model misses them and says a section the reader names isn't covered.
  return [top, ...kept.flatMap((p, i) => (p.heading === kept[i - 1]?.heading ? [p.text] : [`\n## ${p.heading || topic.title}`, p.text]))].join('\n');
}
