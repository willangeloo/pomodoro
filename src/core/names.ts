export type NameError = 'nameEmpty' | 'nameTooLong';

/** Expects a trimmed name. */
export function checkName(name: string, max: number): NameError | null {
  if (name === '') return 'nameEmpty';
  // Counts characters as code points, so an emoji is not two.
  return [...name].length > max ? 'nameTooLong' : null;
}
