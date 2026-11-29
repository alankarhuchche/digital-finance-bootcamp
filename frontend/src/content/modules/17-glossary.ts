import { GLOSSARY } from '../glossary.ts';
import type { ModuleContent } from '../types';

const content: ModuleContent = {
  id: 'glossary',
  number: '17',
  title: 'Glossary',
  summary: 'Every term, searchable, linked back to its topic.',
  ready: true,
  updatedAt: '2026-11-28',
  changeType: 'expanded',
  changeSummary: 'Search 99 terms and follow each definition to a lesson. Each entry has a shareable link.',
  blocks: [{ kind: 'glossary', data: GLOSSARY }],
};

export default content;
