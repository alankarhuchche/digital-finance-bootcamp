import { fasterPayments } from './faster-payments.ts';
import { firstDeposit } from './foundations.ts';
import { cashCycle, within, between, exceptions } from './payments.ts';
import { lending, treasury } from './markets.ts';
import { correspondent, digital } from './ledgers.ts';
import { plannedRefs } from './contracts.ts';
import type { Lesson } from './model.ts';
export interface CourseEntry {
  id: string;
  name: string;
  start: bigint;
  build: (n: bigint, recovery: string) => Lesson;
}
const entry = (build: CourseEntry['build']): CourseEntry => {
  const lesson = build(10000n, 'retry');
  return {
    id: lesson.id,
    name: lesson.name,
    start: lesson.default,
    build(n, variant) {
      if (n < lesson.min || n > lesson.max)
        throw Error('Amount outside the lesson opening funds or supported range.');
      return { ...build(n, variant), requiredIds: plannedRefs(lesson.id, variant) };
    },
  };
};
export const course = [
  firstDeposit,
  cashCycle,
  within,
  between,
  lending,
  treasury,
  correspondent,
  exceptions,
  digital,
  fasterPayments,
].map(entry);
