-- =====================================================================
--  Zubná ambulancia – databáza rezervácií (Supabase / PostgreSQL)
--
--  Ako spustiť: Supabase → SQL Editor → New query → vložiť CELÝ súbor → Run.
--  Skript sa dá spustiť aj opakovane (existujúce dáta nezmaže).
--
--  Bezpečnostný model:
--   * Anonymný návštevník NEMÁ žiadny priamy prístup k tabuľke (ani SELECT).
--     Môže iba volať tieto funkcie:
--       create_reservation(...)        – vytvorí žiadosť, vráti kód + tajný token
--       get_taken_slots(date)          – obsadené časy dňa (iba časy, žiadne osobné údaje)
--       get_taken_range(from, to)      – obsadené časy pre mesiac v kalendári
--       get_reservation_by_token(t)    – služba, dátum, čas, stav (pre stránku zrušenia)
--       cancel_reservation(t, dôvod)   – zrušenie pacientom
--       find_reservation(kód, tel.)    – „Stratili ste odkaz?“ (max. 5 pokusov / hod. na kód)
--   * Čítať a meniť stav smie iba prihlásený admin (tabuľka admins + RLS).
--   * Osobné údaje sa automaticky anonymizujú po 12 mesiacoch (pg_cron).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0) NASTAVENIA – musia sedieť s data.js
-- ---------------------------------------------------------------------
create or replace function public.zub_setting(p_key text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_key
    when 'cancel_hours'         then 24   -- data.js → booking.cancelHoursBefore
    when 'days_ahead'           then 60   -- data.js → booking.daysAhead
    when 'min_hours_ahead'      then 2    -- data.js → booking.minHoursAhead
    when 'retention_months'     then 12   -- data.js → booking.retentionMonths
    when 'slot_minutes'         then 30   -- data.js → booking.slotMinutes
    when 'max_active_per_phone' then 3    -- max. počet aktívnych budúcich žiadostí na 1 telefón
    when 'max_attempts_hour'    then 5    -- „Stratili ste odkaz?“: pokusy za hodinu na 1 kód
  end;
$$;

-- Ordinačné hodiny pre kontrolu v databáze (musia sedieť s data.js → hours).
-- Vráti true, ak termín (začiatok + dĺžka slotu) padne do ordinačných hodín.
create or replace function public.zub_in_hours(p_date date, p_time time)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case extract(isodow from p_date)::int
    when 1 then p_time >= '08:00' and p_time + make_interval(mins => public.zub_setting('slot_minutes')) <= '14:30'
    when 2 then p_time >= '08:00' and p_time + make_interval(mins => public.zub_setting('slot_minutes')) <= '14:30'
    when 3 then p_time >= '13:00' and p_time + make_interval(mins => public.zub_setting('slot_minutes')) <= '18:00'
    when 4 then p_time >= '08:00' and p_time + make_interval(mins => public.zub_setting('slot_minutes')) <= '14:30'
    when 5 then p_time >= '08:00' and p_time + make_interval(mins => public.zub_setting('slot_minutes')) <= '13:00'
    else false
  end;
$$;

-- ---------------------------------------------------------------------
-- 1) Rozšírenia
-- ---------------------------------------------------------------------
create extension if not exists pgcrypto with schema extensions;   -- gen_random_bytes (tajné tokeny)

-- ---------------------------------------------------------------------
-- 2) Tabuľka rezervácií
-- ---------------------------------------------------------------------
create table if not exists public.reservations (
  id                bigint generated always as identity primary key,
  created_at        timestamptz not null default now(),
  service           text        not null check (char_length(service) between 2 and 80),
  date              date        not null,
  time_slot         time        not null check (extract(second from time_slot) = 0),
  name              text        not null check (char_length(name) between 3 and 100),
  phone             text        not null check (char_length(phone) between 6 and 30 and phone ~ '^[+0-9 ()/.-]+$'),
  email             text        not null check (char_length(email) <= 200 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$'),
  new_patient       boolean     not null default false,
  note              text                 check (char_length(note) <= 300),
  status            text        not null default 'pending'
                                check (status in ('pending', 'confirmed', 'rejected', 'cancelled')),
  status_changed_at timestamptz,
  code              text        not null unique check (code ~ '^[A-Z2-9]{6}$'),   -- krátky rezervačný kód
  cancel_token      text        unique check (char_length(cancel_token) >= 32),   -- tajný token v odkaze na zrušenie
  cancelled_at      timestamptz,
  cancelled_by      text        check (cancelled_by in ('patient', 'clinic')),
  cancel_reason     text        check (char_length(cancel_reason) <= 60),
  anonymized_at     timestamptz
);

comment on table  public.reservations is 'Žiadosti o termín z webu. Verejnosť k nim pristupuje iba cez RPC funkcie, čítať a meniť stav smie len admin.';
comment on column public.reservations.status is 'pending = čaká | confirmed = potvrdené | rejected = zamietnuté | cancelled = zrušené';

create index if not exists reservations_date_idx   on public.reservations (date);
create index if not exists reservations_status_idx on public.reservations (status);

-- Jeden čas = jedna aktívna rezervácia (zrušené a zamietnuté slot uvoľnia)
create unique index if not exists reservations_active_slot
  on public.reservations (date, time_slot)
  where status in ('pending', 'confirmed');

-- Pokusy „Stratili ste odkaz?“ (rate limit)
create table if not exists public.cancel_attempts (
  id   bigint generated always as identity primary key,
  code text        not null,
  attempted_at timestamptz not null default now()
);
create index if not exists cancel_attempts_code_idx on public.cancel_attempts (code, attempted_at);

-- ---------------------------------------------------------------------
-- 3) Admini
-- Admin = používateľ zo Supabase Auth, ktorého user_id je v tejto tabuľke.
-- Nestačí byť prihlásený – kto by sa zaregistroval sám, rezervácie neuvidí.
-- ---------------------------------------------------------------------
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------
-- 4) Row Level Security a práva
-- ---------------------------------------------------------------------
alter table public.reservations    enable row level security;
alter table public.admins          enable row level security;   -- bez pravidiel = z webu nedostupné
alter table public.cancel_attempts enable row level security;

revoke all on public.reservations    from anon, authenticated;
revoke all on public.admins          from anon, authenticated;
revoke all on public.cancel_attempts from anon, authenticated;

-- prihlásený admin: čítať všetko, meniť IBA stav (stĺpcové právo)
grant select on public.reservations to authenticated;
grant update (status) on public.reservations to authenticated;

drop policy if exists "admin_cita" on public.reservations;
create policy "admin_cita" on public.reservations
  for select to authenticated using (public.is_admin());

drop policy if exists "admin_meni_stav" on public.reservations;
create policy "admin_meni_stav" on public.reservations
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- pri zmene stavu adminom zapísať čas zmeny (a pri zrušení ambulanciou aj čas zrušenia)
create or replace function public.zub_status_changed()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    new.status_changed_at := now();
    if new.status = 'cancelled' and old.status <> 'cancelled' and new.cancelled_at is null then
      new.cancelled_at := now();
      new.cancelled_by := 'clinic';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists reservations_status_changed on public.reservations;
create trigger reservations_status_changed
  before update on public.reservations
  for each row execute function public.zub_status_changed();

-- ---------------------------------------------------------------------
-- 5) Pomocné funkcie
-- ---------------------------------------------------------------------
-- dnešný dátum a čas v Bratislave
create or replace function public.zub_now()
returns timestamp
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'Europe/Bratislava'); $$;

-- telefón do jednotného tvaru: „+421 904 123 456“ → „0904123456“
create or replace function public.zub_norm_phone(p text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare n text := regexp_replace(coalesce(p, ''), '[^0-9+]', '', 'g');
begin
  if n like '00%' then n := '+' || substr(n, 3); end if;
  if n like '+421%' then n := '0' || substr(n, 5); end if;
  return n;
end;
$$;

-- náhodný rezervačný kód (6 znakov, bez 0/O/1/I)
create or replace function public.zub_new_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea;
  c text;
begin
  loop
    b := extensions.gen_random_bytes(6);
    c := '';
    for i in 0..5 loop
      c := c || substr(alphabet, (get_byte(b, i) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.reservations where code = c);
  end loop;
  return c;
end;
$$;

-- ---------------------------------------------------------------------
-- 6) Verejné RPC funkcie
-- ---------------------------------------------------------------------

-- Vytvorenie žiadosti o termín. Vráti kód a tajný token na zrušenie.
-- Chyby (pole message): invalid_input | invalid_date | invalid_time | slot_taken | too_many
create or replace function public.create_reservation(
  p_service text, p_date date, p_time time, p_name text, p_phone text,
  p_email text, p_new_patient boolean, p_note text default null
)
returns table (code text, token text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_now   timestamp := public.zub_now();
  v_today date := v_now::date;
  v_code  text;
  v_token text;
  v_slot  int := public.zub_setting('slot_minutes');
begin
  -- dátum: od dnes do X dní, pracovný deň, v ordinačných hodinách, správne zarovnaný čas
  if p_date is null or p_time is null then raise exception 'invalid_input'; end if;
  if p_date < v_today or p_date > v_today + public.zub_setting('days_ahead') then raise exception 'invalid_date'; end if;
  if not public.zub_in_hours(p_date, p_time) then raise exception 'invalid_time'; end if;
  if (extract(hour from p_time) * 60 + extract(minute from p_time))::int % v_slot <> 0 then raise exception 'invalid_time'; end if;
  if p_date = v_today and p_time < (v_now + make_interval(hours => public.zub_setting('min_hours_ahead')))::time then
    raise exception 'invalid_time';
  end if;
  if char_length(trim(coalesce(p_name, ''))) < 3 or char_length(public.zub_norm_phone(p_phone)) < 9 then
    raise exception 'invalid_input';
  end if;

  -- ochrana pred zahltením: max. N aktívnych budúcich žiadostí na jedno číslo
  if (select count(*) from public.reservations r
       where public.zub_norm_phone(r.phone) = public.zub_norm_phone(p_phone)
         and r.status in ('pending', 'confirmed') and r.date >= v_today) >= public.zub_setting('max_active_per_phone') then
    raise exception 'too_many';
  end if;

  v_code  := public.zub_new_code();
  v_token := encode(extensions.gen_random_bytes(24), 'hex');   -- 48 znakov

  begin
    insert into public.reservations (service, date, time_slot, name, phone, email, new_patient, note, code, cancel_token)
    values (trim(p_service), p_date, p_time, trim(p_name), trim(p_phone), lower(trim(p_email)),
            coalesce(p_new_patient, false), nullif(trim(coalesce(p_note, '')), ''), v_code, v_token);
  exception
    when unique_violation then raise exception 'slot_taken';
    when check_violation  then raise exception 'invalid_input';
  end;

  return query select v_code, v_token;
end;
$$;

-- Obsadené časy jedného dňa – IBA časy, žiadne osobné údaje.
create or replace function public.get_taken_slots(p_date date)
returns table (time_slot text)
language sql
stable
security definer
set search_path = ''
as $$
  select to_char(r.time_slot, 'HH24:MI')
    from public.reservations r
   where r.date = p_date and r.status in ('pending', 'confirmed')
   order by 1;
$$;

-- Obsadené časy pre rozsah dní (kalendár označí plne obsadené dni). Max. 62 dní.
create or replace function public.get_taken_range(p_from date, p_to date)
returns table (date date, time_slot text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.date, to_char(r.time_slot, 'HH24:MI')
    from public.reservations r
   where r.date between p_from and least(p_to, p_from + 62)
     and r.status in ('pending', 'confirmed')
   order by 1, 2;
$$;

-- Údaje pre stránku zrušenia: iba služba, dátum, čas a stav. Neplatný / starý token = prázdny výsledok.
create or replace function public.get_reservation_by_token(p_token text)
returns table (service text, date date, time_slot text, status text, can_cancel boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select r.service, r.date, to_char(r.time_slot, 'HH24:MI'), r.status,
         r.status in ('pending', 'confirmed')
           and (r.date + r.time_slot) - public.zub_now() >= make_interval(hours => public.zub_setting('cancel_hours'))
    from public.reservations r
   where p_token is not null and char_length(p_token) >= 32
     and r.cancel_token = p_token
     and r.date >= public.zub_now()::date
     and r.anonymized_at is null;
$$;

-- Zrušenie pacientom. Vráti: 'ok' | 'too_late' | 'already' | 'invalid'
create or replace function public.cancel_reservation(p_token text, p_reason text default null)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare r public.reservations%rowtype;
begin
  if p_token is null or char_length(p_token) < 32 then return 'invalid'; end if;
  select * into r from public.reservations
   where cancel_token = p_token and date >= public.zub_now()::date and anonymized_at is null
   for update;
  if not found then return 'invalid'; end if;
  if r.status = 'cancelled' then return 'already'; end if;
  if r.status not in ('pending', 'confirmed') then return 'invalid'; end if;
  if (r.date + r.time_slot) - public.zub_now() < make_interval(hours => public.zub_setting('cancel_hours')) then
    return 'too_late';
  end if;
  update public.reservations
     set status = 'cancelled', cancelled_at = now(), cancelled_by = 'patient',
         cancel_reason = left(nullif(trim(coalesce(p_reason, '')), ''), 60)
   where id = r.id;
  return 'ok';
end;
$$;

-- „Stratili ste odkaz?“ – kód + telefón. Ak sedia oba, vráti token (inak null).
-- Max. 5 pokusov za hodinu na jeden kód (chyba 'rate_limited').
create or replace function public.find_reservation(p_code text, p_phone text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_code  text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
  v_token text;
begin
  if v_code !~ '^[A-Z2-9]{6}$' then return null; end if;
  if (select count(*) from public.cancel_attempts
       where code = v_code and attempted_at > now() - interval '1 hour') >= public.zub_setting('max_attempts_hour') then
    raise exception 'rate_limited';
  end if;
  insert into public.cancel_attempts (code) values (v_code);

  select r.cancel_token into v_token
    from public.reservations r
   where r.code = v_code
     and public.zub_norm_phone(r.phone) = public.zub_norm_phone(p_phone)
     and r.date >= public.zub_now()::date
     and r.anonymized_at is null;
  return v_token;
end;
$$;

-- ---------------------------------------------------------------------
-- 7) Kto smie čo volať
-- ---------------------------------------------------------------------
revoke all on function public.zub_setting(text)              from public, anon, authenticated;
revoke all on function public.zub_in_hours(date, time)       from public, anon, authenticated;
revoke all on function public.zub_now()                      from public, anon, authenticated;
revoke all on function public.zub_norm_phone(text)           from public, anon, authenticated;
revoke all on function public.zub_new_code()                 from public, anon, authenticated;
revoke all on function public.zub_status_changed()           from public, anon, authenticated;

revoke all on function public.is_admin()                                   from public;
revoke all on function public.create_reservation(text, date, time, text, text, text, boolean, text) from public;
revoke all on function public.get_taken_slots(date)                        from public;
revoke all on function public.get_taken_range(date, date)                  from public;
revoke all on function public.get_reservation_by_token(text)               from public;
revoke all on function public.cancel_reservation(text, text)               from public;
revoke all on function public.find_reservation(text, text)                 from public;

grant execute on function public.is_admin()                                   to anon, authenticated;
grant execute on function public.create_reservation(text, date, time, text, text, text, boolean, text) to anon, authenticated;
grant execute on function public.get_taken_slots(date)                        to anon, authenticated;
grant execute on function public.get_taken_range(date, date)                  to anon, authenticated;
grant execute on function public.get_reservation_by_token(text)               to anon, authenticated;
grant execute on function public.cancel_reservation(text, text)               to anon, authenticated;
grant execute on function public.find_reservation(text, text)                 to anon, authenticated;

-- ---------------------------------------------------------------------
-- 8) Automatická anonymizácia (GDPR) – každú noc o 3:15 UTC
-- Rezerváciám, ktorých termín bol pred viac ako 12 mesiacmi, vymaže osobné údaje.
-- Ostane len služba, dátum, čas a stav (štatistika bez možnosti určiť pacienta).
-- ---------------------------------------------------------------------
create or replace function public.anonymize_old_reservations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare n integer;
begin
  update public.reservations
     set name = 'Anonymizované', phone = '000000000', email = 'anonymizovane@invalid.invalid',
         note = null, cancel_reason = null, cancel_token = null, anonymized_at = now()
   where anonymized_at is null
     and date < (public.zub_now()::date - make_interval(months => public.zub_setting('retention_months')));
  get diagnostics n = row_count;
  delete from public.cancel_attempts where attempted_at < now() - interval '1 day';
  return n;
end;
$$;
revoke all on function public.anonymize_old_reservations() from public, anon, authenticated;

-- Naplánovanie cez pg_cron (Supabase → Integrations → Cron → Enable). Ak pg_cron nie je zapnutý,
-- táto časť sa preskočí – spustite potom skript znova.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'zub-anonymizacia';
    perform cron.schedule('zub-anonymizacia', '15 3 * * *', 'select public.anonymize_old_reservations()');
    raise notice 'Anonymizácia naplánovaná (pg_cron).';
  else
    raise notice 'pg_cron nie je zapnutý – anonymizácia NIE JE naplánovaná. Zapnite Cron a spustite skript znova.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 9) Pridanie admina (spustite ZVLÁŠŤ po vytvorení používateľa v Authentication → Users)
-- ---------------------------------------------------------------------
-- insert into public.admins (user_id)
-- select id from auth.users where email = 'lekarka@example.sk'
-- on conflict do nothing;
