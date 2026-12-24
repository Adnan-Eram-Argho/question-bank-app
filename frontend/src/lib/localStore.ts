import { useCallback, useSyncExternalStore } from 'react';
import type { Question } from './questions';

/** Small typed localStorage store. Everything stays on the student's device: no login, no server cost. */
const cache = new Map<string, { raw: string | null; value: unknown }>();
const listeners = new Set<() => void>();

const read = <T,>(key: string, fallback: T): T => {
    let raw: string | null = null;
    try { raw = localStorage.getItem(key); } catch { /* storage blocked */ }
    const hit = cache.get(key);
    if (hit && hit.raw === raw) return hit.value as T;
    let value: unknown = fallback;
    try { if (raw) value = JSON.parse(raw); } catch { /* corrupt value: use fallback */ }
    if (Array.isArray(fallback) && !Array.isArray(value)) value = fallback;
    cache.set(key, { raw, value });
    return value as T;
};

const write = (key: string, value: unknown): void => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
    listeners.forEach((notify) => notify());
};

const subscribe = (notify: () => void) => {
    listeners.add(notify);
    window.addEventListener('storage', notify);
    return () => {
        listeners.delete(notify);
        window.removeEventListener('storage', notify);
    };
};

/** `fallback` must be a constant defined outside the component. */
export const useLocalStore = <T,>(key: string, fallback: T): [T, (update: (current: T) => T) => void] => {
    const value = useSyncExternalStore(subscribe, () => read(key, fallback));
    const update = useCallback(
        (change: (current: T) => T) => write(key, change(read(key, fallback))),
        [key, fallback],
    );
    return [value, update];
};

const NO_QUESTIONS: Question[] = [];
const SAVED = 'sau:saved';
const RECENT = 'sau:recent';

export const useSavedQuestions = () => {
    const [saved, update] = useLocalStore(SAVED, NO_QUESTIONS);
    const toggle = useCallback((q: Question) => update((list) =>
        list.some((s) => s.id === q.id) ? list.filter((s) => s.id !== q.id) : [q, ...list].slice(0, 200)), [update]);
    return { saved, toggle, isSaved: (id: number) => saved.some((s) => s.id === id) };
};

export const useRecentQuestions = () => {
    const [recent, update] = useLocalStore(RECENT, NO_QUESTIONS);
    const add = useCallback((q: Question) => update((list) =>
        [q, ...list.filter((r) => r.id !== q.id)].slice(0, 12)), [update]);
    return { recent, add };
};
