import { useState } from 'react';
import { Link } from 'react-router-dom';
import SEO from '../components/SEO';
import QuestionCard from '../components/QuestionCard';
import QuestionViewer from '../components/QuestionViewer';
import { useRecentQuestions, useSavedQuestions } from '../lib/localStore';
import type { Question } from '../lib/questions';

const SavedQuestions = () => {
    const { saved, toggle, isSaved } = useSavedQuestions();
    const { recent, add } = useRecentQuestions();
    const [open, setOpen] = useState<Question | null>(null);

    const show = (q: Question) => { add(q); setOpen(q); };

    const section = (title: string, items: Question[], empty: string) => (
        <section className="space-y-4">
            <h2 className="text-xl font-semibold text-text-primary">{title}</h2>
            {items.length === 0 ? (
                <p className="rounded-lg border border-border-subtle bg-surface-card p-6 text-text-muted">{empty}</p>
            ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
                    {items.map((q, i) => (
                        <QuestionCard key={q.id} q={q} index={i} isSaved={isSaved(q.id)} onToggleSave={toggle} onOpen={show} />
                    ))}
                </div>
            )}
        </section>
    );

    return (
        <div className="space-y-10">
            <SEO title="Saved Questions | SAU Question Bank" description="Your saved and recently viewed SAU question papers, kept on this device." canonicalPath="/saved" />
            <header className="space-y-2">
                <h1 className="text-3xl font-semibold text-text-primary">Saved questions</h1>
                <p className="text-text-muted">
                    Kept on this device only, no account needed. <Link to="/questions" className="font-medium text-brand-primary underline">Browse questions</Link>
                </p>
            </header>
            {section('Saved', saved, 'Nothing saved yet. Use the bookmark button on any question.')}
            {section('Recently viewed', recent, 'Questions you open will appear here.')}
            {open && <QuestionViewer q={open} isSaved={isSaved(open.id)} onToggleSave={toggle} onClose={() => setOpen(null)} />}
        </div>
    );
};

export default SavedQuestions;
