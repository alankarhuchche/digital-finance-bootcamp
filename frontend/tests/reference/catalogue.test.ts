import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { MODULE_INDEX } from '../../src/content/registry.ts';
import { topicSections } from '../../src/content/sections.ts';
import { GLOSSARY } from '../../src/content/glossary.ts';
import { searchReference, glossaryMatches, glossaryFor } from '../../src/content/reference.ts';
import { RELATED_READING } from '../../src/content/relatedReading.ts';
import { completedCount, toggleComplete } from '../../src/progress.ts';

const modules = new URL('../../src/content/modules/', import.meta.url);
const sections = {};
const metadata = {};
for (const file of (await readdir(modules)).filter(file => file.endsWith('.ts'))) {
  const { default: topic } = await import(new URL(file, modules).href);
  sections[topic.id] = topicSections(topic.blocks);
  metadata[topic.id] = topic;
}
const learning = MODULE_INDEX.filter(topic => topic.ready && topic.id !== 'glossary');

test('every glossary reference and every suggested next read has a real destination', () => {
  const validate = path => {
    const [id, anchor] = path.split('#');
    assert.ok(Object.hasOwn(sections, id), path);
    if (anchor) assert.ok(sections[id].some(section => section.id === anchor), path);
  };
  assert.equal(new Set(GLOSSARY.map(entry => entry.id)).size, GLOSSARY.length);
  assert.ok(GLOSSARY.length >= 99);
  for (const entry of GLOSSARY) {
    assert.ok(entry.topics.length, entry.term);
    entry.topics.forEach(validate);
  }
  for (const topic of learning) validate(RELATED_READING[topic.id].destination);
  for (const headings of Object.values(sections)) {
    assert.equal(new Set(headings.map(section => section.id)).size, headings.length);
  }
});

test('acronyms, long forms and spellings find the entry and the relevant lesson', () => {
  for (const [query, entry, lesson] of [
    ['CLS', 'cls', 'settlement#cls-and-fx-settlement'],
    ['chaps', 'chaps', 'existing-rails#uk-payment-rails'],
    ['Clearing House Automated Payment System', 'chaps', 'existing-rails#uk-payment-rails'],
    ['Nostro', 'nostro-vostro', 'existing-rails#nostro-vostro'],
    ['Faster Payments Service', 'fps', 'existing-rails#uk-payment-rails'],
  ]) {
    const results = searchReference(query, MODULE_INDEX, sections);
    assert.equal(results[0].href, '/topic/glossary#term-' + entry);
    assert.ok(results.slice(0, 3).some(result => result.href === '/topic/' + lesson), query);
  }
  assert.equal(glossaryFor('tokenisation')?.id, 'tokenization');
  assert.ok(glossaryMatches(glossaryFor('CHAPS'), 'central bank money'));
  assert.deepEqual(searchReference('ÄgORÁ', MODULE_INDEX, sections), searchReference('agora', MODULE_INDEX, sections));
  assert.ok(searchReference('netting vs gross', MODULE_INDEX, sections).some(row => row.href.includes('#section-netting-vs-gross-settlement')));
  assert.deepEqual(searchReference('xyznotfound', MODULE_INDEX, sections), []);
});

test('old progress containing the glossary and unknown IDs counts only current learning topics', t => {
  let value = JSON.stringify([...learning.map(topic => topic.id), 'glossary', 'retired-topic']);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => value, setItem: (_key, next) => { value = next; },
  } });
  t.after(() => Reflect.deleteProperty(globalThis, 'localStorage'));
  assert.equal(completedCount(learning), learning.length);
  toggleComplete('settlement');
  assert.equal(completedCount(learning), learning.length - 1);
});

test('the reader sees the same release date and note in the catalogue and topic', () => {
  for (const index of MODULE_INDEX.filter(topic => topic.updatedAt === '2026-11-28')) {
    const module = metadata[index.id];
    for (const field of ['updatedAt', 'changeType', 'changeSummary']) assert.equal(module[field], index[field], index.id);
  }
});
