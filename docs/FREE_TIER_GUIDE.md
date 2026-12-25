# Free-tier guide

How the app stays on free plans, how the December 2026 features work, and what to do when something
breaks. Read this before touching images, the AI tutor or the service worker.

## 1. Setup status and checklist

Live since 2026-12-24: image cache, AI tutor fix, and every feature that needs no database change.
The Vercel image cache was checked on the live site (second request: `X-Vercel-Cache: HIT`).

Also done on 2026-12-24:

- All three SQL files were run and checked: [`001`](../backend/db/001_free_features.sql) exam year and
  feedback, [`002`](../backend/db/002_ai_exam_knowledge.sql) past-paper text,
  [`003`](../backend/db/003_privacy_and_submissions.sql) privacy and submissions. All 446 questions have an
  `uploader_id`, and contributor emails can no longer be read with the public key or from the API.
- Student feedback and submissions are on (`VITE_ENABLE_FEEDBACK=true` in `frontend/.env.production`). To
  switch them off, set it to `false` and push. A value in the Vercel dashboard would override this file.

**Still running:** filling the AI's past-paper knowledge, about 33 papers a day (33 of 446 read on
2026-12-24, then queued again to learn mid or final). A daily scheduled task on the owner's computer does this (section 4).
For a new Supabase project, run the three files in order; each is safe to run twice.

After 003, a browser tab still running a version from before 2026-12-24 cannot load questions until it is
reloaded. If anything unexpected breaks, the undo lines are at the bottom of the file.

To undo a bad release, use Vercel > Deployments > Promote an older one, and Render > Rollback. The SQL
files only add things, so older code keeps working after them.

## 2. Free limits (checked 2026-12-24)

| Service | Free limit | What we use it for |
|---|---|---|
| Supabase | 5 GB egress a month, 1 GB files, 500 MB database, paused after 1 week without activity | data, images, login |
| Vercel Hobby | 5,000 image transformations, 300K cache reads, 100K cache writes a month | website, image CDN |
| Groq | the rate-limit table shows 10 requests a minute, 100 a day, 8K tokens a minute, 200K a day, per model | AI tutor, reading papers |
| Render free | sleeps when idle; the first request can take up to a minute | API |

Sources: [Supabase](https://supabase.com/pricing), [Vercel](https://vercel.com/docs/image-optimization/limits-and-pricing),
[Groq limits](https://console.groq.com/docs/rate-limits), [Groq models](https://console.groq.com/docs/models).

## 3. Supabase egress

Uploads were already converted to WebP. That saves **storage**. Egress was high because every visitor
downloaded the full-size file from Supabase, even for a small card.

Measured on 2026-12-24: 446 questions, 503 images, about 134 KB each (39 sampled). One sample image went
from 143 KB to 15 KB at card size and 64 KB at reading size.

| Layer | Where | Effect |
|---|---|---|
| Vercel image CDN, 31-day cache | `images` in `frontend/vercel.json`, `src/lib/imageUrl.ts`, `CdnImage.tsx` | Supabase sends an image to Vercel, not to every visitor |
| Service worker | `frontend/public/sw.js` | a returning visitor does not download the same image again |
| One-year cache header on new uploads | `backend/src/lib/storage.ts` | helps when an original file is opened |
| New uploads scaled to 2000 px at most | `backend/src/routes/uploads.ts` | a phone photo saved at 4000 px was 776 KB, against an average of 134 KB |
| Lazy thumbnails in Admin > Questions | `AdminDashboard.tsx` | this tab used to load every full-size image, about 65 MB per visit |

Estimate: if Vercel fetched every image in both sizes once a month, that is 503 x 2 x 134 KB = about
130 MB, or 3% of 5 GB, and about 1,000 of 5,000 transformations. This is a calculation, not a
measurement. Check the real number in Supabase > Usage a few days after deploying.

### Rules that keep egress low

- Show question images only with `<CdnImage size="thumb" | "full">`. Never `<img src={q.image_url}>`.
- Only two sizes exist (640/q60 and 1600/q75). Every extra size costs transformations. Sizes in
  `imageUrl.ts` and `vercel.json` must match, or Vercel answers 400.
- Never loop over all images in a script or test. `bulk-webp-optimizer.ts` downloads every image it converts;
  all 503 images are already WebP, so there is no reason to run it.
- `npm run dev` loads originals from Supabase, because `/_vercel/image` exists only on Vercel.
- If Vercel's quota runs out, new images fail with 402 and `CdnImage` falls back to the original.

## 4. AI tutor

- Models are tried in order: `AI_TEXT_MODELS`, and `AI_VISION_MODELS` when a paper is attached. **Groq
  retires models.** That is what broke the tutor (`llama-3.3-70b-versatile`, shut down 2026-08-16). If it
  breaks again, look for `[AI] ... failed` in the Render logs, pick a model from Groq's list and set the
  variable in Render. No code change is needed.
- The vision model is a Groq *preview* model, so it is the most likely to change.
- Limit: 20 questions an hour per network. Identical first questions are answered from memory for a day.
- "Ask AI" on a paper attaches its first two pages. Groq then downloads the originals from Supabase.

- A course code that is not in `question_texts` (for example ENTO 276) gets "I do not have this code yet, what is
  the full course name?". Before 2026-12-24 the tutor invented a syllabus for such codes. See `courseCodeIn`
  and `unknownCodeNote` in `examContext.ts`.

- Every university subject is in scope, not only the faculty's name: the Agricultural Economics papers include
  Crop Protection-I (ENTO 257 or ENTO 275), Crop Protection-II (PLPA 325 or PLPA 311) and Poultry Science.
- New rows in `question_texts` reach the tutor within an hour. "2" and "II" in a course name mean the same.

### Past-paper knowledge (which year, which chapters are important)

The tutor finds the course name or code in the chat, or the course open on the page. It adds the text of up
to 20 papers of that course to the prompt, and answers with topics, counts and years. Without stored text
it says so and does not guess. "Important" means "came often before", not a prediction.

Fill it from the `backend` folder:

```bash
npm run knowledge                                    # only counts, downloads nothing
npm run knowledge -- --preview                       # reads one paper, saves nothing
npm run knowledge -- --go --course "Econometrics"    # one course
npm run knowledge -- --go                            # up to 40 papers, about 45 minutes
```

- Each image is downloaded once: about 65 MB in total for all papers.
- The first full day of the free Groq quota covered 33 papers, so the whole archive takes about 14 runs. It
  stops by itself at the limit and continues where it left off.
- Groq also limits this model to 1,000 output tokens a minute and refuses a request that asks for too many
  (`max_completion_tokens: 2500` was refused on 2026-12-25, 2000 is accepted). The script waits out limits per
  minute and stops only at the limit per day; the last lines of a run show Groq's own message.
- A run that ends without a "Saved N papers." line was cut off, for example by a computer shutdown. Nothing
  is lost: run it again.
- **Daily run:** the scheduled task `sau-read-past-papers` in the Claude desktop app runs `--go` once a day
  at about 10:12 on the owner's computer. The app must be open and the computer awake and online; a missed run
  starts when the app is next opened. It pauses itself when nothing is left. If the task is lost, run the
  `--go` command by hand once a day.
- While it runs it shares the vision quota with "Ask AI" on papers. Normal chat uses other models.
- New uploads are read by the daily run while it is active. After it pauses, run the command now and then.
- **Mid and final are kept apart**, because their syllabuses differ. The app itself only stores Theory or
  Practical, so the reader takes mid, final or class test from the printed heading and saves it as the first
  line of `body`: `[Exam: mid]`, `[Exam: final]`, `[Exam: class test]` or `[Exam: unknown]`. The tutor gives
  a separate list per exam. Rows without that line are old and are read again. Keep the line when editing.
- The syllabus can change every year, so the tutor leaves nothing out: it lists every topic of every paper, per
  exam and year, newest first, then names the topics that came in more than one year. One prompt holds about
  12,000 characters of papers, so long papers of a course with many papers are cut and the tutor says so. Naming an exam or a year
  ("final 2022") sends only those papers, which then fit in full.
- OCR makes mistakes, mostly with handwriting and blurred photos. Correct rows in the `question_texts` table.

**Sleeping server:** while Render wakes up, browsers show "NetworkError" or "Failed to fetch", because the
waiting answer (429 or 502-504) has no CORS header. Reads that must not fail then use `getWhenAwake` in
`frontend/src/lib/api.ts` (the admin user list does). Never use it for writes: they could run twice.

## 5. Features

| Feature | Files | Data |
|---|---|---|
| Course search | `CourseSearch.tsx`, `lib/questions.ts` | in the browser |
| Saved and recently viewed (`/saved`) | `SavedQuestions.tsx`, `lib/localStore.ts` | on the device |
| Question viewer: pages, zoom, swipe, share | `QuestionViewer.tsx` | - |
| PDF of one question or all shown (max 30 pages) | `lib/pdf.ts` | made in the browser |
| CGPA calculator, fixed 4 levels x 2 semesters (`/cgpa-calculator`) | `CgpaCalculator.tsx`, `lib/gpa.ts` | on the device |
| Install as an app, open visited questions offline | `sw.js`, `manifest.webmanifest` | on the device |
| Exam year | upload form, question filter | `questions.exam_year` (SQL 001) |
| Problem report and paper request | `FeedbackDialog.tsx`, `AdminFeedback.tsx`, `routes/feedback.ts` | `feedback` (SQL 001) |
| Student paper submission (`/submit-paper`) and Admin > Submissions | `SubmitPaper.tsx`, `AdminSubmissions.tsx`, `routes/submissions.ts` | `submissions` (SQL 003) |

Submissions need no login. Photos are shrunk to 2000 px, at most 4 per paper, 10 papers an hour per network
and 100 waiting in total, which protects the 1 GB storage limit. Approving publishes the paper under the
admin's name; rejecting deletes its photos.

The AI mock test (`/mock-test`) was removed on 2026-12-24 at the owner's request: mid and final syllabuses
differ and change every year, so one test per course did not fit. The study planner (`/study-planner`), an exam
countdown and checklist, was removed the same day because it was not connected to courses or papers.

Question filters live only in the URL (`?faculty=&level=&semester=&course=&type=`). Do not copy them into
React state: effects that reset that state are what broke shared links before.

## 6. Troubleshooting

| Problem | Check |
|---|---|
| Images come straight from `supabase.co` | Open a `/_vercel/image` address. 400: size, quality or host does not match `vercel.json`. 402: the monthly quota is used up |
| Supabase project moved | Change `hostname` under `images.remotePatterns` in `vercel.json` |
| Visitors see an old version | Raise `VERSION` in `sw.js` and deploy |
| Service worker must go | Replace `sw.js` with the code below and deploy. Do not just delete the file: installed copies would stay |
| "SAU contributor" instead of a name | Contributor list did not load, or the uploader has no `full_name`. See `AGENTS.md`, contributor lookups |
| Names are outdated | The list is kept for 6 hours in `localStorage` (`sau:contributors`) |

```js
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) await caches.delete(name);
  await self.registration.unregister();
})()));
```

## 7. Security notes and known gaps

- Checked with the public key on 2026-12-24: it cannot read `users` or add rows to `questions` or `study_materials`.
- Contributor emails are private since 003 was run. `questions.uploaded_by` is readable only by the backend.
- Public sign-up is open in Supabase, although the site has no sign-up page. 003 stops such accounts from
  writing to the tables. Turning sign-up off as well is sensible: Authentication > Sign In / Providers >
  "Allow new users to sign up". Admins can still create users from the dashboard.
- Never use `select('*')` on `questions` in the frontend. Use `withQuestionColumns` in `lib/questions.ts`,
  and grant any new column to `anon, authenticated` in its SQL file.
- `npm audit` in `backend` still lists 2 moderate issues in `nodemon`, a development-only tool.
