create schema tsi;
create table tsi.members(
 id uuid primary key, name text not null, promo int not null, bio text default '', pic text default '', 
 state text default 'En attente', privilege text default 'Membre', online timestamptz, visible boolean default true, dm boolean default true,
 registered timestamptz default now());
create table tsi.items(
 id uuid primary key default gen_random_uuid(), author uuid references tsi.members not null,
 kind text not null, body text not null, media text default '', target uuid references tsi.members,
 parent uuid references tsi.items on delete cascade, moment timestamptz, created timestamptz default now());
create index on tsi.items(created desc);
create index on tsi.items(parent);
create index on tsi.items(target);
create table tsi.links(actor uuid references tsi.members, dest uuid references tsi.members, kind text, primary key(actor,dest,kind),check(actor<>dest));
create table tsi.actions(actor uuid references tsi.members, item uuid references tsi.items on delete cascade, kind text, choice text, primary key(actor,item,kind));
create table tsi.audit(actor uuid,operation jsonb,created timestamptz default now());
alter table tsi.members enable row level security;
alter table tsi.items enable row level security;
alter table tsi.actions enable row level security;
alter table tsi.links enable row level security;
alter table tsi.audit enable row level security;
create function public.connect_tsi(p jsonb) returns jsonb language plpgsql security definer set search_path=tsi,pg_temp as $$
declare
 u uuid:=auth.uid(); me members; other members; obj items; op text:=p->>'op'; k text:=p->>'kind'; b text:=trim(coalesce(p->>'body','')); t uuid:=p->>'target'; i uuid:=p->>'id'; m text:=coalesce(p->>'media',''); adm boolean; mod boolean;
begin
 if u is null then raise exception 'Connexion requise'; end if;
 select * into me from members where id=u for update;
 if me.id is null and op='register' and length(b) between 4 and 80 and (p->>'promo')::int between 1950 and 2100 and p->>'accepted'='true' then
 insert into members(id,name,promo,bio) values(u,b,(p->>'promo')::int,left(p->>'bio',160)) returning * into me;
 end if;
 if me.id is null then return '{"state":"Inscription"}'; end if;
 if me.state <> 'Actif' then return jsonb_build_object('state',me.state); end if;
 adm:=me.privilege in ('Admin','Super'); mod:=adm or me.privilege='Modérateur';
 if op='profile' and (not (p ? 'dm') or not (p ? 'visible')) then raise exception 'Profil incomplet'; end if;
 if length(b)>4000 or length(m)>450000 or (m<>'' and m !~ '^data:image/jpeg;base64,/9j/') then raise exception 'Contenu trop volumineux ou invalide'; end if;
 if t is not null then select * into other from members where id=t; end if;
 if op='manage' then
 if not adm or other.privilege is null or other.privilege='Super' or (other.privilege='Admin' and me.privilege<>'Super') or t=u then raise exception 'Accès refusé'; end if;
 if b in ('Actif','Suspendu','Banni','Refusé','Restreint') then update members set state=b where id=t;
 elsif me.privilege='Super' and b in ('Admin','Modérateur','Membre') then update members set privilege=b where id=t;
 else raise exception 'Action refusée'; end if;
 insert into audit values(u,jsonb_build_object('membre',t,'action',b),now());
 elsif op='profile' and length(b) between 2 and 80 then
 update members set name=b,bio=left(p->>'bio',250),visible=(p->>'visible')::boolean,dm=(p->>'dm')::boolean,pic=coalesce(nullif(m,''),pic) where id=u;
 elsif op='disable' and me.privilege<>'Super' then update members set state='Désactivé' where id=u; return '{"state":"Désactivé"}';
 elsif op='link' and k in ('block','follow','mute') and other.state='Actif' then
 if k='block' then delete from links where kind='follow' and ((actor=u and dest=t) or (actor=t and dest=u));
 elsif exists(select from links where kind='block' and ((actor=u and dest=t) or (actor=t and dest=u))) then raise exception 'Interaction impossible'; end if;
 delete from links where actor=u and dest=t and kind=k;
 if not found then insert into links values(u,t,k); end if;
 elsif op='delete' then
 delete from items where id=i and (author=u or (mod and kind<>'Message'));
 if not found then raise exception 'Accès refusé'; end if;
 insert into audit values(u,jsonb_build_object('suppression',i),now());
 end if;
 create temporary table peers on commit drop as select * from members x where state='Actif' and not exists(select from links where kind='block' and ((actor=u and dest=x.id) or (actor=x.id and dest=u)));
 if i is not null and op in ('add','toggle','edit') then
 select * into obj from items where id=i and author in(select id from peers) and kind not in ('Message','Signalement') and (kind<>'Story' or created>now()-interval '24 hours') and parent is null;
 if not found or (obj.kind='Story' and k='Commentaire') then raise exception 'Publication inaccessible'; end if;
 end if;
 if op='toggle' and i is not null and k in ('like','save','join','vote') and length(b)<40 then
 delete from actions where actor=u and item=i and kind=k and choice=b;
 if not found then insert into actions values(u,i,k,b) on conflict(actor,item,kind) do update set choice=b; end if;
 elsif op='edit' and obj.author=u and length(b)>0 then update items set body=b where id=i;
 elsif op='add' then
 if length(b)=0 or (select count(*) from items where author=u and created>now()-interval '1 minute')>=15 then raise exception 'Texte requis ou limite atteinte'; end if;
 if k='Message' and i is null and exists(select from peers where id=t and dm and id<>u) then null;
 elsif k in ('Commentaire','Signalement') and i is not null and t is null then null;
 elsif k in ('Publication','Story','Groupe','Événement','Ressource','Opportunité','Marketplace','Projet','Mentorat','Sondage','Mème') and i is null and t is null then null;
 else raise exception 'Envoi impossible'; end if;
 insert into items(author,kind,body,media,target,parent,moment) values(u,k,b,m,t,i,(p->>'moment')::timestamptz);
 end if;
 update members set online=now() where id=u and (online is null or online<now()-interval '1 minute');
 return jsonb_build_object('me',u,'state','Actif',
 'people',(select jsonb_agg(to_jsonb(x)-'online'||jsonb_build_object('active',visible and online>now()-interval '3 minutes')) from peers x),
 'links',(select jsonb_agg(x) from links x where actor=u),
 'admin',case when adm then (select jsonb_agg(to_jsonb(x)-'online'-'pic') from members x) end,
 'audit',case when me.privilege='Super' then (select jsonb_agg(x) from (select * from audit order by created desc limit 100)x) end,
 'items',(select jsonb_agg(to_jsonb(x)||jsonb_build_object('actions',(select jsonb_agg(a) from actions a where a.item=x.id and a.actor in(select id from peers) and (a.actor=u or a.kind<>'save')))) from
 (select * from items where author in(select id from peers) and (kind<>'Message' or (u in(author,target) and target in(select id from peers))) and (kind<>'Story' or created>now()-interval '24 hours') and (kind<>'Signalement' or mod) order by created desc limit 200)x));
end $$;
revoke all on function public.connect_tsi(jsonb) from public;
grant execute on function public.connect_tsi(jsonb) to authenticated;
