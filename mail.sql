-- Optionnel. Appliquer avant d'activer le webhook.
create table tsi.mail(
 id uuid primary key default gen_random_uuid(),recipient uuid references tsi.members,
 decision text not null, created timestamptz default now(),status text default 'pending');
alter table tsi.mail enable row level security;
create function tsi.queue() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' or new.state is distinct from old.state then
 insert into tsi.mail(recipient,decision) values(new.id,new.state);
 end if;
 return null;
end $$;
create trigger decision after insert or update of state on tsi.members for each row execute function tsi.queue();
create function public.delivery(job uuid, result text, quota int) returns jsonb language plpgsql security definer set search_path='' as $$
declare j tsi.mail;
begin
 if result in ('sent','failed') then update tsi.mail set status=result where id=job and status='sending'; return null; end if;
 perform pg_advisory_xact_lock(716166);
 if (select count(*) from tsi.mail where status in ('sent','sending','failed') and created>now()-interval '24 hours')>=quota then return null; end if;
 update tsi.mail set status='sending' where id=job and status='pending' and created>now()-interval '24 hours' returning * into j;
 if not found then return null; end if;
 return jsonb_build_object('email',(select email from auth.users where id=j.recipient),'decision',j.decision);
end $$;
revoke all on function public.delivery(uuid,text,int) from public,anon,authenticated;
grant execute on function public.delivery(uuid,text,int) to service_role;
