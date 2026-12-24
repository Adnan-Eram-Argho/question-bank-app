import { parseExamYear } from './aiInput';

export interface SubmissionFields {
  faculty: string;
  level: string;
  semester: string;
  course_name: string;
  question_type: string;
  exam_year: number | null;
}

const text = (value: unknown, max: number): string | null =>
  typeof value === 'string' && value.trim() !== '' && value.trim().length <= max ? value.trim() : null;

/** Checks the form fields of a student submission. Returns null when anything is missing or invalid. */
export const parseSubmission = (body: Record<string, unknown>): SubmissionFields | null => {
  const faculty = text(body.faculty, 50);
  const level = text(body.level, 20);
  const semester = text(body.semester, 20);
  const course_name = text(body.course_name, 150);
  const question_type = text(body.question_type, 30);
  const year = parseExamYear(body.exam_year);
  if (!faculty || !level || !semester || !course_name || !question_type || year === null) return null;
  if (!['Agricultural Economics', 'Agriculture', 'ASVM'].includes(faculty)) return null;
  return { faculty, level, semester, course_name, question_type, exam_year: year ?? null };
};
