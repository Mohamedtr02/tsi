insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('tsi-private','tsi-private',false,10485760,array['image/jpeg','application/pdf','video/mp4','audio/webm']);
create table tsi.assets(path text primary key,owner_id uuid references tsi.members not null,item uuid references tsi.items on delete cascade,created timestamptz default now());
alter table tsi.assets enable row level security;
create index on tsi.assets(item);
create function public.tsi_upload_ok(path text) returns boolean language sql stable security definer set search_path='' as $$
 select public.tsi_active() and split_part(path,'/',1)=auth.uid()::text and path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|pdf|mp4|webm)$'
 and (select coalesce(sum((o.metadata->>'size')::bigint),0) from storage.objects o where bucket_id='tsi-private' and split_part(name,'/',1)=auth.uid()::text)<41943040
 and (select coalesce(sum((o.metadata->>'size')::bigint),0) from storage.objects o where bucket_id='tsi-private')<734003200;
$$;
create function public.tsi_read_ok(path text) returns boolean language sql stable security definer set search_path='' as $$
 select public.tsi_active() and exists(select from tsi.assets f join tsi.items x on x.id=f.item join tsi.members m on m.id=x.author
 where f.path=$1 and m.state='Actif' and x.kind<>'Signalement' and (x.kind<>'Story' or x.created>now()-interval '24 hours')
 and (x.kind<>'Message' or (auth.uid() in(x.author,x.target) and x.created>now()-interval '30 days' and exists(select from tsi.members where id=x.target and state='Actif')))
 and not exists(select from tsi.links where kind='block' and ((actor=auth.uid() and dest in(x.author,x.target)) or (dest=auth.uid() and actor in(x.author,x.target)))));
$$;
revoke all on function public.tsi_upload_ok(text),public.tsi_read_ok(text) from public,anon;
grant execute on function public.tsi_upload_ok(text),public.tsi_read_ok(text) to authenticated;
create policy tsi_upload on storage.objects for insert to authenticated with check(bucket_id='tsi-private' and public.tsi_upload_ok(name));
create policy tsi_read on storage.objects for select to authenticated using(bucket_id='tsi-private' and public.tsi_read_ok(name));
create policy tsi_remove on storage.objects for delete to authenticated using(bucket_id='tsi-private' and split_part(name,'/',1)=auth.uid()::text);
alter function public.connect_tsi(jsonb) set schema tsi;
revoke execute on function tsi.connect_tsi(jsonb) from public,anon,authenticated;
create function public.connect_tsi(p jsonb) returns jsonb language plpgsql security definer set search_path=tsi,pg_temp as $$
declare u uuid:=auth.uid();result jsonb; new_id uuid; path text; bytes bigint; mime text;
begin
 if p->>'op'='manage' and exists(select from members where id=(p->>'target')::uuid and state='Supprimé') then raise exception 'Profil supprimé';end if;
 result:=tsi.connect_tsi(p);
 if result->>'state'<>'Actif' then return result;end if;
 if p->>'op'='add' and jsonb_array_length(p->'files')>0 then
 if jsonb_array_length(p->'files')>4 or p->>'kind' in ('Signalement','Commentaire') then raise exception 'Fichiers refusés';end if;
 select id into strict new_id from items where author=u and created=now();
 for path in select jsonb_array_elements_text(p->'files') loop
 if split_part(path,'/',1)<>u::text then raise exception 'Fichier inaccessible';end if;
 select (metadata->>'size')::bigint,metadata->>'mimetype' into strict bytes,mime from storage.objects where bucket_id='tsi-private' and name=path;
 if bytes is null or bytes>(case when mime='image/jpeg' then 1048576 when mime='video/mp4' then 10485760 else 5242880 end) then raise exception 'Taille refusée';end if;
 insert into assets(path,owner_id,item) values(path,u,new_id);
 end loop;
 end if;
 if jsonb_typeof(result->'items') is distinct from 'array' then return result||jsonb_build_object('items','[]'::jsonb); end if;
 return result||jsonb_build_object('items',(select jsonb_agg(x||jsonb_build_object('files',(select jsonb_agg(f.path) from assets f where f.item=(x->>'id')::uuid and (x->>'kind'<>'Message' or f.created>now()-interval '30 days'))) order by ord) from jsonb_array_elements(result->'items') with ordinality t(x,ord)));
end $$;
revoke all on function public.connect_tsi(jsonb) from public,anon;
grant execute on function public.connect_tsi(jsonb) to authenticated;
