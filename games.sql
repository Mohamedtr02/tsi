create table tsi.duels(
 id uuid primary key default gen_random_uuid(),a uuid references tsi.members not null,b uuid references tsi.members not null,
 game text check(game in ('Morpion','Puissance 4','Pierre-feuille-ciseaux')) not null,
 state text default 'invitation',turn uuid,board int[] default '{}',first_pick int,second_pick int,
 winner uuid,created timestamptz default now(),changed timestamptz default now(),check(a<>b));
alter table tsi.duels enable row level security;
create index on tsi.duels(a,changed desc);
create index on tsi.duels(b,changed desc);
create function public.tsi_play(p jsonb) returns jsonb language plpgsql security definer set search_path=tsi,pg_temp as $$
declare u uuid:=auth.uid(); v uuid:=p->>'target'; op text:=coalesce(p->>'op','list'); g duels; k int:=p->>'move'; w int; h int; n int; mark int; pos int; ix int; iy int; dx int; dy int; hits int; z int; j int;
begin
 perform 1 from members where id=u and state='Actif' for update;
 if not found then raise exception 'Accès refusé';end if;
 if op<>'list' then
 if op<>'invite' then
 select * into g from duels where id=(p->>'id')::uuid and u in (a,b) and changed>now()-interval '7 days' for update;
 if not found then raise exception 'Défi inconnu';end if;
 v:=case when u=g.a then g.b else g.a end;
 end if;
 if u=v or not exists(select from members where id=v and state='Actif' and (op<>'invite' or dm)) or exists(select from links where kind='block' and actor in(u,v) and dest in(u,v)) then raise exception 'Défi indisponible'; end if;
 if op='invite' then
 if (select count(*) from duels where a=u and created>now()-interval '1 hour')>=12 or exists(select from duels where a=u and b=v and state='invitation' and changed>now()-interval '7 days') then raise exception 'Invitation déjà envoyée ou limite atteinte'; end if;
 w:=case when p->>'game'='Puissance 4' then 42 else 9 end;
 insert into duels(a,b,game,turn,board) values(u,v,p->>'game',u,array_fill(0,array[w])) returning * into g;
 elsif op='accept' and g.state='invitation' and g.b=u then g.state:='active';
 elsif op='quit' and g.state in ('invitation','active') then
 if g.state='active' then g.winner:=v; end if;g.state:='closed';
 elsif op='move' and g.state='active' and k is not null then
 if g.game='Pierre-feuille-ciseaux' then
 if k not between 0 and 2 then raise exception 'Coup incorrect';end if;
 if u=g.a and g.first_pick is null then g.first_pick:=k;
 elsif u=g.b and g.second_pick is null then g.second_pick:=k;
 else raise exception 'Déjà joué';end if;
 if g.first_pick is not null and g.second_pick is not null then
 g.state:='done';g.winner:=case (g.first_pick-g.second_pick+3)%3 when 1 then g.a when 2 then g.b end;
 end if;
 else
 if g.turn<>u then raise exception 'Attends ton tour';end if;
 w:=case when g.game='Morpion' then 3 else 7 end;
 h:=case when w=3 then 3 else 6 end;n:=case when w=3 then 3 else 4 end;
 if k<0 or k>=w*h then raise exception 'Coup incorrect';end if;
 pos:=k;
 if w=7 then pos:=k%w+w*(h-1);while pos>=0 and g.board[pos+1]<>0 loop pos:=pos-w;end loop;end if;
 if pos<0 or g.board[pos+1]<>0 then raise exception 'Case occupée';end if;
 mark:=case when u=g.a then 1 else 2 end;g.board[pos+1]:=mark;g.turn:=v;
 for dx,dy in select * from (values (1,0),(0,1),(1,1),(1,-1)) d(x,y) loop
 hits:=1;
 foreach z in array array[-1,1] loop
 for j in 1..n-1 loop
 ix:=pos%w+dx*j*z;iy:=pos/w+dy*j*z;
 exit when ix<0 or ix>=w or iy<0 or iy>=h or g.board[iy*w+ix+1]<>mark;
 hits:=hits+1;
 end loop;end loop;
 if hits>=n then g.winner:=u;g.state:='done';end if;
 end loop;
 if not 0=any(g.board) then g.state:='done';end if;
 end if;
 else raise exception 'Action impossible';end if;
 update duels set state=g.state,winner=g.winner,turn=g.turn,board=g.board,first_pick=g.first_pick,second_pick=g.second_pick,changed=now() where id=g.id;
 insert into public.tsi_refresh(recipient) select x from unnest(array[u,v]) x order by x on conflict(recipient) do update set stamp=clock_timestamp();
 end if;
 return (select coalesce(jsonb_agg(to_jsonb(d)-'first_pick'-'second_pick'||jsonb_build_object('mine',case when d.a=u then d.first_pick else d.second_pick end,'reveal',case when d.state='done' then array[d.first_pick,d.second_pick] end)),'[]') from
 (select * from duels x where u in (a,b) and (state in ('done','closed') or changed>now()-interval '7 days') and not exists(select from links where kind='block' and actor in (x.a,x.b) and dest in(x.a,x.b)) and (select count(*) from members where id in (x.a,x.b) and state='Actif')=2 order by changed desc limit 60)d);
end $$;
revoke all on function public.tsi_play(jsonb) from public,anon;
grant execute on function public.tsi_play(jsonb) to authenticated;
