import { CURRENCY_MAP } from './currencies';

export function decimals(code: string): number {
  return CURRENCY_MAP[code]?.decimals ?? 2;
}

/** Convert a major-unit number (e.g. 12.345) to integer minor units for the currency, rounding half away from zero. */
export function toMinor(major: number, code: string): number {
  if (!Number.isFinite(major)) return 0;
  const scaled = Number((major * 10 ** decimals(code)).toFixed(6));
  return Math.sign(scaled) * Math.round(Math.abs(scaled));
}

export function fromMinor(minor: number, code: string): number {
  return minor / 10 ** decimals(code);
}

/** Plain editable string for an amount, without grouping, e.g. 12345 USD -> "123.45". */
export function minorToInput(minor: number, code: string): string {
  const d = decimals(code);
  const s = (Math.abs(minor) / 10 ** d).toFixed(d);
  const trimmed = d > 0 ? s.replace(/\.?0+$/, '') : s;
  return (minor < 0 ? '-' : '') + (trimmed === '' ? '0' : trimmed);
}

export interface FormatOptions {
  /** Show an explicit + for positive amounts. */
  signed?: boolean;
  /** Hide the currency symbol/code. */
  plain?: boolean;
}

export function formatMoney(minor: number, code: string, opts: FormatOptions = {}): string {
  const d = decimals(code);
  const major = minor / 10 ** d;
  let body: string;
  try {
    body = new Intl.NumberFormat('en-US', {
      style: opts.plain ? 'decimal' : 'currency',
      currency: code,
      currencyDisplay: 'code',
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    }).format(Math.abs(major));
  } catch {
    body = `${Math.abs(major).toFixed(d)} ${code}`;
  }
  body = body.replace(/\u00a0/g, ' ');
  const neg = minor < 0;
  if (neg) return `-${body}`;
  return opts.signed && minor > 0 ? `+${body}` : body;
}

/** Compact amount for chart axes: 1.2K, 3.4M. */
export function formatCompact(minor: number, code: string): string {
  const major = fromMinor(minor, code);
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(major);
}
