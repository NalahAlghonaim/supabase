create table public.hearts (
  place_id uuid not null references public.places on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (place_id, user_id)
);

alter table public.hearts enable row level security;

create policy "everyone signed in sees hearts"
  on public.hearts for select to authenticated using (true);

create policy "people add their own heart"
  on public.hearts for insert to authenticated with check (user_id = auth.uid());

alter publication supabase_realtime add table public.hearts;
