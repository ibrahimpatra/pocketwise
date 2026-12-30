import { CURRENCY_MAP } from './currencies';
import { decimals, toMinor } from './money';

export type RateOverrides = Record<string, number>;

/** Units of `code` per 1 USD, preferring user overrides over the bundled defaults. */
export function rateOf(code: string, overrides: RateOverrides = {}): number {
  const o = overrides[code];
  if (typeof o === 'number' && Number.isFinite(o) && o > 0) return o;
  return CURRENCY_MAP[code]?.perUsd ?? 1;
}

/** Convert an integer minor amount between currencies (via USD). Same-currency conversion is exact. */
export function convertMinor(minor: number, from: string, to: string, overrides: RateOverrides = {}): number {
  if (from === to) return minor;
  const major = minor / 10 ** decimals(from);
  const usd = major / rateOf(from, overrides);
  return toMinor(usd * rateOf(to, overrides), to);
}
