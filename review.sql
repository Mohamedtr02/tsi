alter table tsi.requests add column request_id uuid unique default gen_random_uuid(),add column approved_by uuid,add column approved_for uuid,add column approved_name text,add column approved_promo integer,add column approved_course text;
create or replace function public.tsi_waiting() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from tsi.members where id=auth.uid() and state='Actif' and privilege in ('Admin','Super')) then raise exception 'Accès refusé';end if;
 return (select coalesce(jsonb_agg(t order by t.created desc),'[]') from (
 select r.request_id,coalesce(u.raw_user_meta_data->>'body',r.label) label,coalesce(u.raw_user_meta_data->>'promo',r.promo::text) promo,coalesce(u.raw_user_meta_data->>'bio',r.course) course,r.created,
 u.id account,(r.approved_for is not null) approved,
 case when u.id is null then 'Inscription à terminer' when u.email_confirmed_at is null then 'E-mail à confirmer' else 'Première connexion attendue' end as stage
 from tsi.requests r left join auth.users u on sha256(convert_to(lower(u.email),'UTF8'))=r.fingerprint and u.deleted_at is null and u.raw_user_meta_data->>'op'='register'
 where not exists(select from tsi.members where id=u.id) and r.created>now()-interval '14 days'
 order by r.created desc limit 300)t);
end $$;
create function public.tsi_review(request_key uuid,account_id uuid,approve boolean) returns void language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid(); r tsi.requests; meta jsonb;
begin
 if not exists(select from tsi.members where id=a and state='Actif' and privilege in ('Admin','Super')) or approve is null then raise exception 'Accès refusé';end if;
 select * into strict r from tsi.requests where request_id=request_key and created>now()-interval '14 days' for update;
 if approve then
 select raw_user_meta_data into strict meta from auth.users where id=account_id and deleted_at is null and sha256(convert_to(lower(email),'UTF8'))=r.fingerprint and raw_user_meta_data->>'op'='register' and raw_user_meta_data->>'accepted'='true' and not exists(select from tsi.members where id=account_id);
 update tsi.requests set approved_by=a,approved_for=account_id,approved_name=trim(meta->>'body'),approved_promo=(meta->>'promo')::int,approved_course=meta->>'bio' where request_id=request_key;
 else
 update tsi.requests set approved_for=null,approved_by=null where request_id=request_key;
 end if;
 insert into tsi.audit(actor,operation) values(a,jsonb_build_object('action',case when approve then 'Préapprobation' else 'Accord retiré' end,'membre',coalesce(r.approved_for,account_id),'nom',coalesce(meta->>'body',r.approved_name,r.label)));
end $$;
revoke all on function public.tsi_review(uuid,uuid,boolean) from public,anon;
grant execute on function public.tsi_review(uuid,uuid,boolean) to authenticated;
create function tsi.use_review() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.id=auth.uid() and new.state='En attente' and new.privilege='Membre' and exists(
 select from tsi.requests r join auth.users u on u.id=r.approved_for join tsi.members a on a.id=r.approved_by
 where u.id=new.id and u.email_confirmed_at is not null and u.deleted_at is null and sha256(convert_to(lower(u.email),'UTF8'))=r.fingerprint and a.state='Actif' and a.privilege in ('Super','Admin') and r.created>now()-interval '14 days'
 and r.approved_name=new.name and r.approved_promo=new.promo and r.approved_course=new.bio for update of r) then
 new.state:='Actif';
 insert into tsi.audit(actor,operation) values(new.id,jsonb_build_object('action','Activation après confirmation'));
 end if;
 return new;
end $$;
create trigger verified_review before insert on tsi.members for each row execute function tsi.use_review();
