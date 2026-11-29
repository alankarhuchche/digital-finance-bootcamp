// Include only headings in the browser search index. Full topic content stays lazy-loaded.
import { readdir, mkdir, writeFile } from 'node:fs/promises';
import { topicSections } from '../src/content/sections.ts';

const modules = new URL('../src/content/modules/', import.meta.url);
const out = new URL('../src/generated/', import.meta.url);
const index: Record<string, { id: string; title: string }[]> = {};
for (const file of (await readdir(modules)).filter(name => name.endsWith('.ts')).sort()) {
  const { default: topic } = await import(new URL(file, modules).href);
  index[topic.id] = topicSections(topic.blocks).map(({ id, title }) => ({ id, title }));
}
await mkdir(out, { recursive: true });
await writeFile(new URL('topic-sections.json', out), JSON.stringify(index));
