import { useState } from 'react';
import type { FormEvent } from 'react';
import SEO from '../components/SEO';
import { TrashIcon } from '../components/icons';
import { useLocalStore } from '../lib/localStore';

interface Exam { id: number; name: string; date: string }
interface Task { id: number; text: string; done: boolean }

const NO_EXAMS: Exam[] = [];
const NO_TASKS: Task[] = [];
const FIELD = 'min-h-11 w-full rounded-md border border-border-subtle bg-surface-canvas px-3 text-text-primary placeholder:text-text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary';
const ADD = 'min-h-11 shrink-0 rounded-md bg-brand-primary px-5 text-sm font-semibold text-on-brand transition-colors hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2';
const REMOVE = 'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-text-muted hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary';

const daysLeft = (date: string): string => {
    const [y, m, d] = date.split('-').map(Number);
    const now = new Date();
    const days = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);
    if (days < 0) return 'Finished';
    if (days === 0) return 'Today';
    return days === 1 ? '1 day left' : `${days} days left`;
};

const nextId = (list: { id: number }[]) => Math.max(0, ...list.map((item) => item.id)) + 1;

const StudyPlanner = () => {
    const [exams, setExams] = useLocalStore('sau:exams', NO_EXAMS);
    const [tasks, setTasks] = useLocalStore('sau:tasks', NO_TASKS);
    const [name, setName] = useState('');
    const [date, setDate] = useState('');
    const [text, setText] = useState('');
    const done = tasks.filter((t) => t.done).length;

    const addExam = (e: FormEvent) => {
        e.preventDefault();
        if (!name.trim() || !date) return;
        setExams((list) => [...list, { id: nextId(list), name: name.trim(), date }].sort((a, b) => a.date.localeCompare(b.date)));
        setName('');
        setDate('');
    };
    const addTask = (e: FormEvent) => {
        e.preventDefault();
        if (!text.trim()) return;
        setTasks((list) => [...list, { id: nextId(list), text: text.trim(), done: false }]);
        setText('');
    };

    return (
        <div className="mx-auto max-w-3xl space-y-8">
            <SEO title="SAU Exam Countdown and Study Checklist" description="Free exam countdown and study checklist for SAU students. No account needed, saved on your device." canonicalPath="/study-planner" />
            <header className="space-y-2">
                <h1 className="text-3xl font-semibold text-text-primary">Study planner</h1>
                <p className="text-text-muted">Count down to your exams and tick off topics. Saved on this device only.</p>
            </header>

            <section className="space-y-4 rounded-lg border border-border-subtle bg-surface-card p-4 sm:p-6">
                <h2 className="text-xl font-semibold text-text-primary">Exams</h2>
                <form onSubmit={addExam} className="flex flex-col gap-2 sm:flex-row">
                    <input className={FIELD} value={name} onChange={(e) => setName(e.target.value)} placeholder="Course or exam name" aria-label="Exam name" required maxLength={100} />
                    <input className={`${FIELD} sm:max-w-48`} type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Exam date" required />
                    <button type="submit" className={ADD}>Add</button>
                </form>
                {exams.length === 0 && <p className="text-sm text-text-muted">No exams added yet.</p>}
                <ul className="divide-y divide-border-subtle">
                    {exams.map((exam) => (
                        <li key={exam.id} className="flex items-center gap-3 py-2">
                            <span className="min-w-0 flex-1">
                                <span className="block break-words font-medium text-text-primary">{exam.name}</span>
                                <span className="text-sm text-text-muted">{exam.date}</span>
                            </span>
                            <span className="shrink-0 font-semibold text-brand-primary">{daysLeft(exam.date)}</span>
                            <button type="button" className={REMOVE} aria-label={`Remove ${exam.name}`} onClick={() => setExams((list) => list.filter((x) => x.id !== exam.id))}><TrashIcon /></button>
                        </li>
                    ))}
                </ul>
            </section>

            <section className="space-y-4 rounded-lg border border-border-subtle bg-surface-card p-4 sm:p-6">
                <h2 className="text-xl font-semibold text-text-primary">Checklist {tasks.length > 0 && <span className="text-base font-normal text-text-muted">{done} of {tasks.length} done</span>}</h2>
                <form onSubmit={addTask} className="flex gap-2">
                    <input className={FIELD} value={text} onChange={(e) => setText(e.target.value)} placeholder="Topic or chapter" aria-label="Topic or chapter" required maxLength={150} />
                    <button type="submit" className={ADD}>Add</button>
                </form>
                <ul className="divide-y divide-border-subtle">
                    {tasks.map((task) => (
                        <li key={task.id} className="flex items-center gap-3">
                            <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 py-2 text-text-primary">
                                <input type="checkbox" checked={task.done} onChange={() => setTasks((list) => list.map((x) => (x.id === task.id ? { ...x, done: !x.done } : x)))} className="h-5 w-5 shrink-0 accent-green-700" />
                                <span className={`min-w-0 break-words ${task.done ? 'text-text-muted line-through' : ''}`}>{task.text}</span>
                            </label>
                            <button type="button" className={REMOVE} aria-label={`Remove ${task.text}`} onClick={() => setTasks((list) => list.filter((x) => x.id !== task.id))}><TrashIcon /></button>
                        </li>
                    ))}
                </ul>
            </section>
        </div>
    );
};

export default StudyPlanner;
