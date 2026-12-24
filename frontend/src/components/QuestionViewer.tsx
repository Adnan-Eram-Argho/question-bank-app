import { useEffect, useRef, useState } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import CdnImage from './CdnImage';
import FeedbackDialog, { FEEDBACK_ENABLED } from './FeedbackDialog';
import { ArrowLeftIcon, ArrowRightIcon, BookmarkIcon, ChatIcon, DownloadIcon, ExternalLinkIcon, FlagIcon, ShareIcon, XIcon } from './icons';
import { useFaculty } from '../context/FacultyContext';
import { askAI, questionImages, questionsPath } from '../lib/questions';
import type { Question } from '../lib/questions';
import { downloadQuestionsPdf } from '../lib/pdf';

interface QuestionViewerProps {
    q: Question;
    isSaved: boolean;
    onToggleSave: (q: Question) => void;
    onClose: () => void;
}

const ACTION = 'inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-md border border-border-subtle bg-surface-card px-3 text-sm font-medium text-text-primary transition-colors hover:border-brand-primary disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2';

const QuestionViewer = ({ q, isSaved, onToggleSave, onClose }: QuestionViewerProps) => {
    const { activeFaculty } = useFaculty();
    const images = questionImages(q);
    const [page, setPage] = useState(0);
    const [zoomed, setZoomed] = useState(false);
    const [busy, setBusy] = useState(false);
    const [reporting, setReporting] = useState(false);
    const dialogRef = useRef<HTMLDialogElement>(null);
    const touchX = useRef<number | null>(null);

    const go = (step: number) => {
        setPage((p) => Math.min(images.length - 1, Math.max(0, p + step)));
        setZoomed(false);
    };

    // Native <dialog>: the browser handles Escape, focus trapping and the inert background.
    useEffect(() => {
        const dialog = dialogRef.current;
        if (dialog && !dialog.open) dialog.showModal();
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = previous; };
    }, []);

    const share = async () => {
        const path = questionsPath({ faculty: q.faculty || activeFaculty, level: q.level, semester: q.semester, course: q.course_name });
        const url = `${window.location.origin}${path}`;
        try {
            if (navigator.share) {
                await navigator.share({ title: `${q.course_name} - SAU Question Bank`, url });
            } else {
                await navigator.clipboard.writeText(url);
                toast.success('Link copied');
            }
        } catch (err: unknown) {
            if (!(err instanceof Error && err.name === 'AbortError')) toast.error('Could not share the link');
        }
    };

    const savePdf = async () => {
        setBusy(true);
        try {
            await downloadQuestionsPdf(images, `SAU ${q.course_name} ${q.question_type} ${q.id}`);
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : 'PDF could not be created.');
        } finally {
            setBusy(false);
        }
    };

    const ask = () => {
        onClose();
        askAI({ images: images.slice(0, 2), prompt: 'Explain this question paper and outline an answer to each question.' });
    };

    return (
        <dialog
            ref={dialogRef}
            onClose={onClose}
            aria-label={`${q.course_name} question paper`}
            className="!m-0 h-[100dvh] max-h-none w-screen max-w-none bg-surface-canvas p-0 text-text-primary"
        >
            <div
                className="flex h-full flex-col"
                onKeyDown={(e) => {
                    if (reporting) return;
                    if (e.key === 'ArrowRight') go(1);
                    if (e.key === 'ArrowLeft') go(-1);
                }}
            >
                <div className="flex items-center justify-between gap-3 border-b border-border-subtle bg-surface-card px-4 py-2">
                    <div className="min-w-0">
                        <p className="truncate font-semibold">{q.course_name}</p>
                        <p className="text-xs text-text-muted">{q.level} · {q.semester} · {q.question_type}{q.exam_year ? ` · ${q.exam_year}` : ''}</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close" className={ACTION}><XIcon className="h-5 w-5" /></button>
                </div>

                <div
                    className="relative min-h-0 flex-1 overflow-auto"
                    onTouchStart={(e) => { touchX.current = e.touches.length === 1 ? e.touches[0].clientX : null; }}
                    onTouchEnd={(e) => {
                        if (touchX.current === null || zoomed) return;
                        const moved = e.changedTouches[0].clientX - touchX.current;
                        if (Math.abs(moved) > 60) go(moved < 0 ? 1 : -1);
                    }}
                >
                    <button
                        type="button"
                        onClick={() => setZoomed((z) => !z)}
                        aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
                        className={zoomed
                            ? 'block w-[200%] cursor-zoom-out sm:w-[150%]'
                            : 'flex h-full w-full cursor-zoom-in items-center justify-center p-2'}
                    >
                        <CdnImage
                            key={images[page]}
                            src={images[page]}
                            size="full"
                            alt={`${q.course_name} question paper, page ${page + 1}`}
                            className={zoomed ? 'w-full' : 'max-h-full max-w-full object-contain'}
                        />
                    </button>
                </div>

                {images.length > 1 && (
                    <div className="flex items-center justify-center gap-4 border-t border-border-subtle bg-surface-card py-2 text-sm">
                        <button type="button" onClick={() => go(-1)} disabled={page === 0} aria-label="Previous page" className={ACTION}><ArrowLeftIcon /></button>
                        <span>Page {page + 1} of {images.length}</span>
                        <button type="button" onClick={() => go(1)} disabled={page === images.length - 1} aria-label="Next page" className={ACTION}><ArrowRightIcon /></button>
                    </div>
                )}

                <div className="flex gap-2 overflow-x-auto border-t border-border-subtle bg-surface-card px-4 py-3 sm:justify-center">
                    <button type="button" onClick={ask} className={ACTION}><ChatIcon /> Ask AI</button>
                    <button type="button" onClick={savePdf} disabled={busy} className={ACTION}><DownloadIcon /> {busy ? 'Preparing' : 'PDF'}</button>
                    <button type="button" onClick={share} className={ACTION}><ShareIcon /> Share</button>
                    <button type="button" onClick={() => onToggleSave(q)} aria-pressed={isSaved} className={ACTION}>
                        <BookmarkIcon filled={isSaved} /> {isSaved ? 'Saved' : 'Save'}
                    </button>
                    {FEEDBACK_ENABLED && (
                        <button type="button" onClick={() => setReporting(true)} className={ACTION}><FlagIcon /> Report</button>
                    )}
                    <a href={images[page]} target="_blank" rel="noreferrer" className={ACTION}><ExternalLinkIcon /> Original</a>
                </div>
            </div>
            {/* The app-wide Toaster is hidden behind a modal dialog, so the dialog needs its own. */}
            <Toaster position="top-center" />
            {reporting && (
                <FeedbackDialog kind="report" context={`Question #${q.id}: ${q.course_name}, ${q.level} ${q.semester}`} onClose={() => setReporting(false)} />
            )}
        </dialog>
    );
};

export default QuestionViewer;
