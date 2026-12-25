import type { FocusRecord } from './types';

export const NAME_MAX = 200;
export const ESTIMATE_MIN = 1;
export const ESTIMATE_MAX = 20;

export type TaskError = 'nameEmpty' | 'nameTooLong' | 'estimateOutOfRange';

/** Expects a trimmed name. */
export function checkTask(name: string, estimate: number | null): TaskError | null {
  if (name === '') return 'nameEmpty';
  // Counts characters as code points, so an emoji is not two.
  if ([...name].length > NAME_MAX) return 'nameTooLong';
  if (estimate !== null && !(Number.isInteger(estimate) && estimate >= ESTIMATE_MIN && estimate <= ESTIMATE_MAX)) {
    return 'estimateOutOfRange';
  }
  return null;
}

/** Completed focus blocks recorded for a task. */
export function completedBlocks(history: FocusRecord[], taskId: string): number {
  return history.filter((r) => r.taskId === taskId && r.status === 'completed').length;
}
