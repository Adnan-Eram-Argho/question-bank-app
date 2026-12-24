import { API_URL } from './api';
import { supabase } from './supabaseClient';

/** Calls /api/admin/* as the signed-in admin. Throws with the server's message on failure. */
export const adminApi = async (path: string, method = 'GET'): Promise<unknown> => {
    const { data } = await supabase.auth.getSession();
    const res = await fetch(`${API_URL}/api/admin${path}`, {
        method,
        headers: { Authorization: `Bearer ${data.session?.access_token ?? ''}` },
    });
    const body = await res.json() as { error?: string };
    if (!res.ok) throw new Error(body.error || 'Request failed');
    return body;
};
