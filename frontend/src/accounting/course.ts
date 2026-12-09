import { fasterPayments } from './faster-payments.ts';
import { cashCounter } from './foundations.ts';
import { within, between } from './payments.ts';
import { international, missingConfirmation, recoveries } from './international.ts';
import { lending, treasury } from './markets.ts';
import { digital } from './ledgers.ts';
import { expectedRefs } from './contracts.ts';
import type { Lesson } from './model.ts';
export interface CourseEntry {
  id: string;
  name: string;
  group: 'core' | 'further';
  start: bigint;
  // The first variant is the default.
  variants: string[];
  build: (n: bigint, variant: string) => Lesson;
}
const entry = (
  group: CourseEntry['group'],
  build: CourseEntry['build'],
  variants: string[] = ['']
): CourseEntry => {
  const lesson = build(10000n, variants[0]);
  return {
    id: lesson.id,
    name: lesson.name,
    group,
    start: lesson.default,
    variants,
    build(n, variant) {
      if (n < lesson.min || n > lesson.max)
        throw Error('Amount outside the lesson opening funds or supported range.');
      const chosen = variants.includes(variant) ? variant : variants[0];
      return { ...build(n, chosen), requiredIds: expectedRefs(lesson.id, chosen) };
    },
  };
};
// Core transactions first. Further topics reuse the same engine but are not needed for the core story.
export const course = [
  entry('core', cashCounter),
  entry('core', within),
  entry('core', fasterPayments),
  entry('core', international),
  entry('core', missingConfirmation, [...recoveries]),
  entry('further', between),
  entry('further', lending),
  entry('further', treasury, ['standard', 'preferential']),
  entry('further', digital),
];
// Chapter ids that moved. Old links still open the right chapter.
export const aliases: Record<string, string> = {
  fundamentals: 'cash',
  correspondent: 'international',
};
export const chapterIndex = (id: string | null) =>
  course.findIndex((c) => c.id === (id && aliases[id] ? aliases[id] : id));
