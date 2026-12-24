-- Optional features: exam year + student feedback.
-- Run once in Supabase Dashboard > SQL Editor. Safe to run again. Only adds things; deletes nothing.

alter table public.questions add column if not exists exam_year smallint;

create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('report', 'request')),
  message text not null check (char_length(message) <= 500),
  context text,
  created_at timestamptz not null default now()
);

-- RLS on with no policy: only the backend (service key) can read or write feedback.
alter table public.feedback enable row level security;

-- Tell the API about the new column and table straight away.
notify pgrst, 'reload schema';
