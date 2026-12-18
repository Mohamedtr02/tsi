create or replace function public.connect_tsi(p jsonb) returns jsonb language plpgsql security definer set search_path=tsi,pg_temp as $$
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
