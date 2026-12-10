create table public.places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  world int not null default 1,
  prompt text not null,
  name text not null,
  parts jsonb not null,
  x real not null,
  z real not null,
  created_at timestamptz not null default now()
);

alter table public.places enable row level security;

create policy "everyone signed in sees the places"
  on public.places for select to authenticated using (true);

alter publication supabase_realtime add table public.places;
