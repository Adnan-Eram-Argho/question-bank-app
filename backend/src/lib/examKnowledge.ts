import { supabase } from './supabase';
import { buildExamContext, courseCodeIn, findCourse, NO_EXAM_CONTEXT, unknownCodeNote } from './examContext';
import type { CourseRef } from './examContext';

const TTL_MS = 60 * 60 * 1000; // new papers reach the tutor within an hour
const RETRY_MS = 10 * 60 * 1000; // no data or database down: do not ask again on every message
const MAX_PAPERS = 20;

let courseCache: { list: CourseRef[]; expires: number } | null = null;
const contextCache = new Map<string, { text: string; expires: number }>();

const loadCourses = async (): Promise<CourseRef[]> => {
  if (courseCache && courseCache.expires > Date.now()) return courseCache.list;
  const { data, error } = await supabase.from('question_texts').select('faculty, course_name, course_code');
  if (error) console.warn('[Knowledge] Not available:', error.message);
  courseCache = { list: data ?? [], expires: Date.now() + (data?.length ? TTL_MS : RETRY_MS) };
  return courseCache.list;
};

export interface ExamKnowledge { text: string; found: boolean; note?: string }

/** Prompt text with the past papers of the course being discussed. `texts[0]` is the new message. Never throws. */
export const examKnowledge = async (texts: string[], faculty: string): Promise<ExamKnowledge> => {
  try {
    const courses = await loadCourses();
    // An unknown code must not fall back to an earlier course or the one open on the page.
    const code = courseCodeIn(texts[0] ?? '');
    const course = findCourse(code ? texts.slice(0, 1) : texts, courses, faculty);
    if (!course && code) return { text: NO_EXAM_CONTEXT, found: false, note: unknownCodeNote(code) };
    if (!course) return { text: NO_EXAM_CONTEXT, found: false };

    const key = `${course.faculty}|${course.course_name}`;
    const cached = contextCache.get(key);
    if (cached && cached.expires > Date.now()) return { text: cached.text, found: true };

    const { data, error } = await supabase
      .from('question_texts')
      .select('question_type, exam_year, body')
      .eq('faculty', course.faculty)
      .eq('course_name', course.course_name)
      .order('exam_year', { ascending: false, nullsFirst: false })
      .limit(MAX_PAPERS);
    if (error || !data?.length) return { text: NO_EXAM_CONTEXT, found: false };

    const text = buildExamContext(course.course_name, data);
    contextCache.set(key, { text, expires: Date.now() + TTL_MS });
    return { text, found: true };
  } catch (err: unknown) {
    console.warn('[Knowledge] Lookup failed:', err instanceof Error ? err.message : err);
    return { text: NO_EXAM_CONTEXT, found: false };
  }
};
