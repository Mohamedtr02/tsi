-- Après schema.sql sur Supabase
create table public.tsi_refresh (
 recipient uuid primary key,
 stamp timestamptz not null default now()
);
alter table public.tsi_refresh enable row level security;
revoke all on public.tsi_refresh from public, anon, authenticated;
grant select on public.tsi_refresh to authenticated;
create function public.tsi_active() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from tsi.members where id=auth.uid() and state='Actif')
$$;
revoke all on function public.tsi_active() from public;
grant execute on function public.tsi_active() to authenticated;
create policy read_refresh on public.tsi_refresh for select to authenticated using (
 recipient=auth.uid() or (recipient='00000000-0000-0000-0000-000000000000' and public.tsi_active()));
alter publication supabase_realtime add table public.tsi_refresh;
create function tsi.refresh() returns trigger language plpgsql security definer set search_path='' as $$
declare r uuid:='00000000-0000-0000-0000-000000000000'; a uuid;
begin
 if tg_table_name='items' then
 if coalesce(new.kind,old.kind)='Message' then
 r:=coalesce(new.target,old.target); a:=coalesce(new.author,old.author);
 elsif coalesce(new.kind,old.kind)='Signalement' then return null; end if;
 elsif tg_table_name='members' then r:=new.id;
 elsif tg_table_name='actions' and coalesce(new.kind,old.kind)='save' then r:=auth.uid();
 end if;
 insert into public.tsi_refresh(recipient) select distinct v from unnest(array[r,a]) v where v is not null order by v
 on conflict(recipient) do update set stamp=clock_timestamp();
 return null;
end $$;
create trigger notify_items after insert or update or delete on tsi.items for each row execute function tsi.refresh();
create trigger notify_actions after insert or update or delete on tsi.actions for each row execute function tsi.refresh();
create trigger notify_members after update of state,privilege on tsi.members for each row execute function tsi.refresh();
