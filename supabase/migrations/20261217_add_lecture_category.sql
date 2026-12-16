alter table public.sessions
  add column if not exists category text not null default 'study';

alter table public.sessions
  drop constraint if exists sessions_category_check;

alter table public.sessions
  add constraint sessions_category_check check (category in ('study', 'lecture', 'work'));