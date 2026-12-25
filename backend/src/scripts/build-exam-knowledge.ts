/**
 * Reads past papers once with the free Groq vision model and stores their text for the AI tutor.
 *
 *   npm run knowledge                          only counts what is left; downloads and writes nothing
 *   npm run knowledge -- --preview             reads ONE paper and prints it; writes nothing
 *   npm run knowledge -- --go                  reads up to 40 papers and saves them
 *   npm run knowledge -- --go --limit 10 --course "Econometrics"
 *
 * Safe to stop and run again: finished papers are skipped, so no image is paid for twice. The free
 * Groq quota covers roughly 40 papers a day; the script stops by itself when the quota is used up.
 */
import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import Groq from 'groq-sdk';
import { createClient } from '@supabase/supabase-js';
import { parseExamYear } from '../lib/aiInput';
import { KIND_PREFIX, withExamKind } from '../lib/examContext';

const args = process.argv.slice(2);
const option = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? undefined : args[i + 1];
};
const go = args.includes('--go');
const preview = args.includes('--preview');
const limit = preview ? 1 : Number(option('limit') ?? 40);
const model = (process.env.AI_VISION_MODELS || 'qwen/qwen3.8-27b').split(',')[0].trim();
const PAUSE_MS = 60_000; // free limits a minute: 8K tokens in all (4-6K per paper) and 1K tokens of output
const MAX_WAITS = 3;

const { SUPABASE_URL, SUPABASE_SERVICE_KEY, GROQ_API_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !GROQ_API_KEY) throw new Error('Missing values in backend/.env');
if (!Number.isInteger(limit) || limit < 1) throw new Error('--limit must be a positive whole number');

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);
const groq = new Groq({ apiKey: GROQ_API_KEY, maxRetries: 0, timeout: 90_000 });

interface Row {
  id: number; faculty: string; course_name: string; question_type: string;
  image_url: string | null; image_urls: string[] | null; exam_year?: number | null;
}
interface Paper { course_code: string | null; exam_year: number | null; text: string }

const PROMPT = `Transcribe this university question paper. Reply with JSON only:
{"course_code": string or null, "exam_year": number or null, "exam": "mid" or "final" or "class test" or null, "text": string}
"exam" comes only from the printed heading: "mid" for a mid-term or mid-semester exam, "final" for a final or semester final exam, "class test" for a class test or CT. Use null if the heading does not say.
"text" holds every question with its number, in the original language, without marks or instructions to candidates.
"exam_year" is the year the exam was held, only if it is printed on the paper. In "Semester-II/2024; Final Examination-2026" it is 2026: use the year next to the exam name, not the session year. Write [unclear] for words you cannot read. Never guess.`;

const readPaper = async (row: Row): Promise<Paper> => {
  const images = (row.image_urls?.length ? row.image_urls : [row.image_url]).filter((u): u is string => !!u).slice(0, 2);
  if (images.length === 0) throw new Error('no image');
  const result = await groq.chat.completions.create({
    model,
    temperature: 0,
    max_completion_tokens: 2000, // Groq refuses 2500: it expects more output than the free limit a minute
    reasoning_effort: 'none',
    response_format: { type: 'json_object' },
    messages: [{
      role: 'user',
      content: [
        { type: 'text', text: PROMPT },
        ...images.map((url) => ({ type: 'image_url' as const, image_url: { url } })),
      ],
    }],
  });
  const parsed = JSON.parse(result.choices[0]?.message?.content ?? '{}') as Record<string, unknown>;
  if (typeof parsed.text !== 'string' || parsed.text.trim().length < 20) throw new Error('no readable text');
  return {
    course_code: typeof parsed.course_code === 'string' ? parsed.course_code.slice(0, 40) : null,
    exam_year: parseExamYear(parsed.exam_year) ?? null,
    text: withExamKind(parsed.exam, parsed.text.trim().slice(0, 6000)),
  };
};

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const isRateLimit = (err: unknown): err is Error => err instanceof Groq.APIError && err.status === 429;

/** Waits out the limits per minute. Only the limit per day, or a limit that does not clear, ends the run. */
const readWithWaits = async (row: Row): Promise<Paper> => {
  for (let waits = 0; ; waits += 1) {
    try {
      return await readPaper(row);
    } catch (err: unknown) {
      if (!isRateLimit(err) || /per day/i.test(err.message) || waits === MAX_WAITS) throw err;
      console.log(`#${row.id}: limit per minute reached, waiting.`);
      await sleep(PAUSE_MS);
    }
  }
};

const main = async (): Promise<void> => {
  // Rows without the exam line were read before mid and final were told apart, so they are read again.
  const done = await supabase.from('question_texts').select('question_id').like('body', `${KIND_PREFIX}%`);
  if (done.error && go) throw new Error('Run backend/db/002_ai_exam_knowledge.sql in Supabase first.');
  const finished = new Set((done.data ?? []).map((d) => Number(d.question_id)));

  let query = supabase.from('questions').select('*').order('course_name').order('id');
  const course = option('course');
  if (course) query = query.eq('course_name', course);
  const { data, error } = await query;
  if (error) throw error;
  const left = (data as Row[]).filter((row) => !finished.has(Number(row.id)));
  console.log(`${data.length} papers, ${left.length} still to read. This run: ${go || preview ? Math.min(limit, left.length) : 0}.`);
  if (!go && !preview) {
    console.log('Nothing was downloaded. Add --preview to try one paper, or --go to start.');
    return;
  }

  let saved = 0;
  const batch = left.slice(0, limit);
  for (const [i, row] of batch.entries()) {
    try {
      const paper = await readWithWaits(row);
      if (preview) { console.log(row.course_name, paper); return; }
      const { error: saveError } = await supabase.from('question_texts').upsert({
        question_id: row.id,
        faculty: row.faculty,
        course_name: row.course_name,
        course_code: paper.course_code,
        question_type: row.question_type,
        exam_year: row.exam_year ?? paper.exam_year,
        body: paper.text,
      });
      if (saveError) throw new Error(`could not save: ${saveError.message}`);
      saved += 1;
      console.log(`${i + 1}/${batch.length} #${row.id} ${row.course_name} (${row.exam_year ?? paper.exam_year ?? 'no year'})`);
    } catch (err: unknown) {
      if (isRateLimit(err)) {
        const daily = /per day/i.test(err.message);
        console.log(daily ? 'Free Groq quota is used up. Run the same command again tomorrow.' : 'Stopped: a Groq limit did not clear.');
        console.log(err.message.replace(/org_\w+/g, '(hidden)'));
        break;
      }
      console.warn(`${i + 1}/${batch.length} #${row.id} skipped:`, err instanceof Error ? err.message : err);
    }
    if (i < batch.length - 1) await sleep(PAUSE_MS);
  }
  console.log(`Saved ${saved} papers.`);
};

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
