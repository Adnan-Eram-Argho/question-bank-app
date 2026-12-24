import { courseData } from '../data';

export interface Question {
    id: number;
    image_url: string;
    image_urls?: string[] | null;
    faculty?: string;
    level: string;
    semester: string;
    course_name: string;
    question_type: string;
    /** Email. Readable only until backend/db/003 is run; use uploader_id. */
    uploaded_by?: string;
    uploader_id?: string | null;
    created_at: string;
    exam_year?: number | null;
}

const QUESTION_COLUMNS = 'id,image_url,image_urls,faculty,level,semester,course_name,question_type,created_at,exam_year,uploader_id';
let columns = QUESTION_COLUMNS;

/**
 * Runs a questions query with the public columns. Never select('*'): after backend/db/003 the email
 * column is private and '*' is refused. Before 003 the newer columns do not exist yet (42703), and
 * only then '*' is used.
 */
export const withQuestionColumns = async <R extends { error: { code: string } | null }>(
    run: (columns: string) => PromiseLike<R>,
): Promise<R> => {
    const result = await run(columns);
    if (result.error?.code !== '42703' || columns === '*') return result;
    columns = '*';
    return run(columns);
};

export const questionImages = (q: Question): string[] =>
    q.image_urls && q.image_urls.length > 0 ? q.image_urls : q.image_url ? [q.image_url] : [];

export interface CourseEntry {
    faculty: string;
    level: string;
    semester: string;
    course: string;
}

const ALL_COURSES: CourseEntry[] = Object.entries(courseData).flatMap(([faculty, levels]) =>
    Object.entries(levels).flatMap(([level, semesters]) =>
        Object.entries(semesters).flatMap(([semester, courses]) =>
            courses.map((course) => ({ faculty, level, semester, course })))));

export const TOTAL_COURSES = new Set(ALL_COURSES.map((c) => c.course)).size;

/** Every typed word must appear in the course name. The active faculty comes first. */
export const searchCourses = (text: string, activeFaculty: string, limit = 8): CourseEntry[] => {
    const words = text.toLowerCase().split(/[\s-]+/).filter(Boolean);
    if (words.length === 0) return [];
    const rank = (c: CourseEntry) =>
        (c.faculty === activeFaculty ? 0 : 2) + (c.course.toLowerCase().startsWith(words[0]) ? 0 : 1);
    return ALL_COURSES
        .filter((c) => words.every((w) => c.course.toLowerCase().includes(w)))
        .sort((a, b) => rank(a) - rank(b))
        .slice(0, limit);
};

export const questionsPath = (c: CourseEntry, type?: string): string => {
    const params = new URLSearchParams({ faculty: c.faculty, level: c.level, semester: c.semester, course: c.course });
    if (type) params.set('type', type);
    return `/questions?${params.toString()}`;
};

/** Opens the AI tutor. FloatingAITutor listens for this event. */
export interface AskAIDetail { images: string[]; prompt: string }
export const ASK_AI_EVENT = 'sau:ask-ai';
export const askAI = (detail: AskAIDetail): void => {
    window.dispatchEvent(new CustomEvent<AskAIDetail>(ASK_AI_EVENT, { detail }));
};
