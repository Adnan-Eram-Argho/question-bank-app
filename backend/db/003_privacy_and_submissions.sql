-- Hides contributor emails, blocks direct writes with the public key, and adds student submissions.
-- Run once in Supabase Dashboard > SQL Editor, AFTER the December 2026 release is live. Safe to run
-- again. Deletes no data. Undo steps are at the bottom.

begin;

-- 1. Link each question to its uploader by id, so the site no longer needs the email.
alter table public.questions add column if not exists exam_year smallint;
alter table public.questions add column if not exists uploader_id uuid;

update public.questions q
set uploader_id = u.id::text::uuid
from public.users u
where q.uploader_id is null
  and (lower(q.uploaded_by) = lower(u.email) or q.uploaded_by = u.id::text);

-- 2. The public key may read every question column except uploaded_by (the email).
revoke select on public.questions from anon, authenticated;
grant select (id, image_url, image_urls, faculty, level, semester, course_name, question_type,
              created_at, exam_year, uploader_id)
  on public.questions to anon, authenticated;

-- 3. The website writes only through the backend. Without this, a self-registered account might be
--    able to change its own role, depending on the RLS policies.
revoke insert, update, delete, truncate on public.users, public.questions, public.study_materials
  from anon, authenticated;

-- 4. Papers sent by students. Nothing is public in the question bank until an admin approves it.
create table if not exists public.submissions (
  id bigint generated always as identity primary key,
  image_urls text[] not null,
  faculty text not null,
  level text not null,
  semester text not null,
  course_name text not null,
  question_type text not null,
  exam_year smallint,
  created_at timestamptz not null default now()
);
-- RLS on with no policy: only the backend (service key) can read or write submissions.
alter table public.submissions enable row level security;

commit;

notify pgrst, 'reload schema';

-- Undo parts 2 and 3 if something unexpected breaks:
--   grant select on public.questions to anon, authenticated;
--   grant insert, update, delete on public.users, public.questions, public.study_materials to anon, authenticated;
