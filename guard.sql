alter function public.tsi_claim(text,int) set schema tsi;
revoke all on function tsi.tsi_claim(text,int) from public,anon,authenticated;
create table tsi.server_identity(digest bytea not null);
alter table tsi.server_identity enable row level security;
insert into tsi.server_identity values(decode('SERVER_DIGEST','hex'));
create function public.tsi_claim(ticket text,cap int,proof text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if proof is null or not exists(select from tsi.server_identity where digest=sha256(convert_to(proof,'UTF8'))) then return null;end if;
 return tsi.tsi_claim(ticket,cap);
end $$;
revoke all on function public.tsi_claim(text,int,text) from public,authenticated;
grant execute on function public.tsi_claim(text,int,text) to anon;
