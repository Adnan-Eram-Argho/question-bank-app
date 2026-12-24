import { useState } from 'react';
import type { FormEvent } from 'react';
import SEO from '../components/SEO';
import CourseSearch from '../components/CourseSearch';
import { API_URL } from '../lib/api';
import type { CourseEntry } from '../lib/questions';
import { shrinkPhoto } from '../lib/shrinkPhoto';

const MAX_PHOTOS = 4;
const FIELD = 'min-h-11 w-full rounded-md border border-border-subtle bg-surface-canvas px-3 py-2 text-text-primary placeholder:text-text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary';
const LABEL = 'mb-1 block text-sm font-medium text-text-primary';

const SubmitPaper = () => {
    const [course, setCourse] = useState<CourseEntry | null>(null);
    const [type, setType] = useState('Theory');
    const [year, setYear] = useState('');
    const [files, setFiles] = useState<File[]>([]);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState('');
    const [sent, setSent] = useState('');

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setError('');
        if (!course) { setError('Please search for the course and choose it.'); return; }
        if (files.length === 0 || files.length > MAX_PHOTOS) { setError(`Please add 1 to ${MAX_PHOTOS} photos.`); return; }
        setSending(true);
        try {
            const form = new FormData();
            form.set('faculty', course.faculty);
            form.set('level', course.level);
            form.set('semester', course.semester);
            form.set('course_name', course.course);
            form.set('question_type', type);
            if (year) form.set('exam_year', year);
            for (const file of files) {
                const photo = await shrinkPhoto(file).catch(() => { throw new Error(`"${file.name}" could not be opened as a photo.`); });
                form.append('images', photo, 'page.jpg');
            }
            const res = await fetch(`${API_URL}/api/submissions`, { method: 'POST', body: form });
            const data = await res.json() as { message?: string; error?: string };
            if (!res.ok) throw new Error(data.error || 'Could not send the paper.');
            setSent(data.message || 'Thank you!');
            setFiles([]);
            setYear('');
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Could not send the paper.');
        } finally {
            setSending(false);
        }
    };

    return (
        <div className="mx-auto max-w-2xl space-y-6">
            <SEO title="Send an SAU Question Paper" description="Send a photo of an SAU question paper to the question bank. No account needed." canonicalPath="/submit-paper" />
            <header className="space-y-2">
                <h1 className="text-3xl font-semibold text-text-primary">Send a question paper</h1>
                <p className="leading-relaxed text-text-muted">Have a paper we are missing? Send clear photos. An admin checks each paper before it appears on the site.</p>
            </header>

            {sent ? (
                <div role="status" className="space-y-4 rounded-lg border border-border-subtle bg-surface-card p-6">
                    <p className="font-medium text-text-primary">{sent}</p>
                    <button type="button" onClick={() => setSent('')} className="min-h-11 rounded-md border border-border-subtle px-4 text-sm font-medium text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2">Send another</button>
                </div>
            ) : (
                <form onSubmit={submit} className="space-y-5 rounded-lg border border-border-subtle bg-surface-card p-4 sm:p-6">
                    <div>
                        <span className={LABEL}>Course</span>
                        <CourseSearch onSelect={setCourse} />
                        {course && <p className="mt-2 text-sm text-text-primary"><strong className="font-semibold">{course.course}</strong> · {course.faculty} · {course.level} · {course.semester}</p>}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <label htmlFor="paper-type" className={LABEL}>Type</label>
                            <select id="paper-type" value={type} onChange={(e) => setType(e.target.value)} className={FIELD}>
                                <option>Theory</option>
                                <option>Practical</option>
                            </select>
                        </div>
                        <div>
                            <label htmlFor="paper-year" className={LABEL}>Exam year (if you know it)</label>
                            <input id="paper-year" type="number" min={2001} max={new Date().getFullYear() + 1} value={year} onChange={(e) => setYear(e.target.value)} placeholder="e.g. 2024" className={FIELD} />
                        </div>
                    </div>
                    <div>
                        <label htmlFor="paper-photos" className={LABEL}>Photos, up to {MAX_PHOTOS}, in page order</label>
                        <input id="paper-photos" type="file" accept="image/*" multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []))} className={FIELD} />
                    </div>
                    {error && <p role="alert" className="text-sm font-medium text-red-700 dark:text-red-400">{error}</p>}
                    <button type="submit" disabled={sending} className="min-h-11 w-full rounded-md bg-brand-primary px-5 font-semibold text-on-brand disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 sm:w-auto">{sending ? 'Sending, this can take a minute' : 'Send paper'}</button>
                </form>
            )}
        </div>
    );
};

export default SubmitPaper;
