-- TV Tracker · esquema de Supabase
-- Pegalo entero en Supabase → SQL Editor → New query → Run.
-- Se puede volver a correr sin romper nada.

-- ============================================================
-- Tablas
-- ============================================================

-- Nombre visible de cada persona (lo ve quien esté vinculado con vos).
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 40),
  created_at timestamptz not null default now()
);

-- Estado de cada serie: vista (seen), para ver (want), no la vi (no), no me interesa (nope)
-- o "clear" (se quitó la marca).
-- t = momento del cambio en ms; gana el más nuevo entre dispositivos.
create table if not exists public.marks (
  user_id uuid not null references auth.users (id) on delete cascade,
  imdb_id integer not null check (imdb_id > 0),
  status text not null check (status in ('seen', 'want', 'no', 'nope', 'clear')),
  t bigint not null,
  primary key (user_id, imdb_id)
);

-- Bases creadas antes de "No me interesa": actualizar el check para aceptar 'nope'.
alter table public.marks drop constraint if exists marks_status_check;
alter table public.marks add constraint marks_status_check
  check (status in ('seen', 'want', 'no', 'nope', 'clear'));

-- Puntaje personal de 0,5 a 5 estrellas (0 = sin puntaje).
create table if not exists public.ratings (
  user_id uuid not null references auth.users (id) on delete cascade,
  imdb_id integer not null check (imdb_id > 0),
  rating numeric(2, 1) not null check (rating >= 0 and rating <= 5 and rating * 2 = floor(rating * 2)),
  t bigint not null,
  primary key (user_id, imdb_id)
);

-- Vínculos para listas conjuntas (máximo dos personas por código).
create table if not exists public.rooms (
  code text primary key check (code ~ '^[0-9A-Z]{8}$'),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.room_members (
  code text not null references public.rooms (code) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (code, user_id)
);
create index if not exists room_members_user_idx on public.room_members (user_id);

-- ============================================================
-- Funciones auxiliares (security definer para no recursar en RLS)
-- ============================================================

-- ¿La persona actual comparte algún vínculo con `other`?
create or replace function public.shares_room(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.room_members a
    join public.room_members b on a.code = b.code
    where a.user_id = (select auth.uid())
      and b.user_id = other
      and other <> (select auth.uid())
  );
$$;

-- ¿La persona actual está en el vínculo `p_code`?
create or replace function public.is_room_member(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.room_members
    where code = p_code and user_id = (select auth.uid())
  );
$$;

-- Crea el perfil al registrarse (nombre = parte del mail antes de la @).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name)
  values (
    new.id,
    left(coalesce(nullif(new.raw_user_meta_data ->> 'name', ''), split_part(new.email, '@', 1), ''), 40)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- RPC para vínculos
-- ============================================================

create or replace function public.create_room()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  v_code text;
  i int;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if (select count(*) from public.room_members where user_id = auth.uid()) >= 12 then
    raise exception 'too_many';
  end if;
  loop
    v_code := '';
    for i in 1..8 loop
      v_code := v_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    begin
      insert into public.rooms (code, created_by) values (v_code, auth.uid());
      exit;
    exception when unique_violation then
      -- código repetido: probar otro
    end;
  end loop;
  insert into public.room_members (code, user_id) values (v_code, auth.uid());
  return v_code;
end;
$$;

create or replace function public.join_room(p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  -- Bloquea el vínculo para que no entren dos personas a la vez.
  perform 1 from public.rooms where code = v_code for update;
  if not found then
    raise exception 'not_found';
  end if;
  if exists (select 1 from public.room_members where code = v_code and user_id = auth.uid()) then
    raise exception 'already_member';
  end if;
  if (select count(*) from public.room_members where code = v_code) >= 2 then
    raise exception 'room_full';
  end if;
  if (select count(*) from public.room_members where user_id = auth.uid()) >= 12 then
    raise exception 'too_many';
  end if;
  insert into public.room_members (code, user_id) values (v_code, auth.uid());
end;
$$;

create or replace function public.leave_room(p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.room_members where code = p_code and user_id = auth.uid();
  delete from public.rooms r
  where r.code = p_code
    and not exists (select 1 from public.room_members m where m.code = r.code);
end;
$$;

revoke execute on function public.create_room() from public, anon;
revoke execute on function public.join_room(text) from public, anon;
revoke execute on function public.leave_room(text) from public, anon;
revoke execute on function public.shares_room(uuid) from public, anon;
revoke execute on function public.is_room_member(text) from public, anon;
grant execute on function public.create_room() to authenticated;
grant execute on function public.join_room(text) to authenticated;
grant execute on function public.leave_room(text) to authenticated;
grant execute on function public.shares_room(uuid) to authenticated;
grant execute on function public.is_room_member(text) to authenticated;

-- ============================================================
-- Row Level Security
-- ============================================================

alter table public.profiles enable row level security;
alter table public.marks enable row level security;
alter table public.ratings enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;

-- profiles: cada uno ve el suyo y el de quien esté vinculado; edita solo el suyo.
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.shares_room(id));
drop policy if exists "profiles_insert" on public.profiles;
create policy "profiles_insert" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
drop policy if exists "profiles_update" on public.profiles;
create policy "profiles_update" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- marks y ratings: lectura propia o de quien esté vinculado; escritura solo propia.
drop policy if exists "marks_select" on public.marks;
create policy "marks_select" on public.marks for select to authenticated
  using (user_id = (select auth.uid()) or public.shares_room(user_id));
drop policy if exists "marks_insert" on public.marks;
create policy "marks_insert" on public.marks for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "marks_update" on public.marks;
create policy "marks_update" on public.marks for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "marks_delete" on public.marks;
create policy "marks_delete" on public.marks for delete to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "ratings_select" on public.ratings;
create policy "ratings_select" on public.ratings for select to authenticated
  using (user_id = (select auth.uid()) or public.shares_room(user_id));
drop policy if exists "ratings_insert" on public.ratings;
create policy "ratings_insert" on public.ratings for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "ratings_update" on public.ratings;
create policy "ratings_update" on public.ratings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "ratings_delete" on public.ratings;
create policy "ratings_delete" on public.ratings for delete to authenticated
  using (user_id = (select auth.uid()));

-- rooms y room_members: solo lectura para quien está en el vínculo.
-- Crear, unirse y salir se hace únicamente con las funciones RPC de arriba.
drop policy if exists "rooms_select" on public.rooms;
create policy "rooms_select" on public.rooms for select to authenticated
  using (public.is_room_member(code));
drop policy if exists "room_members_select" on public.room_members;
create policy "room_members_select" on public.room_members for select to authenticated
  using (public.is_room_member(code));

-- Permisos explícitos para la API (las políticas de arriba filtran las filas).
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.marks to authenticated;
grant select, insert, update, delete on public.ratings to authenticated;
grant select on public.rooms to authenticated;
grant select on public.room_members to authenticated;
