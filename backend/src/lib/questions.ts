import { supabase } from './supabase';

export interface NewQuestion {
  image_url: string;
  image_urls: string[];
  faculty: string;
  level: string;
  semester: string;
  course_name: string;
  question_type: string;
  uploaded_by: string;
}

/**
 * Saves a question. exam_year and uploader_id need the SQL files in backend/db; until those are run
 * (error PGRST204, unknown column) the question is saved without them.
 */
export const insertQuestion = async (row: NewQuestion, extra: { exam_year?: number; uploader_id: string }) => {
  const attempts: object[] = [{ ...row, ...extra }];
  if (extra.exam_year !== undefined) attempts.push({ ...row, exam_year: extra.exam_year });
  attempts.push(row);

  let result = await supabase.from('questions').insert([attempts[0]]).select();
  for (const attempt of attempts.slice(1)) {
    if (result.error?.code !== 'PGRST204') break;
    console.warn('[Questions] Column missing; run the SQL files in backend/db:', result.error.message);
    result = await supabase.from('questions').insert([attempt]).select();
  }
  return result;
};

let linked = false;

/** True once db/003 has linked questions to uploader ids, so emails are no longer needed for names. */
export const uploadersLinkedById = async (): Promise<boolean> => {
  if (linked) return true;
  const { error } = await supabase.from('questions').select('uploader_id').limit(1);
  linked = !error;
  return linked;
};
