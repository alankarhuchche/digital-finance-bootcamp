import type { ModuleContent } from '../types';
import { outline } from '../../accounting/outline.ts';
export const accountingMeta = {
  id: 'bank-accounting',
  number: '27',
  title: 'How bank accounting works',
  summary: 'Trace a cash deposit through customer records, bank journals and settlement.',
  ready: true,
  layout: 'wide' as const,
  updatedAt: '2026-12-09',
  changeType: 'updated' as const,
  changeSummary: 'Reworked the chapter openings, navigation and visual treatment across the nine accounting scenarios.',
};
export default {
  ...accountingMeta,
  blocks: outline.map(([id, title], i) => ({
    kind: 'chapter',
    data: { id: 'chapter-' + id, num: String(i + 1), title },
  })),
} satisfies ModuleContent;
