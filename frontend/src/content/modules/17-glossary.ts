import { GLOSSARY } from '../glossary.ts';
import type { ModuleContent } from '../types';

const content: ModuleContent = {
  id: 'glossary',
  number: '17',
  title: 'Glossary',
  summary: 'Every term, searchable, linked back to its topic.',
  ready: true,
  blocks: [{ kind: 'glossary', data: GLOSSARY }],
};

export default content;
