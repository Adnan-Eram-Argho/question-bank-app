# Free-tier guide

How the app stays on free plans, how the December 2026 features work, and what to do when something
breaks. Read this before touching images, the AI tutor or the service worker.

## 1. Deploy checklist

Do these in order. The app works at every step; the SQL only switches on optional features.

1. **Deploy the backend (Render) and frontend (Vercel)** by merging the branch into `main`.
   - If `CORS_ORIGIN`, `SUPABASE_*` and `GROQ_API_KEY` already work today, no new variable is needed.
2. **Check images.** Open a course on the live site, then DevTools > Network > Img. Image addresses must
   start with `/_vercel/image` and return 200. If they come from `supabase.co`, see section 6.
3. **Check the AI tutor.** Ask "Explain demand curve".
4. **Optional: exam year and student feedback.** Run [`backend/db/001_free_features.sql`](../backend/db/001_free_features.sql)
   in Supabase > SQL Editor. Then set `VITE_ENABLE_FEEDBACK=true` in Vercel and redeploy.
5. **Optional: AI past-paper knowledge.** Run [`backend/db/002_ai_exam_knowledge.sql`](../backend/db/002_ai_exam_knowledge.sql),
   then follow section 4.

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

### Past-paper knowledge (which year, which chapters are important)

The tutor finds the course name or code in the chat, or the course open on the page. It adds the text of up
to 20 papers of that course to the prompt, and answers with topics, counts and years. Without stored text
it says so and does not guess. "Important" means "came often before", not a prediction.

Fill it from the `backend` folder:

```bash
npm run knowledge                                    # only counts, downloads nothing
npm run knowledge -- --preview                       # reads one paper, saves nothing
npm run knowledge -- --go --course "Econometrics"    # one course
npm run knowledge -- --go                            # up to 40 papers, about 30 minutes
```

- Each image is downloaded once: about 65 MB in total for all papers.
- The free Groq quota allows roughly 40 papers a day, so the whole archive takes about 11 runs. It stops
  by itself at the limit and continues where it left off.
- While it runs it shares the vision quota with "Ask AI" on papers. Normal chat uses other models.
- New uploads are not read automatically. Run it again now and then.
- OCR makes mistakes, mostly with handwriting and blurred photos. Correct rows in the `question_texts` table.

## 5. Features

| Feature | Files | Data |
|---|---|---|
| Course search | `CourseSearch.tsx`, `lib/questions.ts` | in the browser |
| Saved and recently viewed (`/saved`) | `SavedQuestions.tsx`, `lib/localStore.ts` | on the device |
| Question viewer: pages, zoom, swipe, share | `QuestionViewer.tsx` | - |
| PDF of one question or all shown (max 30 pages) | `lib/pdf.ts` | made in the browser |
| CGPA calculator (`/cgpa-calculator`) | `CgpaCalculator.tsx`, `lib/gpa.ts` | on the device |
| Exam countdown and checklist (`/study-planner`) | `StudyPlanner.tsx` | on the device |
| Install as an app, open visited questions offline | `sw.js`, `manifest.webmanifest` | on the device |
| Exam year | upload form, question filter | `questions.exam_year` (SQL 001) |
| Problem report and paper request | `FeedbackDialog.tsx`, `AdminFeedback.tsx`, `routes/feedback.ts` | `feedback` (SQL 001) |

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

## 7. Known gaps

- **Contributor emails are still public in the data.** They are no longer shown on the site, but
  `/api/contributors` and `questions.uploaded_by` contain them, because names are matched by email. Fix:
  add `questions.uploader_id`, fill it from `users`, switch the frontend to ids, then drop the emails.
- **Row Level Security was not audited.** In Supabase > Authentication > Policies, check that `users`,
  `questions` and `study_materials` cannot be written with the public key.
- Students cannot upload yet. It needs open sign-up and an approval queue.
- `npm audit` in `backend` still lists 2 moderate issues in `nodemon`, a development-only tool.
