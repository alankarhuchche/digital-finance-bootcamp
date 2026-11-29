import { GLOSSARY, type GlossaryEntry } from './glossary.ts';
import { TERM_DEFINITIONS } from './termDefinitions.ts';
import type { ModuleMeta } from './types';

export function normalise(text: string): string {
  return text.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase()
    .replace(/iz(?=e|ation|ing)/g, 'is').replace(/[^a-z0-9]+/g, ' ').trim();
}

const aliasesById = new Map<string, string[]>();
const glossaryByName = new Map<string, GlossaryEntry>();
for (const entry of GLOSSARY) {
  const names = [entry.term, entry.id, ...entry.term.split(/[()/]/)].map(normalise).filter(Boolean);
  aliasesById.set(entry.id, names);
  for (const name of names) glossaryByName.set(name, entry);
}
for (const def of TERM_DEFINITIONS) {
  const names = [def.term, ...def.aliases, def.fullForm ?? ''].map(normalise).filter(Boolean);
  const entry = names.map(name => glossaryByName.get(name)).find(Boolean);
  if (entry) {
    aliasesById.get(entry.id)!.push(...names);
    for (const name of names) glossaryByName.set(name, entry);
  }
}

export function glossaryFor(term: string): GlossaryEntry | undefined {
  return glossaryByName.get(normalise(term));
}

function containsWords(text: string, query: string): boolean {
  return query.split(' ').every(word => text.includes(word));
}

export function glossaryMatches(entry: GlossaryEntry, query: string): boolean {
  const text = [entry.term, ...(aliasesById.get(entry.id) ?? []), entry.definition].join(' ');
  return containsWords(normalise(text), normalise(query));
}

export interface ReferenceResult {
  label: string;
  context: string;
  href: string;
}

type Sections = Record<string, { id: string; title: string }[]>;

export function searchReference(input: string, topics: ModuleMeta[], sections: Sections): ReferenceResult[] {
  const query = normalise(input);
  if (!query) return [];
  const ranked = new Map<string, ReferenceResult & { rank: number }>();
  function add(rank: number, label: string, context: string, href: string) {
    const prev = ranked.get(href);
    if (!prev || prev.rank > rank) ranked.set(href, { rank, label, context, href });
  }

  for (const entry of GLOSSARY) {
    const names = aliasesById.get(entry.id)!;
    const exact = names.includes(query);
    if (!exact && !containsWords(names.join(' '), query)) continue;
    add(exact ? 0 : 4, entry.term, 'Glossary', `/topic/glossary#term-${entry.id}`);
    if (exact) {
      for (const destination of entry.topics) {
        const [id, anchor] = destination.split('#');
        const topic = topics.find(item => item.id === id);
        if (!topic) continue;
        const section = sections[id]?.find(item => item.id === anchor);
        add(2, section?.title ?? topic.title, section ? topic.title : 'Related topic', `/topic/${destination}`);
      }
    }
  }
  for (const topic of topics) {
    if (!topic.ready) continue;
    const title = normalise(topic.title);
    const path = `/topic/${topic.id}`;
    if (containsWords(title, query)) add(title === query ? 1 : 3, topic.title, 'Topic', path);
    else if (containsWords(normalise(topic.summary), query)) add(6, topic.title, 'Topic', path);
    for (const section of sections[topic.id] ?? []) {
      const name = normalise(section.title);
      if (containsWords(name, query)) add(name === query ? 1 : 5, section.title, topic.title, `${path}#${section.id}`);
    }
  }
  return Array.from(ranked.values()).sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label));
}
