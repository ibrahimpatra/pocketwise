/**
 * Safe arithmetic evaluator for the amount field (no eval).
 * Supports + - * / × ÷ ( ) and decimals. Returns null for anything invalid.
 */
export function evaluate(input: string): number | null {
  const s = input
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–]/g, '-')
    .replace(/,/g, '.')
    .replace(/\s+/g, '');
  if (s === '') return null;
  let i = 0;

  const peek = () => s[i];

  function number(): number | null {
    const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i));
    if (!m) return null;
    i += m[0].length;
    return parseFloat(m[0]);
  }

  function factor(): number | null {
    const c = peek();
    if (c === '-') { i++; const v = factor(); return v === null ? null : -v; }
    if (c === '+') { i++; return factor(); }
    if (c === '(') {
      i++;
      const v = expr();
      if (v === null || peek() !== ')') return null;
      i++;
      return v;
    }
    return number();
  }

  function term(): number | null {
    let v = factor();
    if (v === null) return null;
    while (peek() === '*' || peek() === '/') {
      const op = s[i++];
      const r = factor();
      if (r === null) return null;
      if (op === '*') v *= r;
      else { if (r === 0) return null; v /= r; }
    }
    return v;
  }

  function expr(): number | null {
    let v = term();
    if (v === null) return null;
    while (peek() === '+' || peek() === '-') {
      const op = s[i++];
      const r = term();
      if (r === null) return null;
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }

  const result = expr();
  if (result === null || i !== s.length || !Number.isFinite(result)) return null;
  return result;
}

export const isExpression = (s: string) => /[+\-*/×÷()−]/.test(s.replace(/^\s*-/, ''));
