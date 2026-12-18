create table tsi.signup_config(singleton boolean primary key check(singleton),otp_required boolean not null);
insert into tsi.signup_config values(true,true);
create table tsi.signup_attempts(src text,ts timestamptz default now());
alter table tsi.signup_config enable row level security;
alter table tsi.signup_attempts enable row level security;
revoke all on tsi.signup_config,tsi.signup_attempts from public,anon,authenticated;
create function public.tsi_otp_required() returns boolean language sql stable security definer set search_path='' as $$select otp_required from tsi.signup_config where singleton$$;
revoke all on function public.tsi_otp_required() from public;
grant execute on function public.tsi_otp_required() to anon,authenticated,service_role;
create function public.tsi_allow_signup(proof text,origin_hash text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if public.tsi_otp_required() is distinct from false or origin_hash is null or origin_hash !~ '^[a-f0-9]{64}$' or not exists(select from tsi.server_identity where digest=sha256(convert_to(proof,'UTF8'))) then return false;end if;
 perform pg_advisory_xact_lock(716168);
 delete from tsi.signup_attempts where ts<now()-interval '1 hour';
 if (select count(*) from tsi.signup_attempts where src=origin_hash)>=25 or (select count(*) from tsi.signup_attempts)>=300 then return false;end if;
 insert into tsi.signup_attempts(src) values(origin_hash);
 return true;
end $$;
revoke all on function public.tsi_allow_signup(text,text) from public,anon,authenticated;
grant execute on function public.tsi_allow_signup(text,text) to service_role;
create function tsi.keep_special() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select from tsi.auto_approved_existing where request_id=old.request_id) then return null;end if;
 return old;
end $$;
create trigger keep_special before delete on tsi.requests for each row execute function tsi.keep_special();
create function tsi.unverified(account uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from auth.users where id=account and raw_app_meta_data->>'tsi_unverified'='true')
$$;
revoke all on function tsi.unverified(uuid) from public,anon,authenticated;
-- Preserve the existing review logic, including the reserved request IDs.
do $$
declare src text:=pg_get_functiondef('tsi.use_review()'::regprocedure);
begin
 if strpos(src,'if new.id=auth.uid()')=0 then raise exception 'Unexpected review definition';end if;
 execute replace(src,'if new.id=auth.uid()','if not tsi.unverified(new.id) and new.id=auth.uid()');
end $$;
create or replace function tsi.queue() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.state<>'Supprimé' and (tg_op='INSERT' or new.state is distinct from old.state) and not tsi.unverified(new.id) then
 insert into tsi.mail(recipient,decision) values(new.id,new.state);
 end if;
 return null;
end $$;
create function public.tsi_identity_checks() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select from tsi.members where id=auth.uid() and state='Actif' and privilege in ('Admin','Super')) then raise exception 'Accès refusé';end if;
 return (select coalesce(jsonb_object_agg(u.id,exists(select from tsi.requests r join tsi.auto_approved_existing a using(request_id) where r.fingerprint=sha256(convert_to(lower(u.email),'UTF8')))),'{}') from auth.users u join tsi.members m on m.id=u.id where u.raw_app_meta_data->>'tsi_unverified'='true');
end $$;
revoke all on function public.tsi_identity_checks() from public,anon;
grant execute on function public.tsi_identity_checks() to authenticated;
