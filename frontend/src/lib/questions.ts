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
    uploaded_by?: string;
    created_at: string;
    exam_year?: number | null;
}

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
