/** Valida os dígitos verificadores e unifica as duas representações do mesmo ISBN. */
export function isbn13(query: string): string | null {
  const value = query
    .trim()
    .replace(/^isbn(?:-1[03])?\s*:?\s*/i, "")
    .replace(/[\s-]/g, "")
    .toUpperCase();
  const check = (digits: string) =>
    (10 -
      ([...digits].reduce(
        (sum, digit, i) => sum + Number(digit) * (i % 2 ? 3 : 1),
        0,
      ) %
        10)) %
    10;
  if (/^97[89]\d{10}$/.test(value))
    return check(value.slice(0, 12)) === Number(value[12]) ? value : null;
  if (!/^\d{9}[\dX]$/.test(value)) return null;
  const weight = [...value].reduce(
    (sum, digit, i) => sum + (digit === "X" ? 10 : Number(digit)) * (10 - i),
    0,
  );
  if (weight % 11) return null;
  const prefix = "978" + value.slice(0, 9);
  return prefix + check(prefix);
}
