-- Text of past papers, so the AI tutor can say what came in which year and which chapters repeat.
-- Run once in Supabase Dashboard > SQL Editor. Safe to run again. Then fill it with:
--   npm run knowledge -- --go

create table if not exists public.question_texts (
  question_id bigint primary key references public.questions(id) on delete cascade,
  faculty text not null,
  course_name text not null,
  course_code text,
  question_type text,
  exam_year smallint,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists question_texts_course_idx on public.question_texts (faculty, course_name);

-- RLS on with no policy: only the backend (service key) can read it.
alter table public.question_texts enable row level security;

notify pgrst, 'reload schema';
