-- Συνημμένα: υπεύθυνες δηλώσεις κτηνοτρόφων (ανά όχημα), υπογραφή και σφραγίδα εμπόρου.
-- Τα αρχεία αποθηκεύονται στο Storage (ιδιωτικό bucket "attachments", φάκελος ανά κωδικό αίτησης),
-- η αίτηση κρατά μόνο τις διαδρομές τους. Ο ανώνυμος επισκέπτης μπορεί μόνο να ανεβάσει (όχι να διαβάσει/αλλάξει).

alter table public.requests add column if not exists files jsonb not null default '{}'::jsonb;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 8388608, array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = 8388608,
      allowed_mime_types = array['application/pdf','image/jpeg','image/png','image/webp'];

drop policy if exists attachments_public_insert on storage.objects;
create policy attachments_public_insert on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'attachments'
              and name ~ '^KEF-[0-9]{6}-[A-Z0-9]{4}/[a-z0-9-]+\.(pdf|jpg|jpeg|png|webp)$');
drop policy if exists attachments_admin_select on storage.objects;
create policy attachments_admin_select on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and public.is_admin());
drop policy if exists attachments_admin_delete on storage.objects;
create policy attachments_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and public.is_admin());

-- Έλεγχος συνημμένων στις δημόσιες υποβολές: υπογραφή υποχρεωτική, υπεύθυνη δήλωση ανά όχημα υποχρεωτική,
-- σφραγίδα προαιρετική· κάθε διαδρομή πρέπει να ανήκει στον φάκελο της αίτησης και το αρχείο να έχει ανέβει.
create or replace function public.requests_prepare() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  s       jsonb;
  st      jsonb := '{"done":false,"at":"","ref":"","by":""}'::jsonb;
  td      date := public.today_athens();
  lead    integer; horizon integer; auto boolean;
  recent  integer;
  is_adm  boolean := public.is_admin();
  p       text; e jsonb;
  pat     text;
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

    -- συνημμένα
    pat := '^' || new.code || '/[a-z0-9-]+\.(pdf|jpg|jpeg|png|webp)$';
    if jsonb_typeof(new.files) <> 'object' or length(new.files::text) > 4000 then raise exception 'BAD_FILES'; end if;
    p := new.files #>> '{signature,path}';
    if p is null or p !~ pat or not exists (select 1 from storage.objects o where o.bucket_id = 'attachments' and o.name = p) then
      raise exception 'MISSING_SIGNATURE';
    end if;
    p := new.files #>> '{stamp,path}';
    if p is not null and (p !~ pat or not exists (select 1 from storage.objects o where o.bucket_id = 'attachments' and o.name = p)) then
      raise exception 'BAD_STAMP';
    end if;
    for e in select * from jsonb_array_elements(new.vehicles) loop
      p := e #>> '{declaration,path}';
      if p is null or p !~ pat or not exists (select 1 from storage.objects o where o.bucket_id = 'attachments' and o.name = p) then
        raise exception 'MISSING_DECLARATION';
      end if;
    end loop;
    -- μόνο μεταδεδομένα αρχείων (όχι ενσωματωμένο περιεχόμενο)
    new.files := jsonb_strip_nulls(jsonb_build_object(
      'signature', (new.files->'signature') - 'data',
      'stamp',     case when new.files ? 'stamp' and jsonb_typeof(new.files->'stamp') = 'object' then (new.files->'stamp') - 'data' else null end));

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
    select jsonb_agg(x || jsonb_build_object(
        'declaration', case when jsonb_typeof(x->'declaration') = 'object' then (x->'declaration') - 'data' else null end,
        'sheepGoats', greatest(0, coalesce(nullif(x->>'sheepGoats','')::int, 0)),
        'lambsKids',  greatest(0, coalesce(nullif(x->>'lambsKids','')::int, 0)),
        'total',      greatest(0, coalesce(nullif(x->>'sheepGoats','')::int, 0)) + greatest(0, coalesce(nullif(x->>'lambsKids','')::int, 0)),
        'stages',     jsonb_build_object('arrival', st, 'loading', st, 'departure', st)))
      into new.vehicles
      from jsonb_array_elements(new.vehicles) x;
  end if;

  if tg_op = 'UPDATE' then
    new.updated_at := now();
    new.code := old.code;
    new.created_at := old.created_at;
  end if;

  select jsonb_build_object(
      'vehicles',   count(*),
      'sheepGoats', coalesce(sum(coalesce(nullif(x->>'sheepGoats','')::int, 0)), 0),
      'lambsKids',  coalesce(sum(coalesce(nullif(x->>'lambsKids','')::int, 0)), 0),
      'animals',    coalesce(sum(coalesce(nullif(x->>'sheepGoats','')::int, 0) + coalesce(nullif(x->>'lambsKids','')::int, 0)), 0))
    into new.totals
    from jsonb_array_elements(new.vehicles) x;
  return new;
end $$;
revoke execute on function public.requests_prepare() from public, anon, authenticated;
