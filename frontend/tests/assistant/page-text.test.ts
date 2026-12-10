// The page assistant says "That isn't covered on this page" when its text doesn't hold an answer.
// These checks keep that true: it reads everything a topic says, and the passage that answers a
// question is among those it is sent. Visuals that keep their words in code are covered by
// browser-check.mjs, which compares what is sent with what is on the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import type { ModuleContent } from '../../src/content/types.ts';
import { MAX_REFERENCE, passages, plain, reference } from '../../src/assistant/pageText.ts';

const folder = new URL('../../src/content/modules/', import.meta.url);
const topics: ModuleContent[] = [];
for (const file of readdirSync(folder).filter(f => f.endsWith('.ts'))) {
  const exported: Partial<ModuleContent>[] = Object.values(await import(new URL(file, folder).href));
  topics.push(exported.find(m => m?.blocks) as ModuleContent);
}
// The server holds its own checked text for the rest.
const readFromPage = topics.filter(t => t.chat?.context !== 'server');
const read = (topic: ModuleContent) => passages(topic.blocks, () => '', () => false);

// Fields that position, colour, link or identify something. Readers never see them as words.
const CODES = [
  'kind', 'id', 'key', 'anchor', 'tone', 'color', 'riskColor', 'valueColor', 'dotColor', 'colorClass', 'emphasis',
  'd', 'viewBox', 'url', 'sourceUrl', 'topics', 'number', 'reach', 'row', 'audience', 'region', 'ask',
];
// A code in these blocks, but a label the reader sees in others.
const CODES_IN: Record<string, string[]> = { map: ['status'], 'usecase-atlas': ['status'] };

const flat = (text: string): string => plain(text).replace(/\s+/g, ' ').trim();

function words(value: unknown, codes: string[]): string[] {
  if (typeof value === 'string') return [flat(value)].filter(Boolean);
  if (!value || typeof value !== 'object') return [];
  const nested = (v: unknown) => typeof v === 'object' && !Array.isArray(v);
  return Object.entries(value).flatMap(([key, v]) => (codes.includes(key) && !nested(v) ? [] : words(v, codes)));
}

test('the assistant reads everything a topic’s content says', () => {
  assert.ok(readFromPage.length >= 25, `only ${readFromPage.length} topics found`);
  for (const topic of readFromPage) {
    const all = read(topic);
    const text = flat([...all.map(p => p.heading), ...all.map(p => p.text)].join(' '));
    const missing = topic.blocks
      .filter(b => b.kind !== 'quiz' && b.kind !== 'chapter-nav')
      .flatMap(b => words(b, [...CODES, ...(CODES_IN[b.kind] ?? [])]))
      .filter(w => !text.includes(w));
    assert.deepEqual(missing, [], topic.id);
  }
});

test('it does not read the quiz answers', () => {
  const quizzes = topics.flatMap(t => t.blocks).filter(b => b.kind === 'quiz');
  assert.ok(quizzes.length >= 20, `only ${quizzes.length} quizzes found`);
  assert.deepEqual(passages(quizzes, () => '', () => false), []);
});

test('what it is sent fits, and the server does not cut it', () => {
  const java = readFileSync(new URL('../../../backend/src/main/java/com/dfl/bootcamp/ChatPrompt.java', import.meta.url), 'utf8');
  assert.ok(Number(java.match(/MAX_CLIENT_CONTENT_LENGTH = (\d+)/)?.[1]) >= MAX_REFERENCE);
  for (const topic of readFromPage)
    for (const question of ['What is settlement finality?', 'tldr']) {
      const { length } = reference(topic, read(topic), question);
      assert.ok(length <= MAX_REFERENCE, `${topic.id}: ${length}`);
    }
});

test('a page that fits is sent whole, in order', () => {
  const all = [
    { heading: 'First', text: 'One.', inView: false },
    { heading: 'First', text: 'Two.', inView: false },
    { heading: 'Second', text: 'Settlement.', inView: true },
  ];
  assert.equal(
    reference({ title: 'T', summary: 'S' }, all, 'How does it settle?'),
    '# T\nS\nSections: First; Second\nOn the visitor\'s screen now: Second\n\n## First\nOne.\nTwo.\n\n## Second\nSettlement.',
  );
});

test('on a long page, the passage that answers the question is sent', () => {
  for (const [id, question, answer] of [
    ['gbtd', 'Who settles what Bank A owes Bank B?', 'there are three broad options'],
    ['gbtd', 'Which companies already use this, and where?', 'JPMorgan for Siemens since 2021'],
    ['glossary', 'What’s the difference between programmable money and programmable payments?', 'money with issuer-defined conditions'],
    ['glossary', 'What is a ZKP?', 'Zero-knowledge proof (ZKP)'],
    ['dlt-basics', 'Can competitors see our trades on a public blockchain?', 'it does need confidentiality from the market'],
    ['dlt-basics', 'Does a smart contract replace the legal agreement?', 'executes automatically when predefined conditions are met'],
    ['privacy', 'How can personal data be erased from an immutable blockchain?', 'the right to erasure conflicts directly'],
    ['regulation', 'How much did Binance pay?', 'The $4.3B settlement'],
    ['swift-bank-gateway', 'What stops a payment going out twice after an outage?', 'Deduplication controls prevent double-processing'],
    ['stablecoin-market-structure', 'Who keeps the income on the reserves?', 'whether reserve income flows to one issuer'],
    ['deposit-tokens', 'Do deposit tokens work for retail payments between banks?', 'They do not yet work for cross-bank'],
  ]) {
    const topic = topics.find(t => t.id === id)!;
    const all = read(topic);
    const whole = all.map(p => p.text).join('\n');
    assert.ok(whole.indexOf(answer) > MAX_REFERENCE, `${id}: “${answer}” should lie beyond what fits, or this proves nothing`);
    assert.ok(reference(topic, all, question).includes(answer), `${id}: ${question}`);
  }
});

test('the US is told apart from “us”', () => {
  const filler = Array.from({ length: 30 }, (_, i) => ({ heading: `Part ${i}`, text: `${i} `.padEnd(400, 'x'), inView: false }));
  const all = [...filler, { heading: 'Rules', text: 'In the US, the GENIUS Act applies. '.padEnd(400, 'x'), inView: false }];
  const sent = (question: string) => reference({ title: 'T', summary: 'S' }, all, question).includes('GENIUS');
  assert.ok(sent('And in the US?'));
  assert.ok(!sent('What is in it for us?'));
});

test('questions with nothing to match fall back to the screen, then the start of the page', () => {
  const long = (heading: string, inView = false) => Array.from({ length: 10 }, (_, i) => ({ heading, text: `${heading} ${i} `.padEnd(400, 'x'), inView }));
  const sent = reference({ title: 'T', summary: 'S' }, [...long('Start'), ...long('Middle'), ...long('End', true)], 'Can you explain this please?');
  assert.ok(sent.includes('End 0') && sent.includes('End 9') && sent.includes('Start 0'));
  assert.ok(!sent.includes('Middle 9'));
});

test('markup is removed and the words around it are kept', () => {
  assert.equal(plain('<p>Fees <strong>&lt; 1%</strong> &amp; falling</p><p>Next</p>'), 'Fees < 1% & falling\nNext');
  assert.equal(plain('under <1 min, over >5 min'), 'under <1 min, over >5 min');
});
