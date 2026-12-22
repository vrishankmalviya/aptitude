/** The sounds from the last stressed vowel to the end: "G OW1 L D" → "OW1 L D". */
export function rhymeSound(phones: string): string {
  const parts = phones.split(' ');
  let at = parts.findLastIndex((p) => /[12]$/.test(p));
  if (at < 0) at = parts.findLastIndex((p) => /0$/.test(p));
  if (at < 0) return '';
  return parts.slice(at).map((p) => p.replace(/2$/, '1')).join(' ');
}
