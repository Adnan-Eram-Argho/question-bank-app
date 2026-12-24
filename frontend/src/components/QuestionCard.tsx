import { motion } from 'framer-motion';
import CdnImage from './CdnImage';
import { BookmarkIcon, ExpandIcon, UserIcon } from './icons';
import { questionImages } from '../lib/questions';
import type { Question } from '../lib/questions';

interface QuestionCardProps {
    q: Question;
    index: number;
    uploaderName?: string;
    isSaved: boolean;
    onToggleSave: (q: Question) => void;
    onOpen: (q: Question) => void;
}

const QuestionCard = ({ q, index, uploaderName, isSaved, onToggleSave, onOpen }: QuestionCardProps) => {
    const images = questionImages(q);
    const eager = index < 3;

    return (
        <motion.article
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3, delay: (index % 9) * 0.04 }}
            className="relative flex h-full flex-col overflow-hidden rounded-lg border border-border-subtle bg-surface-card transition-colors duration-150 hover:border-brand-primary/50"
        >
            <button
                type="button"
                onClick={() => onOpen(q)}
                aria-label={`Open ${q.course_name} question paper`}
                className="group relative flex h-56 w-full overflow-hidden border-b border-border-subtle bg-surface-canvas focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-primary"
            >
                {images.slice(0, 2).map((src, i) => (
                    <CdnImage
                        key={src}
                        src={src}
                        size="thumb"
                        alt={`${q.course_name} Question Paper - ${q.level} ${q.semester} - ${q.question_type} (Page ${i + 1}) | SAU`}
                        className="h-full min-w-0 flex-1 border-r border-border-subtle object-cover last:border-r-0"
                        loading={eager ? 'eager' : 'lazy'}
                        decoding="async"
                    />
                ))}
                <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-surface-card px-2 py-1 text-xs font-medium text-text-primary">
                    <ExpandIcon className="h-4 w-4" />
                    {images.length > 1 ? `${images.length} pages` : 'View'}
                </span>
            </button>

            <button
                type="button"
                onClick={() => onToggleSave(q)}
                aria-pressed={isSaved}
                aria-label={isSaved ? 'Remove from saved' : 'Save question'}
                className="absolute right-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-md border border-border-subtle bg-surface-card text-brand-primary transition-colors hover:border-brand-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2"
            >
                <BookmarkIcon filled={isSaved} />
            </button>

            <div className="flex flex-grow flex-col gap-3 p-4 sm:p-5">
                <h3 className="line-clamp-2 text-lg font-semibold leading-tight text-text-primary">{q.course_name}</h3>
                <div className="mt-auto flex flex-wrap gap-2 text-xs font-medium text-text-primary">
                    {[q.level, q.semester, q.question_type, q.exam_year ? `Exam ${q.exam_year}` : ''].filter(Boolean).map((label) => (
                        <span key={label} className="rounded-md border border-border-subtle bg-surface-canvas px-2.5 py-1">{label}</span>
                    ))}
                </div>
                <div className="flex items-center justify-between border-t border-border-subtle pt-3 text-xs text-text-muted">
                    <span className="flex min-w-0 items-center gap-2">
                        <UserIcon />
                        <span className="truncate">{uploaderName || 'SAU contributor'}</span>
                    </span>
                    <span className="shrink-0">
                        Added {new Date(q.created_at).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
                    </span>
                </div>
            </div>
        </motion.article>
    );
};

export default QuestionCard;
