-- Leaderboard for wankeyyMaster.
-- Run this once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
-- Safe to run again; it only creates what is missing and replaces the functions.

create table if not exists public.players (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null unique,
  rounds integer not null default 0,     -- rounds completed, all time (the score)
  games integer not null default 0,      -- full 4-round games completed
  last_round_at timestamptz,             -- used to reject impossibly fast rounds
  created_at timestamptz not null default now(),
  constraint nickname_format check (nickname ~ '^[A-Za-z0-9_. -]{2,20}$')
);

create index if not exists players_rounds_idx on public.players (rounds desc, created_at asc);

-- Anyone can read the leaderboard, but only these columns: no user ids, no
-- timestamps. Nobody can write to the table directly; every change goes
-- through the functions below, which check who is asking.
alter table public.players enable row level security;
drop policy if exists "leaderboard is public" on public.players;
create policy "leaderboard is public" on public.players for select using (true);
revoke all on public.players from anon, authenticated;
grant select (nickname, rounds, games, created_at) on public.players to anon, authenticated;

-- The signed-in player's own row (or nothing if they haven't picked a name).
create or replace function public.me()
returns table (nickname text, rounds integer, games integer, rank integer)
language sql stable security definer set search_path = public as $$
  select p.nickname, p.rounds, p.games,
         (select count(*)::integer + 1 from players q where q.rounds > p.rounds)
  from players p
  where p.id = auth.uid();
$$;

-- Pick or change your leaderboard name.
create or replace function public.set_nickname(new_name text)
returns table (nickname text, rounds integer, games integer, rank integer)
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Log in first';
  end if;
  new_name := btrim(coalesce(new_name, ''));
  if new_name !~ '^[A-Za-z0-9_. -]{2,20}$' then
    raise exception 'Use 2 to 20 letters, numbers, spaces, dots, dashes or underscores';
  end if;
  if exists (select 1 from players p where lower(p.nickname) = lower(new_name) and p.id <> uid) then
    raise exception 'That name is taken';
  end if;
  insert into players (id, nickname) values (uid, new_name)
  on conflict (id) do update set nickname = excluded.nickname;
  return query select * from me();
end;
$$;

-- Add one finished round to the signed-in player's score. Rounds need at
-- least 10, 15, 20 and 25 seconds of motion, so a round that arrives sooner
-- than that after the previous one is ignored.
create or replace function public.record_round(round_no integer)
returns table (nickname text, rounds integer, games integer, rank integer)
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  last_at timestamptz;
begin
  if uid is null then
    raise exception 'Log in first';
  end if;
  if round_no is null or round_no not between 1 and 4 then
    raise exception 'Round must be 1 to 4';
  end if;
  select p.last_round_at into last_at from players p where p.id = uid for update;
  if not found then
    raise exception 'Pick a name first';
  end if;
  if last_at is null
     or now() - last_at >= make_interval(secs => (array[10, 15, 20, 25])[round_no]) then
    update players p
       set rounds = p.rounds + 1,
           games = p.games + case when round_no = 4 then 1 else 0 end,
           last_round_at = now()
     where p.id = uid;
  end if;
  return query select * from me();
end;
$$;

revoke all on function public.me() from public, anon;
revoke all on function public.set_nickname(text) from public, anon;
revoke all on function public.record_round(integer) from public, anon;
grant execute on function public.me() to authenticated;
grant execute on function public.set_nickname(text) to authenticated;
grant execute on function public.record_round(integer) to authenticated;
