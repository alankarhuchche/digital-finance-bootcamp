// gbtdStoryText.ts
// Plain-text versions of the GBTD topic's interactive blocks, for the page assistant.
// Kept apart from the content itself so the assistant's code, which loads on every
// topic page, doesn't carry the GBTD copy.

import type { GbtdHookSpec, GbtdSceneSpec, UseCaseAtlasSpec } from '../types';

const strip = (html: string): string => html.replace(/<[^>]+>/g, '');

export function gbtdHookPlainText(spec: GbtdHookSpec): string {
  return spec.tabs.map(t => [
    `Who goes first: ${t.tab}. ${t.intro} In the picture: ${[`${t.payer.name} (${t.payer.sub})`, `${t.payee.name} (${t.payee.sub})`, t.itemLabel, t.midLabel].filter(Boolean).join(', ')}.`,
    ...Object.values(t.choices).map(c => `${c.label}: ${strip(c.outcome)}`),
    strip(t.copy),
  ].join('\n')).join('\n') + '\n' + strip(spec.lens);
}

export function gbtdScenePlainText(spec: GbtdSceneSpec): string {
  return spec.steps.map(s => `${s.label}: ${s.title}. ${strip(s.body)}${s.like ? ` Like ${s.like}` : ''}${s.stops ? ` Where it stops working: ${s.stops}` : ''}`).join('\n');
}

export function useCaseAtlasPlainText(spec: UseCaseAtlasSpec): string {
  return [
    ...spec.cells.map(c => `${c.label}${c.status ? ` (${c.status.label})` : ''}: ${strip(c.text)}`),
    ...spec.items.map(i => `${i.title} (${i.statusLabel}; ${i.reach === 'inside' ? 'inside one bank' : 'between banks'}; for ${i.audience}): ${strip(i.summary)} Today: ${i.today} Tokens add: ${i.adds} Watch: ${i.watch}${i.aside ? ` ${i.aside}.` : ''}`),
    ...(spec.emptyNotes ?? []).map(n => n.text),
    spec.footnote ?? '',
  ].join('\n');
}
