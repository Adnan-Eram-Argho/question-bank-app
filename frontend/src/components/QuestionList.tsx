import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { supabase } from '../lib/supabaseClient';
import { courseData } from '../data';
import { useFaculty } from '../context/FacultyContext';
import { fetchContributors, findContributor } from '../lib/contributors';
import type { Contributor } from '../lib/contributors';
import { useRecentQuestions, useSavedQuestions } from '../lib/localStore';
import { downloadQuestionsPdf } from '../lib/pdf';
import { withQuestionColumns, questionImages, TOTAL_COURSES } from '../lib/questions';
import type { Question } from '../lib/questions';
import CourseSearch from './CourseSearch';
import FeedbackDialog, { FEEDBACK_ENABLED } from './FeedbackDialog';
import QuestionCard from './QuestionCard';
import QuestionViewer from './QuestionViewer';
import ScrollReveal from './ScrollReveal';
import SEO from './SEO';
import { AcademicCapIcon, ChevronDownIcon, DownloadIcon, EmptyStateIcon, ResetIcon, SearchIcon } from './icons';

const BATCH_SIZE = 9;
const PDF_MAX_PAGES = 30;

const StatCard = ({ value, label, loading }: { value: number; label: string; loading: boolean }) => (
    <div className="flex w-full min-w-0 flex-col items-center justify-center rounded-lg border border-border-subtle bg-surface-card p-2 sm:p-4">
        <span className="text-2xl font-semibold text-brand-primary sm:text-3xl">{loading ? '...' : `${value}+`}</span>
        <span className="mt-1 text-center text-xs font-medium text-text-muted">{label}</span>
    </div>
);

interface FilterSelectProps {
    label: string;
    value: string;
    allLabel: string;
    options: string[];
    disabled?: boolean;
    onChange: (value: string) => void;
}

const FilterSelect = ({ label, value, allLabel, options, disabled = false, onChange }: FilterSelectProps) => (
    <label className="flex flex-col gap-2 text-sm font-medium text-text-muted">
        {label}
        <span className="relative">
            <select
                value={value}
                disabled={disabled}
                onChange={(e) => onChange(e.target.value)}
                className="min-h-11 w-full appearance-none rounded-md border border-border-subtle bg-surface-card py-3 pl-4 pr-10 text-base font-normal text-text-primary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 disabled:opacity-50"
            >
                <option value="">{allLabel}</option>
                {options.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
            <ChevronDownIcon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
        </span>
    </label>
);

interface ResultState {
    key: string;
    items: Question[];
    page: number;
    hasMore: boolean;
    failed: boolean;
}

const EMPTY_RESULT: ResultState = { key: '', items: [], page: 0, hasMore: false, failed: false };

const QuestionList = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const { activeFaculty } = useFaculty();
    const facultyData = courseData[activeFaculty] || {};

    // The URL is the only home of the filters, so every link can be shared, reloaded and bookmarked.
    // A value that does not exist for the active faculty counts as "not chosen".
    const pick = (name: string, allowed: string[]): string => {
        const value = searchParams.get(name) ?? '';
        return allowed.includes(value) ? value : '';
    };
    const levels = Object.keys(facultyData);
    const filterLevel = pick('level', levels);
    const semesters = filterLevel ? Object.keys(facultyData[filterLevel]) : [];
    const filterSemester = pick('semester', semesters);
    const courses = filterSemester ? facultyData[filterLevel][filterSemester] : [];
    const filterCourse = pick('course', courses);
    const filterType = pick('type', ['Theory', 'Practical']);

    const setFilters = (next: { level?: string; semester?: string; course?: string; type?: string }) => {
        const params = new URLSearchParams();
        const values = Object.entries(next).filter(([, value]) => value);
        if (values.length > 0) params.set('faculty', activeFaculty);
        values.forEach(([name, value]) => params.set(name, value as string));
        setSearchParams(params, { replace: true });
    };

    const [questionCount, setQuestionCount] = useState<number | null>(null);
    const [contributors, setContributors] = useState<Contributor[] | null>(null);
    const [result, setResult] = useState<ResultState>(EMPTY_RESULT);
    const [wantedPage, setWantedPage] = useState({ key: '', page: 0 });
    const [attempt, setAttempt] = useState(0);
    const [year, setYear] = useState('');
    const [openQuestion, setOpenQuestion] = useState<Question | null>(null);
    const [requesting, setRequesting] = useState(false);
    const [makingPdf, setMakingPdf] = useState(false);
    const { toggle, isSaved } = useSavedQuestions();
    const { add: addRecent } = useRecentQuestions();

    const ready = filterCourse !== '';
    const key = [activeFaculty, filterLevel, filterSemester, filterCourse, filterType].join('|');
    const current = result.key === key ? result : EMPTY_RESULT;
    const loading = ready && result.key !== key;
    const page = wantedPage.key === key ? wantedPage.page : 0;

    useEffect(() => {
        let active = true;
        supabase.from('questions').select('id', { count: 'exact', head: true })
            .then(({ count }) => { if (active) setQuestionCount(count ?? 0); });
        fetchContributors()
            .then((list) => { if (active) setContributors(list); })
            .catch(() => { if (active) setContributors([]); });
        return () => { active = false; };
    }, []);

    useEffect(() => {
        if (!ready) return;
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 15000);
        let active = true;

        const load = async () => {
            const { data, error } = await withQuestionColumns((columns) => {
                let query = supabase.from('questions').select(columns)
                    .eq('faculty', activeFaculty)
                    .eq('level', filterLevel)
                    .eq('semester', filterSemester)
                    .eq('course_name', filterCourse);
                if (filterType) query = query.eq('question_type', filterType);
                return query
                    .order('created_at', { ascending: false })
                    .order('id', { ascending: false })
                    .range(page * BATCH_SIZE, (page + 1) * BATCH_SIZE - 1)
                    .abortSignal(controller.signal);
            });
            if (!active) return;
            if (error) console.error('[QuestionList] Error fetching questions:', error);
            const rows = (data ?? []) as unknown as Question[];
            setResult((previous) => {
                const before = previous.key === key && page > 0 ? previous.items : [];
                return {
                    key,
                    page,
                    items: [...before, ...rows.filter((row) => !before.some((b) => b.id === row.id))],
                    hasMore: !error && rows.length === BATCH_SIZE,
                    failed: Boolean(error),
                };
            });
        };
        void load().finally(() => window.clearTimeout(timeout));

        return () => {
            active = false;
            window.clearTimeout(timeout);
            controller.abort();
        };
    }, [ready, key, page, attempt, activeFaculty, filterLevel, filterSemester, filterCourse, filterType]);

    // Load the next batch when the end of the list comes into view.
    const sentinelRef = useRef<HTMLDivElement>(null);
    const canLoadMore = current.hasMore && current.page === page;
    useEffect(() => {
        const node = sentinelRef.current;
        if (!node || !canLoadMore) return;
        const observer = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting) setWantedPage({ key, page: page + 1 });
        });
        observer.observe(node);
        return () => observer.disconnect();
    }, [canLoadMore, key, page]);

    const years = [...new Set(current.items.map((q) => q.exam_year).filter((y): y is number => typeof y === 'number'))].sort((a, b) => b - a);
    const activeYear = years.some((y) => String(y) === year) ? year : '';
    const visible = activeYear ? current.items.filter((q) => String(q.exam_year) === activeYear) : current.items;

    const open = (q: Question) => {
        addRecent(q);
        setOpenQuestion(q);
    };

    const downloadAll = async () => {
        const images = visible.flatMap(questionImages);
        if (images.length > PDF_MAX_PAGES) toast(`The PDF will contain the first ${PDF_MAX_PAGES} pages.`);
        setMakingPdf(true);
        try {
            await downloadQuestionsPdf(images.slice(0, PDF_MAX_PAGES), `SAU ${filterCourse} questions`);
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'PDF could not be created.');
        } finally {
            setMakingPdf(false);
        }
    };

    const buildPageTitle = (): string => {
        const parts: string[] = [];
        if (filterCourse) parts.push(filterCourse);
        else if (filterLevel || filterSemester) parts.push('Question Repository');
        if (filterLevel) parts.push(filterLevel);
        if (filterSemester) parts.push(filterSemester);
        if (filterType) parts.push(filterType);
        if (parts.length === 0) return `SAU ${activeFaculty} Question Bank | Sher-e-Bangla Agricultural University`;
        return `${parts.join(' | ')} | SAU ${activeFaculty} Question Bank`;
    };

    const buildMetaDescription = (): string => {
        if (filterCourse && filterLevel && filterSemester) {
            return `Download and view ${filterCourse} past exam question papers for ${filterLevel} ${filterSemester}${filterType ? ` (${filterType})` : ''
                } at Sher-e-Bangla Agricultural University (SAU) ${activeFaculty} faculty.`;
        }
        if (filterLevel && filterSemester) {
            return `Browse ${filterLevel} ${filterSemester}${filterType ? ` ${filterType}` : ''
                } past exam questions for the SAU ${activeFaculty} faculty. Filter by course for more specific results.`;
        }
        if (filterType) {
            return `Browse ${filterType} past exam questions for the ${activeFaculty} faculty of Sher-e-Bangla Agricultural University (SAU).`;
        }
        return `Browse past exam questions for the ${activeFaculty} faculty of Sher-e-Bangla Agricultural University (SAU). Search by level, semester, course, and question type.`;
    };

    const pageTitle = buildPageTitle();
    const pageDescription = buildMetaDescription();

    return (
        <div className="space-y-8 animate-fade-in">
            <SEO
                title={pageTitle}
                description={pageDescription}
                keywords={`SAU ${activeFaculty} questions, SAU ${filterLevel || ''} ${filterSemester || ''} ${filterCourse || ''} ${filterType || ''}, Sher-e-Bangla Agricultural University ${activeFaculty}, SAU previous year questions ${activeFaculty}`.trim()}
                canonicalPath="/questions"
            />

            <div className="relative flex flex-col items-center text-center max-w-4xl mx-auto py-8 lg:py-12 px-4 rounded-lg">
                <div className="relative z-10 w-full flex flex-col items-center">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.5, ease: 'easeOut' }}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-surface-card border border-border-subtle text-sm font-semibold text-text-primary mb-6"
                    >
                        <AcademicCapIcon className="h-4 w-4 text-brand-primary" /> {activeFaculty} · SAU
                    </motion.div>

                    <motion.h1
                        className="text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-text-primary leading-tight mb-6"
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4, delay: 0.15, ease: 'easeOut' }}
                    >
                        Sher-e-Bangla Agricultural University <br className="hidden sm:block" /><span className="text-brand-primary">{activeFaculty} Question Bank</span>
                    </motion.h1>

                    <motion.p
                        className="text-lg sm:text-xl text-text-muted max-w-2xl leading-relaxed"
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4, delay: 0.3, ease: 'easeOut' }}
                    >
                        The comprehensive repository of previous year exam papers for {activeFaculty}.
                    </motion.p>

                    <motion.div
                        className="mt-8 grid w-full grid-cols-3 gap-2 sm:mt-12 sm:gap-6"
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4, delay: 0.45, ease: 'easeOut' }}
                    >
                        <StatCard value={questionCount ?? 0} label="Questions" loading={questionCount === null} />
                        <StatCard value={TOTAL_COURSES} label="Courses" loading={false} />
                        <StatCard value={contributors?.length ?? 0} label="Contributors" loading={contributors === null} />
                    </motion.div>
                </div>
            </div>

            <div className="mx-auto max-w-2xl"><CourseSearch /></div>

            <ScrollReveal direction="up">
                <div className="rounded-lg border border-border-subtle bg-surface-card p-4 sm:p-6">
                    <div className="grid grid-cols-1 items-end gap-5 sm:grid-cols-2 xl:grid-cols-5">
                        <FilterSelect label="Level" allLabel="Choose level" value={filterLevel} options={levels}
                            onChange={(level) => setFilters({ level, type: filterType })} />
                        <FilterSelect label="Semester" allLabel="Choose semester" value={filterSemester} options={semesters} disabled={!filterLevel}
                            onChange={(semester) => setFilters({ level: filterLevel, semester, type: filterType })} />
                        <FilterSelect label="Course" allLabel="Choose course" value={filterCourse} options={courses} disabled={!filterSemester}
                            onChange={(course) => setFilters({ level: filterLevel, semester: filterSemester, course, type: filterType })} />
                        <FilterSelect label="Type" allLabel="All types" value={filterType} options={['Theory', 'Practical']}
                            onChange={(type) => setFilters({ level: filterLevel, semester: filterSemester, course: filterCourse, type })} />
                        <button
                            type="button"
                            onClick={() => setFilters({})}
                            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-border-subtle bg-surface-card font-semibold text-text-primary transition-colors hover:bg-surface-canvas focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2"
                        >
                            <ResetIcon /> Reset
                        </button>
                    </div>
                </div>
            </ScrollReveal>

            <div className="space-y-4">
                {visible.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm font-medium text-text-muted">
                            Showing <span className="font-semibold text-text-primary">{visible.length}</span> question{visible.length !== 1 && 's'}
                        </p>
                        <div className="flex flex-wrap items-end gap-3">
                            {years.length > 0 && (
                                <FilterSelect label="Exam year" allLabel="All years" value={activeYear} options={years.map(String)} onChange={setYear} />
                            )}
                            <button
                                type="button"
                                onClick={downloadAll}
                                disabled={makingPdf}
                                className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border-subtle bg-surface-card px-4 text-sm font-semibold text-text-primary transition-colors hover:border-brand-primary disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2"
                            >
                                <DownloadIcon /> {makingPdf ? 'Preparing PDF' : 'Download shown as PDF'}
                            </button>
                        </div>
                    </div>
                )}

                {loading && (
                    <div role="status" className="flex h-64 items-center justify-center">
                        <span className="h-10 w-10 animate-spin rounded-full border-2 border-border-subtle border-t-brand-primary" />
                        <span className="sr-only">Loading questions</span>
                    </div>
                )}

                {current.failed && (
                    <div role="alert" className="rounded-lg border border-border-subtle bg-surface-card p-5 text-center sm:p-6">
                        <h3 className="mb-2 text-lg font-semibold text-text-primary">Questions could not be loaded</h3>
                        <p className="mb-4 text-sm text-text-muted">Check your connection and try again.</p>
                        <button
                            type="button"
                            onClick={() => setAttempt((n) => n + 1)}
                            className="inline-flex min-h-11 items-center justify-center rounded-md bg-brand-primary px-5 py-2 font-semibold text-on-brand transition-colors hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2"
                        >
                            Try again
                        </button>
                    </div>
                )}

                {!loading && !current.failed && visible.length === 0 && (
                    <div className="rounded-lg border border-border-subtle bg-surface-card p-6 text-center sm:p-12">
                        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-md bg-surface-canvas text-text-muted">
                            {ready ? <EmptyStateIcon className="h-8 w-8" /> : <SearchIcon className="h-8 w-8" />}
                        </div>
                        <h3 className="mb-2 text-lg font-semibold text-text-primary">{ready ? 'No questions found' : 'Find a question paper'}</h3>
                        <p className="mx-auto max-w-md text-text-muted">
                            {ready
                                ? 'There is no question paper for this selection yet. Please check back later.'
                                : 'Search a course by name, or choose level, semester and course.'}
                        </p>
                        {ready && FEEDBACK_ENABLED && (
                            <button type="button" onClick={() => setRequesting(true)} className="mt-6 inline-flex min-h-11 items-center rounded-md border border-border-subtle px-4 text-sm font-semibold text-text-primary hover:border-brand-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2">
                                Request this paper
                            </button>
                        )}
                    </div>
                )}

                {visible.length > 0 && (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
                        {visible.map((q, index) => (
                            <QuestionCard
                                key={q.id}
                                q={q}
                                index={index}
                                uploaderName={findContributor(contributors ?? [], q.uploader_id ?? q.uploaded_by)?.full_name ?? undefined}
                                isSaved={isSaved(q.id)}
                                onToggleSave={toggle}
                                onOpen={open}
                            />
                        ))}
                    </div>
                )}
                {current.hasMore && <div ref={sentinelRef} className="py-6 text-center text-sm text-text-muted">Loading more</div>}
            </div>

            {openQuestion && (
                <QuestionViewer q={openQuestion} isSaved={isSaved(openQuestion.id)} onToggleSave={toggle} onClose={() => setOpenQuestion(null)} />
            )}
            {requesting && (
                <FeedbackDialog kind="request" context={`${activeFaculty}, ${filterLevel} ${filterSemester}: ${filterCourse}`} onClose={() => setRequesting(false)} />
            )}
        </div>
    );
};

export default QuestionList;
