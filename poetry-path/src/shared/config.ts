/** Build-time defaults. The user can change most of them in Settings. */
export const config = {
  ltUrl: 'https://api.languagetool.org/v2',
  ltLanguage: 'en-GB',
  timezone: 'Asia/Kolkata',
  reminderTime: '06:00',
  /** Raise this to load the seed JSON files into IndexedDB again. */
  seedVersion: 1,
  ltTimeoutMs: 10_000,
} as const;
