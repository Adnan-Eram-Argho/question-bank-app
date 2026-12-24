import { supabase } from './supabase';
import { buildExamContext, findCourse, NO_EXAM_CONTEXT } from './examContext';
import type { CourseRef } from './examContext';

const TTL_MS = 6 * 60 * 60 * 1000;
const RETRY_MS = 10 * 60 * 1000; // table missing or database down: do not ask again on every message
const MAX_PAPERS = 20;

let courseCache: { list: CourseRef[]; expires: number } | null = null;
const contextCache = new Map<string, { text: string; expires: number }>();

const loadCourses = async (): Promise<CourseRef[]> => {
  if (courseCache && courseCache.expires > Date.now()) return courseCache.list;
  const { data, error } = await supabase.from('question_texts').select('faculty, course_name, course_code');
  if (error) console.warn('[Knowledge] Not available:', error.message);
  courseCache = { list: data ?? [], expires: Date.now() + (error ? RETRY_MS : TTL_MS) };
  return courseCache.list;
};

/** Prompt text with the past papers of the course being discussed. Never throws. */
export const examKnowledge = async (texts: string[], faculty: string): Promise<{ text: string; found: boolean }> => {
  try {
    const course = findCourse(texts, await loadCourses(), faculty);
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
