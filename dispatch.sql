create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
alter table tsi.mail add column ticket_hash bytea unique,add column receipt_hash bytea unique,add column attempted timestamptz;
create function tsi.dispatch() returns trigger language plpgsql security definer set search_path='' as $$
declare t text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
begin
 new.ticket_hash:=sha256(convert_to(t,'UTF8'));
 perform net.http_post(url:='https://tsi-connect.vercel.app/api/mail',body:=jsonb_build_object('ticket',t),timeout_milliseconds:=20000);
 return new;
end $$;
create trigger send_status before insert on tsi.mail for each row execute function tsi.dispatch();
create table tsi.probe(ticket_hash bytea primary key,created timestamptz default now(),status text default 'pending');
alter table tsi.probe enable row level security;
create function tsi.check_sender() returns void language plpgsql security definer set search_path='' as $$
declare t text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
begin
 insert into tsi.probe(ticket_hash) values(sha256(convert_to(t,'UTF8')));
 perform net.http_post(url:='https://tsi-connect.vercel.app/api/mail',body:=jsonb_build_object('ticket',t),timeout_milliseconds:=20000);
end $$;
revoke all on function tsi.check_sender() from public,anon,authenticated;
create function public.tsi_claim(ticket text,cap int) returns jsonb language plpgsql security definer set search_path='' as $$
declare j tsi.mail; r text; addr text;
begin
 if ticket is null or ticket !~ '^[a-f0-9]{64}$' or cap is null or cap not between 1 and 20 then return null; end if;
 update tsi.probe set status='checking' where status='pending' and ticket_hash=sha256(convert_to(ticket,'UTF8')) and created>now()-interval '2 minutes';
 if found then return jsonb_build_object('probe',true,'receipt',ticket); end if;
 select * into j from tsi.mail where ticket_hash=sha256(convert_to(ticket,'UTF8')) and status='pending' and created>now()-interval '5 minutes' for update;
 if not found then return null; end if;
 perform pg_advisory_xact_lock(716166);
 if (select count(*) from tsi.mail where attempted>now()-interval '24 hours')>=cap then
 update tsi.mail set status='quota',ticket_hash=null where id=j.id; return null; end if;
 select u.email into addr from auth.users u join tsi.members m on m.id=u.id where m.id=j.recipient and u.email_confirmed_at is not null and m.state=j.decision;
 if addr is null then update tsi.mail set status='ignored',ticket_hash=null where id=j.id;return null;end if;
 r:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
 update tsi.mail set ticket_hash=null,status='sending',attempted=now(),receipt_hash=sha256(convert_to(r,'UTF8')) where id=j.id;
 return jsonb_build_object('decision',j.decision,'email',addr,'receipt',r);
end $$;
create function public.tsi_finish(receipt text,outcome text) returns void language sql security definer set search_path='' as $$
 update tsi.probe set status=outcome where status='checking' and ticket_hash=sha256(convert_to(receipt,'UTF8')) and outcome ~ '^[a-z0-9_]{2,45}$';
 update tsi.mail set receipt_hash=null,status=outcome where status='sending' and receipt_hash=sha256(convert_to(receipt,'UTF8')) and outcome in ('sent','failed') and attempted>now()-interval '5 minutes';
$$;
revoke all on function public.tsi_claim(text,int),public.tsi_finish(text,text) from public,authenticated;
grant execute on function public.tsi_claim(text,int),public.tsi_finish(text,text) to anon;
revoke execute on function public.delivery(uuid,text,int) from service_role;
select cron.schedule('tsi-expiration','17 * * * *',$task$
delete from tsi.items where kind='Story' and created<now()-interval '24 hours';
update tsi.mail set status='expired',ticket_hash=null,receipt_hash=null where status in ('pending','sending') and created<now()-interval '10 minutes';
$task$);
