import { supabase } from './supabase';
import { buildExamContext, courseCodeIn, cutNote, findCourse, knownCourseNote, NO_EXAM_CONTEXT, questionCounts, relevantPapers, unknownCodeNote } from './examContext';
import type { CourseRef, PaperText } from './examContext';

const TTL_MS = 60 * 60 * 1000; // new papers reach the tutor within an hour
const RETRY_MS = 10 * 60 * 1000; // no data or database down: do not ask again on every message
const MAX_PAPERS = 20;

let courseCache: { list: CourseRef[]; expires: number } | null = null;
const paperCache = new Map<string, { papers: PaperText[]; expires: number }>();

const loadCourses = async (): Promise<CourseRef[]> => {
  if (courseCache && courseCache.expires > Date.now()) return courseCache.list;
  const { data, error } = await supabase.from('question_texts').select('faculty, course_name, course_code');
  if (error) console.warn('[Knowledge] Not available:', error.message);
  courseCache = { list: data ?? [], expires: Date.now() + (data?.length ? TTL_MS : RETRY_MS) };
  return courseCache.list;
};

export interface ExamKnowledge { text: string; found: boolean; note?: string }

// Repeated as the last note: placed only at the top, models sometimes ignore it and guess.
const NOTHING: ExamKnowledge = { text: NO_EXAM_CONTEXT, found: false, note: NO_EXAM_CONTEXT };

/** Prompt text with the past papers of the course being discussed. `texts[0]` is the new message. Never throws. */
export const examKnowledge = async (texts: string[], faculty: string): Promise<ExamKnowledge> => {
  try {
    const courses = await loadCourses();
    // An unknown code must not fall back to an earlier course or the one open on the page.
    const code = courseCodeIn(texts[0] ?? '');
    const course = findCourse(code ? texts.slice(0, 1) : texts, courses, faculty);
    if (!course && code) return { ...NOTHING, note: unknownCodeNote(code) };
    if (!course) return NOTHING;

    const answer = (papers: PaperText[]): ExamKnowledge => {
      const relevant = relevantPapers(papers, texts[0] ?? '');
      const text = buildExamContext(course.course_name, relevant);
      return { text, found: true, note: knownCourseNote(course) + questionCounts(relevant) + cutNote(text) };
    };
    const key = `${course.faculty}|${course.course_name}`;
    const cached = paperCache.get(key);
    if (cached && cached.expires > Date.now()) return answer(cached.papers);

    const { data, error } = await supabase
      .from('question_texts')
      .select('question_type, exam_year, body')
      .eq('faculty', course.faculty)
      .eq('course_name', course.course_name)
      .order('exam_year', { ascending: false, nullsFirst: false })
      .limit(MAX_PAPERS);
    if (error || !data?.length) return NOTHING;

    paperCache.set(key, { papers: data, expires: Date.now() + TTL_MS });
    return answer(data);
  } catch (err: unknown) {
    console.warn('[Knowledge] Lookup failed:', err instanceof Error ? err.message : err);
    return NOTHING;
  }
};
