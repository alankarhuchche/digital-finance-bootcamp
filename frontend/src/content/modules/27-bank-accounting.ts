import type { ModuleContent } from '../types';
import { outline } from '../../accounting/outline.ts';
export const accountingMeta = {
  id: 'bank-accounting',
  number: '27',
  title: 'How bank accounting works',
  summary: 'Work cash and payments through the ledger: what posted, on whose books, what is still owed and what proves it.',
  ready: true,
  layout: 'wide' as const,
  updatedAt: '2026-12-10',
  changeType: 'expanded' as const,
  changeSummary: 'Rebuilt as a ledger-first workspace. Five worked transactions run from a cash deposit to a GBP-to-USD payment whose confirmation goes missing.',
};
export default {
  ...accountingMeta,
  blocks: outline.map(([id, title], i) => ({
    kind: 'chapter',
    data: { id: 'chapter-' + id, num: String(i + 1), title },
  })),
} satisfies ModuleContent;
