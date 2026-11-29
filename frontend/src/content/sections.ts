import type { ContentBlock } from './types';

export interface TopicSection {
  index: number;
  id: string;
  title: string;
}

export function topicSections(blocks: ContentBlock[]): TopicSection[] {
  const used = new Set<string>();
  const sections: TopicSection[] = [];
  blocks.forEach((block, index) => {
    const chapter = block.kind === 'chapter' ? block.data : null;
    const title = chapter?.title ?? ('heading' in block ? block.heading : undefined);
    if (!title) return;
    const slug = title.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const base = chapter?.id ?? block.anchor ?? `section-${slug}`;
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    sections.push({ index, id, title });
  });
  return sections;
}
