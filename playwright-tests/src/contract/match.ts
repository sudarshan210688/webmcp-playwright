// Compares a result with what a contract example expects, checking only the parts the example lists.
//   - Objects: fields the example doesn't mention are ignored.
//   - Lists: the first items are compared in order; an empty list in the example means "must be empty".
//   - Anything else must be exactly equal.
// Returns the differences it found; no differences means it matches.

export function partialMatch(actual: unknown, expected: unknown, path = '$'): string[] {
  if (expected === null || typeof expected !== 'object') {
    return Object.is(actual, expected) ? [] : [`${path}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`];
  }
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual)) return [`${path}: expected an array, got ${JSON.stringify(actual)}`];
    if (expected.length === 0) return actual.length === 0 ? [] : [`${path}: expected [], got ${actual.length} item(s)`];
    if (actual.length < expected.length) return [`${path}: expected at least ${expected.length} item(s), got ${actual.length}`];
    return expected.flatMap((e, i) => partialMatch(actual[i], e, `${path}[${i}]`));
  }
  if (actual === null || typeof actual !== 'object') return [`${path}: expected an object, got ${JSON.stringify(actual)}`];
  return Object.entries(expected).flatMap(([k, v]) => partialMatch((actual as Record<string, unknown>)[k], v, `${path}.${k}`));
}

/** The cart without its messages, which describe the last call rather than what's in the cart. */
export const cartState = (cart: any) => {
  const { messages, ...rest } = cart ?? {};
  return rest;
};
