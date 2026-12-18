create table tsi.general_messages(
 id uuid primary key default gen_random_uuid(), author uuid not null references tsi.members on delete cascade,
 body text not null check(length(trim(body)) between 1 and 2000),
 created timestamptz not null default now());
create index general_recent on tsi.general_messages(created desc);
create index general_author on tsi.general_messages(author,created desc);
alter table tsi.general_messages enable row level security;
revoke all on tsi.general_messages from public,anon,authenticated;
create function public.tsi_general(message text default null,remove_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); role_name text;
begin
 select privilege into role_name from tsi.members where id=u and state='Actif' for share;
 if not found then raise exception 'Accès refusé';end if;
 if remove_id is not null then
 delete from tsi.general_messages where id=remove_id and (author=u or role_name in ('Super','Admin','Modérateur'));
 if not found then raise exception 'Suppression refusée';end if;
 elsif message is not null then
 perform pg_advisory_xact_lock(hashtextextended(u::text,25));
 if (select count(*) from tsi.general_messages where author=u and created>now()-interval '1 minute')>=20 then raise exception 'Envoi trop fréquent'; end if;
 insert into tsi.general_messages(author,body) values(u,trim(message));
 end if;
 return jsonb_build_object('total',(select count(*) from tsi.members where state='Actif'),
 'messages',coalesce((select jsonb_agg(x order by x.created) from (
 select g.id,g.author,m.name,g.body,g.created from tsi.general_messages g join tsi.members m on m.id=g.author
 where m.state='Actif' and not exists(select from tsi.links where kind='block' and ((actor=u and dest=m.id) or (actor=m.id and dest=u)))
 order by g.created desc limit 100)x),'[]'::jsonb));
end $$;
revoke all on function public.tsi_general(text,uuid) from public,anon;
grant execute on function public.tsi_general(text,uuid) to authenticated;
do $$
declare src text:=pg_get_functiondef('public.tsi_settings(jsonb)'::regprocedure);
begin
 if strpos(src,'''profil'',to_jsonb(m)')=0 or strpos(src,'delete from actions where actor=u;')=0 or strpos(src,'''Groupes'',(select count(*)')=0 then raise exception 'Unexpected settings';end if;
 src:=replace(src,'''profil'',to_jsonb(m)','''profil'',to_jsonb(m),''Général TSI'',(select jsonb_agg(g) from tsi.general_messages g where author=u)');
 src:=replace(src,'delete from actions where actor=u;','delete from tsi.general_messages where author=u; delete from actions where actor=u;');
 execute replace(src,'''Groupes'',(select count(*)','''Groupes'',(select 1+count(*)');
end $$;
