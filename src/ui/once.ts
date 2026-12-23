/** Ignores the second click of a double click, which would undo the first or hit what moved into its place. */
export const once = (action: () => void) => (event: MouseEvent) => {
  if (event.detail <= 1) action();
};
