create table tsi.requests(
 fingerprint bytea primary key, label text not null, promo integer not null, course text not null,
 created timestamptz not null default now(), source_hash bytea not null);
alter table tsi.requests enable row level security;
revoke all on tsi.requests from public,anon,authenticated;
create index on tsi.requests(created);
create function public.tsi_request(proof text, address text, label text, promo integer, course text, origin_hash text)
returns boolean language plpgsql security definer set search_path='' as $$
declare fp bytea:=sha256(convert_to(lower(trim(address)),'UTF8')); src bytea:=decode(origin_hash,'hex');
begin
 if proof is null or not exists(select from tsi.server_identity where digest=sha256(convert_to(proof,'UTF8'))) then return false; end if;
 if length(trim(label)) not between 4 and 80 or promo not between 1950 and 2100 or course not in ('TSI 1','TSI 2','Ancien étudiant') or length(address)>254 or length(src)<>32 then return false;end if;
 perform pg_advisory_xact_lock(716167);
 if exists(select from tsi.requests r where r.fingerprint=fp) then return true;end if;
 if (select count(*) from tsi.requests r where r.created>now()-interval '1 hour' and r.source_hash=src)>=25 or (select count(*) from tsi.requests r where r.created>now()-interval '1 hour')>=300 then return false;end if;
 if not exists(select from auth.users u join tsi.members m on m.id=u.id where lower(u.email)=lower(trim(address))) then
 insert into tsi.requests values(fp,trim(label),promo,course,now(),src) on conflict do nothing;
 end if;
 return true;
end $$;
revoke all on function public.tsi_request(text,text,text,integer,text,text) from public,authenticated;
grant execute on function public.tsi_request(text,text,text,integer,text,text) to anon;
create function public.tsi_waiting() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from tsi.members where id=auth.uid() and state='Actif' and privilege in ('Admin','Super')) then raise exception 'Accès refusé';end if;
 return (select coalesce(jsonb_agg(t order by t.created desc),'[]') from (
 select r.label,r.promo,r.course,r.created,case when u.id is null then 'Inscription à terminer' when u.email_confirmed_at is null then 'E-mail à confirmer' else 'Première connexion attendue' end as stage
 from tsi.requests r left join auth.users u on sha256(convert_to(lower(u.email),'UTF8'))=r.fingerprint and u.deleted_at is null and u.raw_user_meta_data->>'op'='register'
 where not exists(select from tsi.members where id=u.id) and r.created>now()-interval '14 days'
 order by r.created desc limit 300)t);
end $$;
revoke all on function public.tsi_waiting() from public,anon;
grant execute on function public.tsi_waiting() to authenticated;
create function tsi.clear_request() returns trigger language plpgsql security definer set search_path='' as $$
begin
 delete from tsi.requests where fingerprint=(select sha256(convert_to(lower(email),'UTF8')) from auth.users where id=new.id);
 return new;
end $$;
create trigger clear_request after insert on tsi.members for each row execute function tsi.clear_request();
insert into tsi.requests select sha256(convert_to(lower(email),'UTF8')),left(raw_user_meta_data->>'body',80),(raw_user_meta_data->>'promo')::int,left(raw_user_meta_data->>'bio',80),created_at,sha256(convert_to('existing','UTF8'))
from auth.users u where u.raw_user_meta_data->>'op'='register' and u.raw_user_meta_data->>'accepted'='true' and u.deleted_at is null and u.created_at>now()-interval '14 days' and u.raw_user_meta_data->>'promo' ~ '^[0-9]{4}$' and u.raw_user_meta_data->>'body' is not null and u.raw_user_meta_data->>'bio' is not null and not exists(select from tsi.members where id=u.id) on conflict do nothing;
select cron.schedule('tsi-clear-requests','27 * * * *',$task$delete from tsi.requests where created<now()-interval '14 days';$task$);
