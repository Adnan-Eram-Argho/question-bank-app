import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { adminApi } from '../lib/adminApi';

interface Feedback { id: number; kind: 'report' | 'request'; message: string; context: string | null; created_at: string }

const AdminFeedback = () => {
    const [items, setItems] = useState<Feedback[] | null>(null);
    const [error, setError] = useState('');

    useEffect(() => {
        adminApi('/feedback')
            .then((data) => setItems(data as Feedback[]))
            .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load feedback'));
    }, []);

    const remove = async (id: number) => {
        try {
            await adminApi(`/feedback/${id}`, 'DELETE');
            setItems((list) => list?.filter((item) => item.id !== id) ?? null);
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Could not delete');
        }
    };

    if (error) return <p role="alert" className="rounded-lg border border-border-subtle bg-surface-card p-6 text-text-muted">{error}</p>;
    if (!items) return <p className="p-6 text-text-muted">Loading feedback</p>;
    if (items.length === 0) return <p className="rounded-lg border border-border-subtle bg-surface-card p-6 text-text-muted">No reports or requests.</p>;

    return (
        <ul className="space-y-3">
            {items.map((item) => (
                <li key={item.id} className="flex items-start gap-4 rounded-lg border border-border-subtle bg-surface-card p-4">
                    <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-brand-primary">{item.kind === 'report' ? 'Problem report' : 'Paper request'}</p>
                        <p className="break-words text-text-primary">{item.message}</p>
                        <p className="text-sm text-text-muted">{item.context} · {new Date(item.created_at).toLocaleDateString()}</p>
                    </div>
                    <button type="button" onClick={() => remove(item.id)} className="min-h-11 rounded-md border border-border-subtle px-4 text-sm font-medium text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2">Done</button>
                </li>
            ))}
        </ul>
    );
};

export default AdminFeedback;
