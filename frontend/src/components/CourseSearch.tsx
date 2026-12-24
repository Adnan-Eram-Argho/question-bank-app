import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SearchIcon } from './icons';
import { useFaculty } from '../context/FacultyContext';
import { questionsPath, searchCourses } from '../lib/questions';
import type { CourseEntry } from '../lib/questions';

interface CourseSearchProps {
    /** Called with the chosen course. Without it, the course's questions open. */
    onSelect?: (entry: CourseEntry) => void;
}

/** Type a course name and pick it. Runs in the browser, no server call. */
const CourseSearch = ({ onSelect }: CourseSearchProps) => {
    const navigate = useNavigate();
    const { activeFaculty } = useFaculty();
    const [text, setText] = useState('');
    const [active, setActive] = useState(0);
    const [open, setOpen] = useState(false);
    const results = searchCourses(text, activeFaculty);
    const showList = open && text.trim() !== '';

    const choose = (entry: CourseEntry) => {
        setText('');
        setOpen(false);
        if (onSelect) onSelect(entry);
        else navigate(questionsPath(entry));
    };

    return (
        <div className="relative w-full">
            <label htmlFor="course-search" className="sr-only">Search courses</label>
            <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-text-muted" />
            <input
                id="course-search"
                type="search"
                role="combobox"
                aria-expanded={showList}
                aria-controls="course-search-results"
                aria-activedescendant={showList && results[active] ? `course-option-${active}` : undefined}
                autoComplete="off"
                value={text}
                placeholder="Search a course, e.g. Econometrics"
                onChange={(e) => { setText(e.target.value); setActive(0); setOpen(true); }}
                onFocus={() => setOpen(true)}
                onBlur={() => setOpen(false)}
                onKeyDown={(e) => {
                    if (e.key === 'Escape') setOpen(false);
                    if (results.length === 0) return;
                    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => (i + 1) % results.length); }
                    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => (i - 1 + results.length) % results.length); }
                    if (e.key === 'Enter') { e.preventDefault(); choose(results[active]); }
                }}
                className="min-h-12 w-full rounded-md border border-border-subtle bg-surface-card py-3 pl-12 pr-4 text-text-primary placeholder:text-text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2"
            />
            {showList && (
                <ul id="course-search-results" role="listbox" className="absolute z-30 mt-2 max-h-80 w-full overflow-y-auto rounded-lg border border-border-subtle bg-surface-card py-1 text-left shadow-sm">
                    {results.length === 0 && <li className="px-4 py-3 text-sm text-text-muted">No course found</li>}
                    {results.map((entry, i) => (
                        <li
                            key={`${entry.faculty}|${entry.level}|${entry.semester}|${entry.course}`}
                            id={`course-option-${i}`}
                            role="option"
                            aria-selected={i === active}
                            onMouseDown={(e) => { e.preventDefault(); choose(entry); }}
                            onMouseEnter={() => setActive(i)}
                            className={`cursor-pointer px-4 py-2.5 ${i === active ? 'bg-brand-primary/10' : ''}`}
                        >
                            <span className="block text-sm font-medium text-text-primary">{entry.course}</span>
                            <span className="block text-xs text-text-muted">{entry.faculty} · {entry.level} · {entry.semester}</span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

export default CourseSearch;
