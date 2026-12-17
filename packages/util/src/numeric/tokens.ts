/** Characters per token in {@link estimateTokens} — its inverse, for budgeting characters from a token allowance. */
export const CHARS_PER_TOKEN = 4;

/** Rough token count: ~4 characters per token. Single source for every budget. */
export const estimateTokens = (text: string): number => Math.ceil(text.length / CHARS_PER_TOKEN);

/** Round to `digits` decimal places — the one float-noise guard for reported values. */
export const roundTo = (v: number, digits = 2): number => {
  const scale = 10 ** digits;
  return Math.round(v * scale) / scale;
};