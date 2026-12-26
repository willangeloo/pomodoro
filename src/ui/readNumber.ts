/** The number in a field; NaN, which every check refuses, when it is empty or not a number. */
export function readNumber(input: HTMLInputElement): number {
  return input.value === '' ? NaN : Number(input.value);
}
