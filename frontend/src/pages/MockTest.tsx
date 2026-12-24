import { useState } from 'react';
import SEO from '../components/SEO';
import CourseSearch from '../components/CourseSearch';
import { API_URL } from '../lib/api';
import type { CourseEntry } from '../lib/questions';

interface MockQuestion { question: string; options: string[]; answer: number; explanation: string }
interface Test { questions: MockQuestion[]; fromPapers: boolean }

const PRIMARY = 'min-h-11 rounded-md bg-brand-primary px-5 font-semibold text-on-brand disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2';
const SECONDARY = 'min-h-11 rounded-md border border-border-subtle px-5 font-medium text-text-primary hover:border-brand-primary/50 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2';

const MockTest = () => {
    const [course, setCourse] = useState<CourseEntry | null>(null);
    const [version, setVersion] = useState(0);
    const [test, setTest] = useState<Test | null>(null);
    const [answers, setAnswers] = useState<Record<number, number>>({});
    const [checked, setChecked] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const load = async (entry: CourseEntry, nextVersion: number) => {
        setCourse(entry);
        setVersion(nextVersion);
        setTest(null);
        setAnswers({});
        setChecked(false);
        setError('');
        setLoading(true);
        try {
            const res = await fetch(`${API_URL}/api/mock-test`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ course: entry.course, faculty: entry.faculty, version: nextVersion }),
            });
            const data = await res.json() as Test & { error?: string };
            if (!res.ok) throw new Error(data.error || 'Could not make a test.');
            setTest(data);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Could not make a test.');
        } finally {
            setLoading(false);
        }
    };

    const check = () => {
        setChecked(true);
        window.scrollTo({ top: 0 });
    };
    const score = test ? test.questions.filter((q, i) => answers[i] === q.answer).length : 0;
    const answered = Object.keys(answers).length;

    return (
        <div className="mx-auto max-w-3xl space-y-6">
            <SEO title="SAU Mock Test | Free MCQ Practice by Course" description="Free AI-made MCQ practice tests for SAU courses, with answers and explanations. No account needed." canonicalPath="/mock-test" />
            <header className="space-y-2">
                <h1 className="text-3xl font-semibold text-text-primary">Mock test</h1>
                <p className="leading-relaxed text-text-muted">Choose a course and answer 10 MCQs. The questions are written by AI and can contain mistakes, so check important answers with your notes.</p>
            </header>

            {!loading && <CourseSearch onSelect={(entry) => void load(entry, 0)} />}
            {loading && <p role="status" className="rounded-lg border border-border-subtle bg-surface-card p-6 text-text-muted">Writing a test for {course?.course}. This can take up to a minute.</p>}
            {error && (
                <div role="alert" className="space-y-3 rounded-lg border border-border-subtle bg-surface-card p-6">
                    <p className="text-text-primary">{error}</p>
                    {course && <button type="button" onClick={() => void load(course, version)} className={SECONDARY}>Try again</button>}
                </div>
            )}

            {test && course && (
                <>
                    <div className="space-y-1">
                        <h2 className="text-xl font-semibold text-text-primary">{course.course}</h2>
                        <p className="text-sm text-text-muted">{test.fromPapers ? 'Based on topics from past papers.' : 'Based on general course topics, not on past papers.'}</p>
                        {checked && <p role="status" className="pt-2 text-lg font-semibold text-brand-primary">You got {score} of {test.questions.length} right</p>}
                    </div>
                    <ol className="space-y-4">
                        {test.questions.map((q, i) => (
                            <li key={i}>
                                <fieldset disabled={checked} className="rounded-lg border border-border-subtle bg-surface-card p-4 sm:p-6">
                                    <legend className="sr-only">Question {i + 1}</legend>
                                    <p className="mb-3 break-words font-medium text-text-primary">{i + 1}. {q.question}</p>
                                    <div className="space-y-1">
                                        {q.options.map((option, o) => {
                                            const right = checked && o === q.answer;
                                            const wrong = checked && answers[i] === o && o !== q.answer;
                                            return (
                                                <label key={o} className={`flex min-h-11 items-center gap-3 rounded-md border px-3 py-2 text-text-primary ${right ? 'border-brand-primary bg-brand-primary/10' : wrong ? 'border-red-600 dark:border-red-400' : 'border-transparent'} ${checked ? '' : 'cursor-pointer hover:bg-surface-canvas'}`}>
                                                    <input type="radio" name={`q${i}`} checked={answers[i] === o} onChange={() => setAnswers((a) => ({ ...a, [i]: o }))} className="h-4 w-4 shrink-0 accent-green-700" />
                                                    <span className="min-w-0 flex-1 break-words">{option}</span>
                                                    {right && <span className="text-sm font-semibold text-brand-primary">Correct</span>}
                                                    {wrong && <span className="text-sm font-semibold text-red-700 dark:text-red-400">Your answer</span>}
                                                </label>
                                            );
                                        })}
                                    </div>
                                    {checked && <p className="mt-3 text-sm leading-relaxed text-text-muted">{q.explanation}</p>}
                                </fieldset>
                            </li>
                        ))}
                    </ol>
                    <div className="flex flex-wrap items-center gap-3">
                        {checked
                            ? <button type="button" onClick={() => void load(course, version + 1)} className={PRIMARY}>New test</button>
                            : <button type="button" onClick={check} disabled={answered === 0} className={PRIMARY}>Check answers</button>}
                        {!checked && <span className="text-sm text-text-muted">{answered} of {test.questions.length} answered</span>}
                    </div>
                </>
            )}
        </div>
    );
};

export default MockTest;
