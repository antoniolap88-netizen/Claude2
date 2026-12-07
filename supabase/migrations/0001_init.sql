-- Lista spesa Bowling Lucca – schema
-- Accesso: ogni telefono fa un login anonimo Supabase; la funzione /api/unlock
-- (che conosce APP_PIN) registra l'utente in `devices`. Le policy RLS consentono
-- l'accesso ai dati solo agli utenti registrati.

create table if not exists public.devices (
  user_id    uuid primary key,
  staff_name text,
  created_at timestamptz not null default now()
);
alter table public.devices enable row level security;
-- nessuna policy: solo il service role (funzione /api/unlock) ci scrive

create or replace function public.is_allowed() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.devices where user_id = auth.uid());
$$;

create table if not exists public.catalog_items (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (btrim(name) <> ''),
  emoji        text not null default '🛒',
  category     text not null default 'cucina' check (category in ('cucina','bar','pulizia')),
  default_unit text not null default 'pz' check (default_unit in ('pz','kg','L','buste','cartoni','sacchetti','scatole','pacchi')),
  use_count    integer not null default 0,
  created_by   text,
  created_at   timestamptz not null default now()
);
create unique index if not exists catalog_items_name_key on public.catalog_items (lower(name));

create table if not exists public.trips (
  id         uuid primary key default gen_random_uuid(),
  closed_at  timestamptz not null default now(),
  closed_by  text,
  item_count integer not null default 0
);

create table if not exists public.list_items (
  id         uuid primary key default gen_random_uuid(),
  catalog_id uuid references public.catalog_items(id) on delete set null,
  name       text not null,
  emoji      text not null default '🛒',
  category   text not null default 'cucina' check (category in ('cucina','bar','pulizia')),
  qty        numeric check (qty is null or qty > 0),
  unit       text not null default 'pz' check (unit in ('pz','kg','L','buste','cartoni','sacchetti','scatole','pacchi')),
  note       text,
  urgency    text not null default 'normal' check (urgency in ('urgent','date','normal')),
  due_date   date,
  added_by   text[] not null default '{}',
  status     text not null default 'active' check (status in ('active','bought')),
  taken      boolean not null default false,
  taken_by   text,
  taken_at   timestamptz,
  trip_id    uuid references public.trips(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((urgency = 'date') = (due_date is not null))
);
-- niente doppioni nella lista attiva
create unique index if not exists list_items_active_name on public.list_items (lower(name)) where status = 'active';
create index if not exists list_items_trip on public.list_items (trip_id);

-- ── RLS ──
alter table public.catalog_items enable row level security;
alter table public.list_items    enable row level security;
alter table public.trips         enable row level security;

drop policy if exists staff_all on public.catalog_items;
drop policy if exists staff_all on public.list_items;
drop policy if exists staff_all on public.trips;
create policy staff_all on public.catalog_items for all to authenticated using (public.is_allowed()) with check (public.is_allowed());
create policy staff_all on public.list_items    for all to authenticated using (public.is_allowed()) with check (public.is_allowed());
create policy staff_all on public.trips         for all to authenticated using (public.is_allowed()) with check (public.is_allowed());

-- ── Helpers ──
create or replace function public.urgency_key(u text, d date) returns text
language sql immutable as $$
  select case when u = 'urgent' then '0'
              when u = 'date' and d is not null then '1-' || to_char(d, 'YYYY-MM-DD')
              else '2' end;
$$;

create or replace function public.merge_notes(a text, b text) returns text
language sql immutable as $$
  with parts as (
    select btrim(p) as p, ord
    from unnest(string_to_array(coalesce(a, '') || ',' || coalesce(b, ''), ',')) with ordinality as t(p, ord)
    where btrim(p) <> ''
  ), uniq as (
    select distinct on (lower(p)) p, ord from parts order by lower(p), ord
  )
  select nullif(string_agg(p, ', ' order by ord), '') from uniq;
$$;

create or replace function public.qty_label(q numeric, u text) returns text
language sql immutable as $$
  select replace(trim_scale(round(q, 2))::text, '.', ',') || ' ' ||
    case when q = 1 then case u when 'buste' then 'busta' when 'cartoni' then 'cartone' when 'sacchetti' then 'sacchetto'
                                when 'scatole' then 'scatola' when 'pacchi' then 'pacco' else u end
         else u end;
$$;

-- ── Aggiunta (con fusione dei doppioni) ──
-- Stessa logica di mergeIntoExisting() in src/lib/logic.ts
create or replace function public.add_item(
  p_name text, p_added_by text,
  p_qty numeric default 1, p_unit text default null, p_note text default null,
  p_urgency text default 'normal', p_due_date date default null,
  p_emoji text default null, p_category text default null
) returns public.list_items
language plpgsql security invoker set search_path = public as $$
declare
  v_name text := regexp_replace(btrim(p_name), '\s+', ' ', 'g');
  v_cat  catalog_items;
  v_item list_items;
  v_unit text;
  v_win  boolean;
begin
  if v_name = '' then raise exception 'Nome vuoto'; end if;
  if p_urgency = 'date' and p_due_date is null then p_urgency := 'normal'; end if;
  if p_urgency <> 'date' then p_due_date := null; end if;
  p_note := nullif(btrim(p_note), '');

  -- catalogo: crea al volo se manca, altrimenti conta la richiesta
  insert into catalog_items (name, emoji, category, default_unit, use_count, created_by)
  values (v_name, coalesce(p_emoji, '🛒'), coalesce(p_category, 'cucina'), coalesce(p_unit, 'pz'), 1, p_added_by)
  on conflict ((lower(name))) do update set use_count = catalog_items.use_count + 1
  returning * into v_cat;

  v_unit := coalesce(p_unit, v_cat.default_unit);

  loop
    select * into v_item from list_items
     where status = 'active' and lower(name) = lower(v_cat.name) for update;

    if not found then
      begin
        insert into list_items (catalog_id, name, emoji, category, qty, unit, note, urgency, due_date, added_by)
        values (v_cat.id, v_cat.name, v_cat.emoji, v_cat.category, p_qty, v_unit, p_note, p_urgency, p_due_date,
                case when p_added_by is null then '{}'::text[] else array[p_added_by] end)
        returning * into v_item;
        return v_item;
      exception when unique_violation then
        -- qualcun altro l'ha appena aggiunto: riprova e fondi
      end;
    else
      if p_qty is not null then
        if v_item.qty is null then
          v_item.qty := p_qty; v_item.unit := v_unit;
        elsif v_item.unit = v_unit then
          v_item.qty := v_item.qty + p_qty;
        else
          v_item.note := merge_notes(v_item.note, '+ ' || case when v_unit = 'pz' then 'x' || replace(trim_scale(round(p_qty, 2))::text, '.', ',')
                                                               else qty_label(p_qty, v_unit) end);
        end if;
      end if;
      v_win := urgency_key(p_urgency, p_due_date) < urgency_key(v_item.urgency, v_item.due_date);
      update list_items set
        qty = v_item.qty,
        unit = v_item.unit,
        note = merge_notes(v_item.note, p_note),
        urgency  = case when v_win then p_urgency  else urgency  end,
        due_date = case when v_win then p_due_date else due_date end,
        added_by = case when p_added_by is null or p_added_by = any(added_by) then added_by else added_by || p_added_by end,
        taken = false, taken_by = null, taken_at = null,
        updated_at = now()
      where id = v_item.id
      returning * into v_item;
      return v_item;
    end if;
  end loop;
end;
$$;

-- ── Chiudi spesa: le voci prese vanno nello storico, le altre restano ──
create or replace function public.close_trip(p_closed_by text) returns public.trips
language plpgsql security invoker set search_path = public as $$
declare
  v_trip trips;
  v_n    integer;
begin
  perform 1 from list_items where status = 'active' and taken for update;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'Nessuna voce presa'; end if;
  insert into trips (closed_by, item_count) values (p_closed_by, v_n) returning * into v_trip;
  update list_items set status = 'bought', trip_id = v_trip.id, updated_at = now()
   where status = 'active' and taken;
  return v_trip;
end;
$$;

grant execute on function public.add_item(text, text, numeric, text, text, text, date, text, text) to authenticated;
grant execute on function public.close_trip(text) to authenticated;
grant execute on function public.is_allowed() to authenticated;
revoke execute on function public.add_item(text, text, numeric, text, text, text, date, text, text) from anon, public;
revoke execute on function public.close_trip(text) from anon, public;

-- ── Realtime ──
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.list_items;    exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.catalog_items; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.trips;         exception when duplicate_object then null; end;
  end if;
end $$;
