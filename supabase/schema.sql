create table public.drawings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  photo_path text not null,
  status text not null default 'guessing' check (status in ('guessing', 'choosing', 'done', 'failed')),
  guesses jsonb,
  reason text,
  chosen_rank int check (chosen_rank between 0 and 3),
  actual text,
  correct boolean generated always as (chosen_rank between 1 and 3) stored,
  created_at timestamptz not null default now()
);

alter table public.drawings enable row level security;

create policy "everyone signed in sees the wall"
  on public.drawings for select to authenticated using (true);

create policy "people add their own drawings"
  on public.drawings for insert to authenticated with check (user_id = auth.uid());

create function public.limit_three() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from drawings where user_id = new.user_id) >= 3 then
    raise exception 'You have used all 3 drawings';
  end if;
  return new;
end;
$$;

create trigger limit_three before insert on public.drawings
  for each row execute function public.limit_three();

create function public.choose_guess(drawing_id uuid, rank int, answer text default null)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if rank < 0 or rank > 3 then
    raise exception 'Pick a guess';
  end if;
  update drawings
  set chosen_rank = rank,
      actual = case when rank = 0 then nullif(left(trim(answer), 40), '')
                    else guesses -> (rank - 1) ->> 'animal' end,
      status = 'done'
  where id = drawing_id and user_id = auth.uid() and status = 'choosing';
  if not found then
    raise exception 'That drawing is not waiting for an answer';
  end if;
end;
$$;

grant execute on function public.choose_guess(uuid, int, text) to authenticated;

alter publication supabase_realtime add table public.drawings;

insert into storage.buckets (id, name, public) values ('drawings', 'drawings', false);

create policy "upload into your own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'drawings' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "signed in users can view drawings"
  on storage.objects for select to authenticated
  using (bucket_id = 'drawings');
