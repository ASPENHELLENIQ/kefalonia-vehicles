-- Δήλωση οχημάτων μεταφοράς ζώντων ζώων – Π.Ε. Κεφαλληνίας & Ιθάκης
-- Αρχικό σχήμα βάσης (Supabase / PostgreSQL)

create extension if not exists pgcrypto;

-- ---------- βοηθητικές συναρτήσεις ----------
create or replace function public.now_iso() returns text
language sql stable as $$
  select to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
$$;

create or replace function public.today_athens() returns date
language sql stable as $$
  select (now() at time zone 'Europe/Athens')::date;
$$;

-- ---------- διαχειριστές ----------
create table public.admin_profiles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  name       text not null default '',
  created_at timestamptz not null default now(),
  created_by text not null default ''
);
alter table public.admin_profiles enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select true from public.admin_profiles where user_id = auth.uid()), false);
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

create policy admin_profiles_select on public.admin_profiles
  for select to authenticated using (public.is_admin());

-- ---------- ρυθμίσεις (μία γραμμή) ----------
create table public.settings (
  id         integer primary key default 1 check (id = 1),
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text not null default ''
);
alter table public.settings enable row level security;
create policy settings_admin_select on public.settings for select to authenticated using (public.is_admin());
create policy settings_admin_insert on public.settings for insert to authenticated with check (public.is_admin());
create policy settings_admin_update on public.settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

insert into public.settings (id, data) values (1, '{
  "orgUnit": "Π.Ε. Κεφαλληνίας & Ιθάκης · Δ/νση Αγροτικής Οικονομίας & Κτηνιατρικής",
  "protocolEmail": "", "ccEmails": "",
  "defaultCapacity": 6, "minLeadDays": 1, "horizonDays": 60, "autoApprove": false,
  "contactPhone": "26713 60530", "contactNote": "Διοικητήριο, Αργοστόλι 28100",
  "operatorName": "ASPEN HELLENiQ INNOVATIONS ΙΚΕ", "logo": "",
  "routes": [
    {"id":"a1","kind":"arrival","from":"Κυλλήνη","to":"Πόρος Κεφαλονιάς","company":"Levante Ferries"},
    {"id":"a2","kind":"arrival","from":"Κυλλήνη","to":"Αργοστόλι","company":"Levante Ferries"},
    {"id":"a3","kind":"arrival","from":"Πάτρα","to":"Σάμη","company":"Levante Ferries"},
    {"id":"a4","kind":"arrival","from":"Αστακός","to":"Σάμη","company":"Ionion Pelagos"},
    {"id":"a5","kind":"arrival","from":"Αστακός","to":"Πισαετός Ιθάκης","company":"Ionion Pelagos"},
    {"id":"a6","kind":"arrival","from":"Νυδρί Λευκάδας","to":"Φισκάρδο","company":"West Ferry (εποχικό)"},
    {"id":"d1","kind":"departure","from":"Πόρος Κεφαλονιάς","to":"Κυλλήνη","company":"Levante Ferries"},
    {"id":"d2","kind":"departure","from":"Αργοστόλι","to":"Κυλλήνη","company":"Levante Ferries"},
    {"id":"d3","kind":"departure","from":"Σάμη","to":"Πάτρα","company":"Levante Ferries"},
    {"id":"d4","kind":"departure","from":"Σάμη","to":"Αστακός","company":"Ionion Pelagos"},
    {"id":"d5","kind":"departure","from":"Πισαετός Ιθάκης","to":"Αστακός","company":"Ionion Pelagos"},
    {"id":"d6","kind":"departure","from":"Φισκάρδο","to":"Νυδρί Λευκάδας","company":"West Ferry (εποχικό)"}
  ]
}'::jsonb);

-- δημόσιες ρυθμίσεις (χωρίς τις κοινοποιήσεις)
create or replace function public.public_settings() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select data - 'ccEmails' from public.settings where id = 1), '{}'::jsonb);
$$;
grant execute on function public.public_settings() to anon, authenticated;

-- ---------- θέσεις ανά ημέρα ----------
create table public.capacity (
  date       date primary key,
  capacity   integer not null default 0 check (capacity >= 0),
  closed     boolean not null default false,
  note       text not null default '',
  updated_at timestamptz not null default now(),
  updated_by text not null default ''
);
alter table public.capacity enable row level security;
create policy capacity_select on public.capacity for select to anon, authenticated using (true);
create policy capacity_admin_all on public.capacity for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- αιτήσεις ----------
create table public.requests (
  code           text primary key,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  status         text not null default 'submitted' check (status in ('submitted','approved','rejected','cancelled','completed')),
  arrival_date   date not null,
  trader         jsonb not null,
  vehicles       jsonb not null,
  totals         jsonb not null default '{}'::jsonb,
  history        jsonb not null default '[]'::jsonb,
  admin_note     text not null default '',
  reject_reason  text not null default '',
  protocol_email jsonb not null default '{"status":"pending","sentAt":"","by":""}'::jsonb,
  source         text not null default 'web',
  demo           boolean not null default false,
  afm            text generated always as (trader->>'afm') stored,
  vehicle_count  integer generated always as (jsonb_array_length(vehicles)) stored
);
create index requests_arrival_idx on public.requests (arrival_date);
create index requests_status_idx on public.requests (status);
create index requests_afm_idx on public.requests (afm);
create index requests_created_idx on public.requests (created_at);
alter table public.requests enable row level security;
create policy requests_public_insert on public.requests for insert to anon, authenticated with check (true);
create policy requests_admin_all on public.requests for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- προετοιμασία/έλεγχος κάθε αίτησης (ιδίως των δημόσιων υποβολών)
create or replace function public.requests_prepare() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  s       jsonb;
  st      jsonb := '{"done":false,"at":"","ref":"","by":""}'::jsonb;
  td      date := public.today_athens();
  lead    integer; horizon integer; auto boolean;
  recent  integer;
  is_adm  boolean := public.is_admin();
begin
  select data into s from public.settings where id = 1;
  lead    := coalesce((s->>'minLeadDays')::int, 1);
  horizon := coalesce((s->>'horizonDays')::int, 60);
  auto    := coalesce((s->>'autoApprove')::boolean, false);

  if tg_op = 'INSERT' and not is_adm then
    if new.code !~ '^KEF-[0-9]{6}-[A-Z0-9]{4}$' then raise exception 'BAD_CODE'; end if;
    if coalesce(new.trader->>'afm','') !~ '^[0-9]{9}$' then raise exception 'BAD_AFM'; end if;
    if coalesce(new.trader->>'email','') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$' then raise exception 'BAD_EMAIL'; end if;
    if length(coalesce(new.trader->>'name','')) < 2 or length(new.trader::text) > 2000 then raise exception 'BAD_TRADER'; end if;
    if jsonb_typeof(new.vehicles) <> 'array' or jsonb_array_length(new.vehicles) < 1
       or jsonb_array_length(new.vehicles) > 10 or length(new.vehicles::text) > 40000 then raise exception 'BAD_VEHICLES'; end if;
    if new.arrival_date < td + lead or new.arrival_date > td + horizon then raise exception 'BAD_DATE'; end if;
    select count(*) into recent from public.requests
      where trader->>'afm' = new.trader->>'afm' and created_at > now() - interval '24 hours';
    if recent >= 20 then raise exception 'RATE_LIMIT'; end if;

    new.status         := case when auto then 'approved' else 'submitted' end;
    new.created_at     := now();
    new.updated_at     := now();
    new.admin_note     := '';
    new.reject_reason  := '';
    new.demo           := false;
    new.source         := 'web';
    new.protocol_email := '{"status":"pending","sentAt":"","by":""}'::jsonb;
    new.history        := jsonb_build_array(jsonb_build_object('at', public.now_iso(), 'by', 'έμπορος', 'action', 'Υποβολή αίτησης', 'note', ''));
    if auto then
      new.history := new.history || jsonb_build_array(jsonb_build_object('at', public.now_iso(), 'by', 'σύστημα', 'action', 'Αυτόματη έγκριση', 'note', 'Υπήρχαν διαθέσιμες θέσεις'));
    end if;
    select jsonb_agg(e || jsonb_build_object(
        'sheepGoats', greatest(0, coalesce(nullif(e->>'sheepGoats','')::int, 0)),
        'lambsKids',  greatest(0, coalesce(nullif(e->>'lambsKids','')::int, 0)),
        'total',      greatest(0, coalesce(nullif(e->>'sheepGoats','')::int, 0)) + greatest(0, coalesce(nullif(e->>'lambsKids','')::int, 0)),
        'stages',     jsonb_build_object('arrival', st, 'loading', st, 'departure', st)))
      into new.vehicles
      from jsonb_array_elements(new.vehicles) e;
  end if;

  if tg_op = 'UPDATE' then
    new.updated_at := now();
    new.code := old.code;
    new.created_at := old.created_at;
  end if;

  select jsonb_build_object(
      'vehicles',   count(*),
      'sheepGoats', coalesce(sum(coalesce(nullif(e->>'sheepGoats','')::int, 0)), 0),
      'lambsKids',  coalesce(sum(coalesce(nullif(e->>'lambsKids','')::int, 0)), 0),
      'animals',    coalesce(sum(coalesce(nullif(e->>'sheepGoats','')::int, 0) + coalesce(nullif(e->>'lambsKids','')::int, 0)), 0))
    into new.totals
    from jsonb_array_elements(new.vehicles) e;
  return new;
end $$;

-- έλεγχος χωρητικότητας (με κλείδωμα ανά ημέρα, ώστε δύο ταυτόχρονες υποβολές να μη ξεπεράσουν τις θέσεις)
create or replace function public.requests_capacity() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  cap integer; used integer; dflt integer; c public.capacity%rowtype;
begin
  if new.status not in ('submitted','approved','completed') then return new; end if;
  if tg_op = 'UPDATE' and old.status in ('submitted','approved','completed')
     and old.arrival_date = new.arrival_date
     and jsonb_array_length(old.vehicles) >= jsonb_array_length(new.vehicles) then
    return new;
  end if;
  if tg_op = 'UPDATE' and public.is_admin() then return new; end if;  -- ο διαχειριστής μπορεί να υπερβεί συνειδητά
  perform pg_advisory_xact_lock(hashtext('capacity:' || new.arrival_date::text));
  select coalesce((data->>'defaultCapacity')::int, 0) into dflt from public.settings where id = 1;
  select * into c from public.capacity where date = new.arrival_date;
  if found then cap := case when c.closed then 0 else c.capacity end; else cap := coalesce(dflt, 0); end if;
  select coalesce(sum(jsonb_array_length(vehicles)), 0) into used from public.requests
    where arrival_date = new.arrival_date and status in ('submitted','approved','completed') and code <> new.code;
  if used + jsonb_array_length(new.vehicles) > cap then
    raise exception 'CAPACITY_EXCEEDED' using detail = format('%s/%s', used, cap);
  end if;
  return new;
end $$;

create trigger a_requests_prepare before insert or update on public.requests
  for each row execute function public.requests_prepare();
create trigger b_requests_capacity before insert or update on public.requests
  for each row execute function public.requests_capacity();

-- ---------- δημόσιες κλήσεις (RPC) ----------
create or replace function public.get_usage(p_from date, p_to date)
returns table(date date, used integer)
language sql stable security definer set search_path = public as $$
  select arrival_date, sum(jsonb_array_length(vehicles))::int
    from public.requests
   where arrival_date between p_from and p_to and status in ('submitted','approved','completed')
   group by arrival_date;
$$;
grant execute on function public.get_usage(date, date) to anon, authenticated;

create or replace function public.lookup_request(p_code text, p_afm text)
returns setof public.requests
language sql stable security definer set search_path = public as $$
  select * from public.requests
   where code = upper(regexp_replace(p_code, '\s', '', 'g')) and trader->>'afm' = trim(p_afm)
   limit 1;
$$;
grant execute on function public.lookup_request(text, text) to anon, authenticated;

create or replace function public.cancel_request(p_code text, p_afm text)
returns setof public.requests
language plpgsql security definer set search_path = public as $$
declare r public.requests%rowtype;
begin
  select * into r from public.requests
   where code = upper(regexp_replace(p_code, '\s', '', 'g')) and trader->>'afm' = trim(p_afm);
  if not found then raise exception 'NOT_FOUND'; end if;
  if r.status not in ('submitted','approved') then raise exception 'NOT_CANCELLABLE'; end if;
  if r.arrival_date < public.today_athens() then raise exception 'PAST'; end if;
  update public.requests
     set status = 'cancelled',
         history = history || jsonb_build_array(jsonb_build_object('at', public.now_iso(), 'by', 'έμπορος', 'action', 'Ακύρωση από τον έμπορο', 'note', ''))
   where code = r.code;
  return query select * from public.requests where code = r.code;
end $$;
grant execute on function public.cancel_request(text, text) to anon, authenticated;

-- ---------- ζωντανές ενημερώσεις ----------
alter publication supabase_realtime add table public.requests, public.capacity, public.settings;
