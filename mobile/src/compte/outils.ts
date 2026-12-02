/**
 * Code secret trop simple : six chiffres identiques (« 111111 ») ou qui se suivent
 * (« 123456 », « 654321 »). Même règle que le serveur à l'inscription.
 */
export function codeTropSimple(code: string): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const c = [...code].map(Number);
  const pas = c.slice(1).map((n, i) => n - c[i]);
  return pas.every((p) => p === 0) || pas.every((p) => p === 1) || pas.every((p) => p === -1);
}
