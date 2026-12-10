create table public.figures (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  photo_path text not null,
  status text not null default 'making' check (status in ('making', 'ready', 'failed')),
  look jsonb,
  created_at timestamptz not null default now()
);

alter table public.figures enable row level security;

create policy "everyone signed in sees the world"
  on public.figures for select to authenticated using (true);

create policy "people add their own figure"
  on public.figures for insert to authenticated with check (user_id = auth.uid());

alter publication supabase_realtime add table public.figures;

create function public.set_shirt(color text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if color !~ '^#[0-9a-fA-F]{6}$' then
    raise exception 'Pick a colour';
  end if;
  update figures set look = coalesce(look, '{}'::jsonb) || jsonb_build_object('shirt', color) where user_id = auth.uid();
end;
$$;

grant execute on function public.set_shirt(text) to authenticated;
