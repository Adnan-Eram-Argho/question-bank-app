import { API_URL } from './api';

export interface Contributor {
    id: string;
    /** Sent only until backend/db/003 is run. */
    email?: string;
    full_name: string | null;
    bio: string | null;
    avatar_url: string | null;
}

/**
 * One shared contributor list for the whole app. The copy in localStorage lets names appear at once,
 * even while the free Render backend is waking up (that can take a minute).
 */
const STORAGE_KEY = 'sau:contributors';
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

let memory: { data: Contributor[]; savedAt: number } | null = null;
let pending: Promise<Contributor[]> | null = null;

const readCache = () => {
    if (memory) return memory;
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) as { data?: unknown; savedAt?: unknown } : null;
        if (parsed && Array.isArray(parsed.data) && typeof parsed.savedAt === 'number') {
            memory = { data: parsed.data as Contributor[], savedAt: parsed.savedAt };
        }
    } catch { /* unreadable cache: fetch again */ }
    return memory;
};

export const fetchContributors = async (): Promise<Contributor[]> => {
    const cached = readCache();
    if (cached && Date.now() - cached.savedAt < MAX_AGE_MS) return cached.data;

    pending ??= (async () => {
        try {
            const response = await fetch(`${API_URL}/api/contributors`);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json() as Contributor[];
            memory = { data, savedAt: Date.now() };
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(memory)); } catch { /* storage full or blocked */ }
            return data;
        } finally {
            pending = null;
        }
    })();

    try {
        return await pending;
    } catch (err: unknown) {
        console.error('[contributors] fetch failed:', err);
        if (cached) return cached.data; // an old list beats no names
        throw err;
    }
};

/**
 * uploader_id holds an id. questions.uploaded_by holds an EMAIL and is used only before backend/db/003.
 * See "Contributor lookups" in AGENTS.md before changing this.
 */
export const findContributor = (list: Contributor[], key: string | null | undefined): Contributor | null => {
    if (!key) return null;
    const lower = key.toLowerCase();
    return list.find((c) => c.email?.toLowerCase() === lower || c.id === key) ?? null;
};
