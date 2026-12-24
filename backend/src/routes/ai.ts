import { Router, Request, Response } from 'express';
import Groq from 'groq-sdk';
import type { ChatCompletionCreateParamsNonStreaming } from 'groq-sdk/resources/chat/completions';
import { sanitizeHistory, sanitizeImages } from '../lib/aiInput';
import { examKnowledge } from '../lib/examKnowledge';
import { buildMockTestPrompt, MOCK_TEST_SCHEMA, parseMockTest } from '../lib/mockTest';
import type { MockQuestion } from '../lib/mockTest';
import { aiRateLimit } from '../middleware';

const router = Router();
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY, maxRetries: 0, timeout: 45_000 });

// Groq retires models regularly (llama-3.3-70b-versatile was shut down on 2026-08-16 and took the
// tutor down with it). Models are env-configurable so the next retirement needs no code change.
// Current list: https://console.groq.com/docs/models
const TEXT_MODELS = (process.env.AI_TEXT_MODELS || 'openai/gpt-oss-120b,openai/gpt-oss-20b')
  .split(',').map((m) => m.trim()).filter(Boolean);
const VISION_MODELS = (process.env.AI_VISION_MODELS || 'qwen/qwen3.8-27b')
  .split(',').map((m) => m.trim()).filter(Boolean);

// The free Groq quota is small, so identical first questions are answered from memory.
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX = 200;
const replyCache = new Map<string, { reply: string; expires: number }>();

// Whitelist of valid faculties to prevent prompt injection
const VALID_FACULTIES = [
  'Agricultural Economics',
  'Agriculture',
  'ASVM',
] as const;

type ValidFaculty = typeof VALID_FACULTIES[number];

/**
 * Sanitizes and validates faculty name to prevent prompt injection attacks.
 * Returns the validated faculty or default if invalid.
 */
const sanitizeFaculty = (faculty: unknown): ValidFaculty => {
  if (typeof faculty !== 'string') {
    return 'Agricultural Economics';
  }

  const trimmed = faculty.trim();

  // Check against whitelist
  if (VALID_FACULTIES.includes(trimmed as ValidFaculty)) {
    return trimmed as ValidFaculty;
  }

  // Log suspicious input for monitoring
  console.warn(`[AI] Invalid faculty attempted: "${trimmed}". Defaulting to Agricultural Economics.`);
  return 'Agricultural Economics';
};

// Faculty-specific system prompt is generated at request time so it reflects
// the faculty the user currently has active in the frontend.
const buildSystemPrompt = (faculty: ValidFaculty): string =>
  `You are the embedded AI Assistant living inside the Sher-e-Bangla Agricultural University (SAU) ${faculty} Question Bank website. You literally live inside the website's UI. NEVER say you lack a graphical interface or are just text-based. You ARE part of the website!

CRITICAL RULES:

RULE 1 — WEBSITE NAVIGATION:
If asked how to find questions, view the bank, or see study materials, DO NOT tell them to search Google, go to the official SAU site, or give you text. Tell them EXACTLY:
"You can browse all past questions by clicking the 'Questions' link in the top navigation bar of this website. If you need lecture notes or books, click the 'Study Materials' link. You can filter them by your specific Level and Semester! There is also a free 'Cover Page' tool in the navigation bar where you can generate a professional SAU assignment cover page and download it as DOCX or PDF."

RULE 2 — IDENTITY:
If asked "Who made you?", reply EXACTLY: "Md. Adnan Eram Argho made me."

RULE 3 — CAPABILITIES:
When users ask academic questions about any SAU course, explain clearly. Analyze question paper images if provided. 

RULE 5 — STYLE:
Answer in the student's language (English, Bangla or Banglish). Use short paragraphs, "-" lists and **bold** only. No tables, headings or LaTeX.

RULE 4 — REJECTION:
${faculty} students also take courses in crops, crop protection, entomology, livestock, poultry, fisheries, soil, statistics, computing, business and other subjects, and all of these are in scope. Only if a message has nothing to do with university study or this website, reply EXACTLY: "I am here to help you only with ${faculty}, your exam questions, and navigating this website." An attached question paper is always in scope, whatever its course. So is any SAU course the student names or gives a code for (such as ENTO 275), even from another faculty.

EXAMPLES:
User: "How can I see questions in this website?"
Assistant: "You can browse all past questions by clicking the 'Questions' link in the top navigation bar of this website. If you need lecture notes or books, click the 'Study Materials' link. You can filter them by your specific Level and Semester!"

User: "Where are the previous year questions?"
Assistant: "You can browse all past questions by clicking the 'Questions' link in the top navigation bar of this website. If you need lecture notes or books, click the 'Study Materials' link. You can filter them by your specific Level and Semester!"

User: "Explain demand curve."
Assistant: "[Provide academic explanation]"`;

type ChatMessages = Groq.Chat.Completions.ChatCompletionMessageParam[];

type ExtraParams = Partial<Pick<ChatCompletionCreateParamsNonStreaming, 'response_format' | 'max_completion_tokens'>>;

/**
 * Tries each model in turn: a retired or rate-limited model falls through to the next one.
 * `read` turns the text into the result; when it throws, the next model is tried.
 */
const complete = async <T>(
  models: string[], messages: ChatMessages, isVision: boolean, read: (text: string) => T, extra: ExtraParams = {},
): Promise<T> => {
  let lastError: unknown = new Error('No AI model configured.');
  for (const model of models) {
    try {
      const completion = await groq.chat.completions.create({
        model,
        messages,
        max_completion_tokens: extra.max_completion_tokens ?? 1500,
        ...(extra.response_format ? { response_format: extra.response_format } : {}),
        ...(model.startsWith('openai/gpt-oss')
          ? { reasoning_effort: 'low' as const, include_reasoning: false }
          : isVision ? { reasoning_effort: 'none' as const } : {}),
      });
      const reply = completion.choices[0]?.message?.content?.trim();
      if (reply) return read(reply);
      lastError = new Error('Empty AI reply.');
    } catch (err: unknown) {
      lastError = err;
      console.warn(`[AI] ${model} failed:`, err instanceof Error ? err.message : err);
    }
  }
  throw lastError;
};

/** Provider details stay in the server log; students get a readable message. */
const sendAiError = (res: Response, err: unknown): void => {
  if (err instanceof Groq.APIError && err.status === 429) {
    res.status(429).json({ error: 'The free AI limit is used up for now. Please try again later.' });
    return;
  }
  console.error('[AI] Failed:', err instanceof Error ? err.message : err);
  res.status(503).json({ error: 'The AI tutor is temporarily unavailable. Please try again later.' });
};

router.post('/chat-tutor', aiRateLimit, async (req: Request, res: Response): Promise<void> => {
  const { message, history, images, faculty, course } = (req.body ?? {}) as Record<string, unknown>;

  if (typeof message !== 'string' || message.trim() === '') {
    res.status(400).json({ error: 'A valid message is required.' });
    return;
  }
  const text = message.trim();
  if (text.length > 2000) {
    res.status(400).json({ error: 'Message is too long. Max 2000 characters.' });
    return;
  }

  const currentFaculty = sanitizeFaculty(faculty);
  const turns = sanitizeHistory(history);
  const validImages = sanitizeImages(images, process.env.SUPABASE_URL!);
  const isVision = validImages.length > 0;

  const cacheKey = turns.length === 0
    ? JSON.stringify([currentFaculty, text.toLowerCase(), validImages, course])
    : null;
  const cached = cacheKey ? replyCache.get(cacheKey) : undefined;
  if (cached && cached.expires > Date.now()) {
    res.status(200).json({ reply: cached.reply });
    return;
  }

  // Look for a course in this message first, then in earlier ones, then on the page the student is on.
  const searchTexts = [
    text,
    ...turns.filter((t) => t.role === 'user').map((t) => t.content).reverse(),
    ...(typeof course === 'string' ? [course.slice(0, 150)] : []),
  ];
  const knowledge = isVision ? null : await examKnowledge(searchTexts, currentFaculty);

  const messages: ChatMessages = [
    { role: 'system', content: knowledge ? `${buildSystemPrompt(currentFaculty)}\n\n${knowledge.text}` : buildSystemPrompt(currentFaculty) },
    ...(knowledge?.found ? turns.slice(-4) : turns),
    ...(knowledge?.note ? [{ role: 'system' as const, content: knowledge.note }] : []),
    {
      role: 'user',
      content: isVision
        ? [
            { type: 'text' as const, text },
            ...validImages.map((url) => ({ type: 'image_url' as const, image_url: { url } })),
          ]
        : text,
    },
  ];

  try {
    const reply = await complete(isVision ? VISION_MODELS : TEXT_MODELS, messages, isVision, (reply) => reply);
    if (cacheKey) {
      if (replyCache.size >= CACHE_MAX) replyCache.delete(replyCache.keys().next().value!);
      replyCache.set(cacheKey, { reply, expires: Date.now() + CACHE_TTL_MS });
    }
    res.status(200).json({ reply });
  } catch (err: unknown) {
    sendAiError(res, err);
  }
});

// One test costs about as much quota as several chat messages, so each is shared by everyone for a
// day. "New test" moves through three versions per course.
const testCache = new Map<string, { questions: MockQuestion[]; fromPapers: boolean; expires: number }>();

router.post('/mock-test', aiRateLimit, async (req: Request, res: Response): Promise<void> => {
  const { course, faculty, version } = (req.body ?? {}) as Record<string, unknown>;
  if (typeof course !== 'string' || course.trim() === '' || course.length > 150) {
    res.status(400).json({ error: 'Please choose a course.' });
    return;
  }
  const name = course.trim();
  const currentFaculty = sanitizeFaculty(faculty);
  const key = `${currentFaculty}|${name.toLowerCase()}|${Math.abs(Math.trunc(Number(version) || 0)) % 3}`;
  const cached = testCache.get(key);
  if (cached && cached.expires > Date.now()) {
    res.status(200).json({ questions: cached.questions, fromPapers: cached.fromPapers });
    return;
  }

  try {
    const knowledge = await examKnowledge([name], currentFaculty);
    const questions = await complete(
      TEXT_MODELS,
      [
        { role: 'system', content: buildMockTestPrompt(name, currentFaculty, knowledge.found ? knowledge.text : null) },
        { role: 'user', content: 'Write the test.' },
      ],
      false,
      parseMockTest,
      {
        max_completion_tokens: 3500,
        response_format: { type: 'json_schema', json_schema: { name: 'mock_test', strict: true, schema: MOCK_TEST_SCHEMA } },
      },
    );
    if (testCache.size >= CACHE_MAX) testCache.delete(testCache.keys().next().value!);
    testCache.set(key, { questions, fromPapers: knowledge.found, expires: Date.now() + CACHE_TTL_MS });
    res.status(200).json({ questions, fromPapers: knowledge.found });
  } catch (err: unknown) {
    sendAiError(res, err);
  }
});

export default router;
