-- Compleanni: ricorda quali feste sono già state messe in lista (e con quante pizze)
create table if not exists public.birthday_orders (
  event_uid      text primary key,
  event_date     date not null,
  title          text,
  kids           integer,
  special_kids   integer,
  pizzas         integer not null default 0,
  special_pizzas integer not null default 0,
  added_by       text,
  added_at       timestamptz not null default now()
);
alter table public.birthday_orders enable row level security;
drop policy if exists staff_all on public.birthday_orders;
create policy staff_all on public.birthday_orders for all to authenticated using (public.is_allowed()) with check (public.is_allowed());

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.birthday_orders; exception when duplicate_object then null; end;
  end if;
end $$;
