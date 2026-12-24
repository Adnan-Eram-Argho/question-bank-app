/** Pure input checks for the AI tutor. Kept free of env/network so they can be unit tested. */

export interface HistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

const MAX_TURNS = 8;
const MAX_TURN_CHARS = 2000;
export const MAX_IMAGES = 2;

/** Keeps only recent, well-formed turns. A client can never inject a "system" turn. */
export const sanitizeHistory = (raw: unknown): HistoryTurn[] => {
  if (!Array.isArray(raw)) return [];
  const turns: HistoryTurn[] = [];
  for (const item of raw.slice(-MAX_TURNS)) {
    if (typeof item !== 'object' || item === null) continue;
    const { role, text } = item as { role?: unknown; text?: unknown };
    if (typeof text !== 'string' || text.trim() === '') continue;
    if (role === 'user') turns.push({ role: 'user', content: text.slice(0, MAX_TURN_CHARS) });
    else if (role === 'assistant' || role === 'model') {
      turns.push({ role: 'assistant', content: text.slice(0, MAX_TURN_CHARS) });
    }
  }
  return turns;
};

/** Accepts only images from this project's own public storage (exact host, not a substring). */
export const sanitizeImages = (raw: unknown, supabaseUrl: string): string[] => {
  if (!Array.isArray(raw)) return [];
  const allowedHost = new URL(supabaseUrl).host;
  return raw
    .filter((value): value is string => {
      if (typeof value !== 'string') return false;
      try {
        const url = new URL(value);
        return (
          url.protocol === 'https:' &&
          url.host === allowedHost &&
          url.pathname.startsWith('/storage/v1/object/public/')
        );
      } catch {
        return false;
      }
    })
    .slice(0, MAX_IMAGES);
};

/** Study materials must be real Google Drive / Docs links. */
export const isGoogleDriveLink = (value: unknown): value is string => {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' && ['drive.google.com', 'docs.google.com'].includes(url.hostname);
  } catch {
    return false;
  }
};

/** Optional exam year: undefined when absent, null when present but invalid. */
export const parseExamYear = (value: unknown): number | null | undefined => {
  if (value === undefined || value === null || value === '') return undefined;
  const year = Number(value);
  return Number.isInteger(year) && year >= 2001 && year <= new Date().getFullYear() + 1 ? year : null;
};
