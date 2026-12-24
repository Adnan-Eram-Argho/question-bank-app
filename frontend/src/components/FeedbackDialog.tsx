import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import toast from 'react-hot-toast';
import { API_URL } from '../lib/api';

/** Off until backend/db/001_free_features.sql has been run. See docs/FREE_TIER_GUIDE.md. */
export const FEEDBACK_ENABLED = import.meta.env.VITE_ENABLE_FEEDBACK === 'true';

interface FeedbackDialogProps {
    kind: 'report' | 'request';
    context: string;
    onClose: () => void;
}

const FeedbackDialog = ({ kind, context, onClose }: FeedbackDialogProps) => {
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [sending, setSending] = useState(false);
    const ref = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        if (ref.current && !ref.current.open) ref.current.showModal();
    }, []);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setSending(true);
        try {
            const res = await fetch(`${API_URL}/api/feedback`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ kind, message, context }),
            });
            const data = await res.json() as { message?: string; error?: string };
            if (!res.ok) throw new Error(data.error || 'Could not send');
            toast.success(data.message || 'Sent');
            onClose();
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Could not send');
        } finally {
            setSending(false);
        }
    };

    return (
        <dialog
            ref={ref}
            onClose={(e) => { e.stopPropagation(); onClose(); }}
            aria-labelledby="feedback-title"
            className="!m-auto w-[calc(100vw-2rem)] max-w-md rounded-lg border border-border-subtle bg-surface-card p-5 text-text-primary shadow-sm"
        >
            <form onSubmit={submit} className="space-y-4">
                <h2 id="feedback-title" className="text-lg font-semibold">
                    {kind === 'report' ? 'Report a problem' : 'Request a question paper'}
                </h2>
                <p className="text-sm text-text-muted">{context}</p>
                <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    minLength={5}
                    maxLength={500}
                    required
                    rows={4}
                    aria-label="Your message"
                    placeholder={kind === 'report' ? 'What is wrong with this question?' : 'Which course, exam and year do you need?'}
                    className="w-full rounded-md border border-border-subtle bg-surface-canvas p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                />
                {error && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{error}</p>}
                <div className="flex justify-end gap-2">
                    <button type="button" onClick={onClose} className="min-h-11 rounded-md border border-border-subtle px-4 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2">Cancel</button>
                    <button type="submit" disabled={sending} className="min-h-11 rounded-md bg-brand-primary px-4 text-sm font-semibold text-on-brand disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2">{sending ? 'Sending' : 'Send'}</button>
                </div>
            </form>
        </dialog>
    );
};

export default FeedbackDialog;
