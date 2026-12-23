/* The pronouncing dictionary (cmudict.json), loaded on first use.
   See scripts/build-cmudict.ts for the file format. */
export interface Sound { rhyme: string; syllables: number }

export interface Dictionary {
  sounds(word: string): Sound[];
  /** Common words with this rhyme sound, most common first. */
  common(rhyme: string): string[];
}

export function parseDictionary(raw: Record<string, [string, string]>): Dictionary {
  const words = new Map<string, Sound[]>();
  for (const [rhyme, groups] of Object.entries(raw)) {
    for (const group of groups) {
      for (const item of group.split(' ')) {
        const m = /^(.+?)(\d+)(\+?)$/.exec(item);
        if (!m) continue;
        const sound = { rhyme, syllables: Number(m[2]) };
        const list = words.get(m[1]!);
        if (!list) words.set(m[1]!, [sound]);
        // The usual way to say a word comes first.
        else if (m[3]) list.push(sound);
        else list.unshift(sound);
      }
    }
  }
  return {
    sounds: (word) => words.get(word) ?? [],
    common: (rhyme) => (raw[rhyme]?.[0] ?? '').split(' ').filter(Boolean).map((x) => x.replace(/\d+\+?$/, '')),
  };
}

type Loader = () => Promise<Record<string, [string, string]>>;
let loader: Loader = async () => {
  const res = await fetch(`${import.meta.env.BASE_URL}data/cmudict.json`);
  if (!res.ok) throw new Error(`cmudict.json: ${res.status}`);
  return res.json();
};
let loaded: Promise<Dictionary> | null = null;

export function dictionary(): Promise<Dictionary> {
  loaded ??= loader().then(parseDictionary).catch((e) => { loaded = null; throw e; });
  return loaded;
}

export function setDictionaryLoader(next: Loader) { loader = next; loaded = null; }
