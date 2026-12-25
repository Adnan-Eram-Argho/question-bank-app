export const API_URL: string = import.meta.env.VITE_API_URL || 'https://question-bank-app.onrender.com';

const WAKE_RETRY_MS = 5_000;
const WAKE_TRIES = 15;

/**
 * Reads from the backend and waits while the free Render server wakes up (up to about a minute). Until it
 * is awake the browser sees a network error or a 502-504. Only for reads: a repeated write could run twice.
 */
export const getWhenAwake = async (path: string, headers?: Record<string, string>): Promise<Response> => {
  for (let left = WAKE_TRIES - 1; ; left -= 1) {
    try {
      const response = await fetch(`${API_URL}${path}`, { headers });
      if (response.status < 502 || response.status > 504 || left === 0) return response;
    } catch (err: unknown) {
      if (left === 0) throw new Error('The server did not answer. Please try again in a minute.', { cause: err });
    }
    await new Promise((resolve) => setTimeout(resolve, WAKE_RETRY_MS));
  }
};
