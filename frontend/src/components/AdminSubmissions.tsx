import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import CdnImage from './CdnImage';
import { adminApi } from '../lib/adminApi';

interface Submission {
    id: number;
    image_urls: string[];
    faculty: string;
    level: string;
    semester: string;
    course_name: string;
    question_type: string;
    exam_year: number | null;
    created_at: string;
}

const BUTTON = 'min-h-11 rounded-md px-4 text-sm font-semibold disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2';

/** Papers sent by students. Approving publishes them under the admin's name. */
const AdminSubmissions = () => {
    const [items, setItems] = useState<Submission[] | null>(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState<number | null>(null);

    useEffect(() => {
        adminApi('/submissions')
            .then((data) => setItems(data as Submission[]))
            .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load submissions'));
    }, []);

    const decide = async (id: number, approve: boolean) => {
        if (!approve && !window.confirm('Reject this paper? Its photos will be deleted.')) return;
        setBusy(id);
        try {
            await adminApi(approve ? `/submissions/${id}/approve` : `/submissions/${id}`, approve ? 'POST' : 'DELETE');
            setItems((list) => list?.filter((item) => item.id !== id) ?? null);
            toast.success(approve ? 'Paper published' : 'Paper rejected');
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'Something went wrong');
        } finally {
            setBusy(null);
        }
    };

    if (error) return <p role="alert" className="rounded-lg border border-border-subtle bg-surface-card p-6 text-text-muted">{error}</p>;
    if (!items) return <p className="p-6 text-text-muted">Loading submissions</p>;
    if (items.length === 0) return <p className="rounded-lg border border-border-subtle bg-surface-card p-6 text-text-muted">No papers are waiting for review.</p>;

    return (
        <ul className="grid gap-4 md:grid-cols-2">
            {items.map((item) => (
                <li key={item.id} className="space-y-3 rounded-lg border border-border-subtle bg-surface-card p-4">
                    <div className="flex gap-2 overflow-x-auto">
                        {item.image_urls.map((url, i) => (
                            <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="shrink-0 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">
                                <CdnImage src={url} size="thumb" alt={`Page ${i + 1} of ${item.course_name}`} loading="lazy" className="h-48 w-auto rounded-md border border-border-subtle" />
                            </a>
                        ))}
                    </div>
                    <div>
                        <p className="break-words font-semibold text-text-primary">{item.course_name}</p>
                        <p className="text-sm text-text-muted">
                            {[item.faculty, item.level, item.semester, item.question_type, item.exam_year].filter(Boolean).join(' · ')}
                        </p>
                    </div>
                    <div className="flex gap-2">
                        <button type="button" disabled={busy === item.id} onClick={() => decide(item.id, true)} className={`${BUTTON} bg-brand-primary text-on-brand`}>Approve</button>
                        <button type="button" disabled={busy === item.id} onClick={() => decide(item.id, false)} className={`${BUTTON} border border-border-subtle text-text-primary`}>Reject</button>
                    </div>
                </li>
            ))}
        </ul>
    );
};

export default AdminSubmissions;
