/* Small text helpers shared by the sentence and poem checks. */

/** Phones often type curly quotes. The dictionary and the rules use straight ones. */
export const plain = (s: string) => s.replace(/[’‘]/g, "'");

export interface Token { text: string; lower: string; offset: number }

export function tokens(text: string): Token[] {
  return [...text.matchAll(/[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu)].map((m) => ({
    text: m[0], lower: plain(m[0]).toLowerCase(), offset: m.index,
  }));
}

/** A word and its common forms: linger → lingers, lingered, lingering; memory → memories. */
export function formsOf(word: string): Set<string> {
  const w = word.toLowerCase();
  const out = new Set([w, `${w}s`, `${w}es`, `${w}ed`, `${w}ing`, `${w}'s`]);
  if (/[^aeiou]y$/.test(w)) for (const end of ['ies', 'ied']) out.add(w.slice(0, -1) + end);
  if (w.endsWith('e')) for (const end of ['ed', 'ing']) out.add(w.slice(0, -1) + end);
  // One short vowel and one consonant: hum → hummed.
  if (/^[^aeiou]*[aeiou][^aeiouwxy]$/.test(w)) for (const end of ['ed', 'ing']) out.add(w + w.at(-1) + end);
  return out;
}

export function findWord(text: string, word: string): Token | undefined {
  const forms = formsOf(word);
  return tokens(text).find((t) => forms.has(t.lower));
}

/** Non-empty lines with their place in the poem. Line numbers skip blank lines. */
export function poemLines(text: string): { line: number; text: string; offset: number }[] {
  const out: { line: number; text: string; offset: number }[] = [];
  let offset = 0;
  for (const raw of text.split('\n')) {
    if (raw.trim()) out.push({ line: out.length + 1, text: raw, offset });
    offset += raw.length + 1;
  }
  return out;
}
