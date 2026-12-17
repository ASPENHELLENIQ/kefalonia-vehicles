-- Υπογραφή ΚΑΙ σφραγίδα υποχρεωτικές· οι δημόσιες υποβολές περνούν μόνο από τη συνάρτηση verify-request
-- (που ελέγχει τις υπεύθυνες δηλώσεις στο gov.gr), όχι με απευθείας insert· η ίδια υπεύθυνη δήλωση
-- (κωδικός gov.gr ή αποτύπωμα αρχείου) δεν γίνεται δεκτή σε δεύτερη ενεργή αίτηση.

drop policy if exists requests_public_insert on public.requests;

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
  gc      text; sh text; dup integer;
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
       or jsonb_array_length(new.vehicles) > 10 or length(new.vehicles::text) > 60000 then raise exception 'BAD_VEHICLES'; end if;
    if new.arrival_date < td + lead or new.arrival_date > td + horizon then raise exception 'BAD_DATE'; end if;
    select count(*) into recent from public.requests
      where trader->>'afm' = new.trader->>'afm' and created_at > now() - interval '24 hours';
    if recent >= 20 then raise exception 'RATE_LIMIT'; end if;

    -- συνημμένα: υπογραφή + σφραγίδα υποχρεωτικές, δήλωση ανά όχημα υποχρεωτική, όλα ανεβασμένα στον φάκελο της αίτησης
    pat := '^' || new.code || '/[a-z0-9-]+\.(pdf|jpg|jpeg|png|webp)$';
    if jsonb_typeof(new.files) <> 'object' or length(new.files::text) > 4000 then raise exception 'BAD_FILES'; end if;
    p := new.files #>> '{signature,path}';
    if p is null or p !~ pat or not exists (select 1 from storage.objects o where o.bucket_id = 'attachments' and o.name = p) then
      raise exception 'MISSING_SIGNATURE';
    end if;
    p := new.files #>> '{stamp,path}';
    if p is null or p !~ pat or not exists (select 1 from storage.objects o where o.bucket_id = 'attachments' and o.name = p) then
      raise exception 'MISSING_STAMP';
    end if;
    for e in select * from jsonb_array_elements(new.vehicles) loop
      p := e #>> '{declaration,path}';
      if p is null or p !~ pat or p !~ '\.pdf$' or not exists (select 1 from storage.objects o where o.bucket_id = 'attachments' and o.name = p) then
        raise exception 'MISSING_DECLARATION';
      end if;
      -- η ίδια δήλωση σε άλλη ενεργή αίτηση;
      gc := nullif(e #>> '{declaration,govCode}', '');
      sh := nullif(e #>> '{declaration,sha256}', '');
      if gc is not null or sh is not null then
        select count(*) into dup from public.requests r, jsonb_array_elements(r.vehicles) x
          where r.code <> new.code and r.status in ('submitted','approved','completed')
            and ((gc is not null and x #>> '{declaration,govCode}' = gc) or (sh is not null and x #>> '{declaration,sha256}' = sh));
        if dup > 0 then raise exception 'DECLARATION_REUSED'; end if;
      end if;
    end loop;
    -- η ίδια δήλωση δύο φορές μέσα στην αίτηση;
    select count(*) - count(distinct coalesce(x #>> '{declaration,govCode}', x #>> '{declaration,sha256}')) into dup
      from jsonb_array_elements(new.vehicles) x where coalesce(x #>> '{declaration,govCode}', x #>> '{declaration,sha256}') is not null;
    if dup > 0 then raise exception 'DECLARATION_REUSED'; end if;

    new.files := jsonb_strip_nulls(jsonb_build_object(
      'signature', (new.files->'signature') - 'data',
      'stamp',     (new.files->'stamp') - 'data'));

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
        'declaration', (x->'declaration') - 'data',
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
