create table tsi.preferences(member uuid primary key references tsi.members,alerts boolean default true,newsletter boolean default false,consent_at timestamptz,seen timestamptz);
alter table tsi.preferences enable row level security;
create function public.tsi_settings(p jsonb) returns jsonb language plpgsql security definer set search_path=tsi,pg_temp as $$
declare u uuid:=auth.uid(); m members; prefs preferences; op text:=p->>'op'; stats jsonb; alerts jsonb;
begin
 select * into m from members where id=u for update;
 if not found or m.state<>'Actif' then raise exception 'Accès refusé';end if;
 if op='export' then
 return jsonb_build_object('profil',to_jsonb(m),'contenus',(select jsonb_agg(x) from items x where author=u and (kind<>'Story' or created>now()-interval '24 hours')),
 'actions',(select jsonb_agg(x) from actions x where actor=u),'relations',(select jsonb_agg(x) from links x where actor=u),
 'préférences',(select to_jsonb(x) from preferences x where member=u),'parties',(select jsonb_agg(to_jsonb(x)-'first_pick'-'second_pick') from duels x where u in(a,b)),'emails',(select jsonb_agg(jsonb_build_object('date',created,'décision',decision,'état',status)) from mail where recipient=u));
 end if;
 if op='erase' then
 if m.privilege<>'Membre' or (p->>'confirm') is distinct from 'SUPPRIMER' then raise exception 'Suppression refusée';end if;
 delete from actions where actor=u;
 delete from links where u in(actor,dest);
 delete from items where author=u or target=u;
 delete from preferences where member=u;
 delete from duels where u in(a,b);
 delete from mail where recipient=u;
 delete from public.tsi_refresh where recipient=u;
 update members set state='Supprimé',name='Compte supprimé',promo=0,pic='',bio='',visible=false,dm=false,online=null where id=u;
 return '{"deleted":true}';
 end if;
 insert into preferences(member) values(u) on conflict do nothing;
 if op='preferences' then
 update preferences set alerts=coalesce((p->>'alerts')::boolean,preferences.alerts),
 consent_at=case when p->>'newsletter'='true' and not newsletter then now() else consent_at end,
 newsletter=coalesce((p->>'newsletter')::boolean,newsletter) where member=u;
 elsif op='read' then update preferences set seen=now() where member=u;
 end if;
 select * into prefs from preferences where member=u;
 if prefs.alerts then
 select jsonb_agg(t) into alerts from (select * from (
 select x.author sender,x.kind label,x.created at_time,x.parent ref from items x
 where x.author<>u and ((x.kind='Message' and x.target=u) or (x.kind='Commentaire' and exists(select from items y where y.id=x.parent and y.author=u)))
 union all
 select a,'Défi · '||game,changed,null from duels where b=u and state='invitation' and changed>now()-interval '7 days'
 union all
 select author,'Événement · '||split_part(body,chr(10),1),created,id from items where kind='Événement' and author<>u and moment between now() and now()+interval '7 days'
 ) z where exists(select from members where id=z.sender and state='Actif') and not exists(select from links where kind='block' and actor in(u,z.sender) and dest in(u,z.sender)) order by at_time desc limit 60)t;
 end if;
 if m.privilege in ('Admin','Super') then
 stats:=jsonb_build_object('Membres actifs',(select count(*) from members where state='Actif'),'En attente',(select count(*) from members where state='En attente'),'Publications',(select count(*) from items where parent is null and kind not in ('Story','Message','Groupe')),'Groupes',(select count(*) from items where kind='Groupe'),'Défis terminés',(select count(*) from duels where state='done'),'Signalements',(select count(*) from items where kind='Signalement'),'Abonnés newsletter',(select count(*) from preferences where newsletter),'E-mails acceptés',(select count(*) from mail where status='sent'),'Échecs e-mail',(select count(*) from mail where status in ('failed','quota','expired')));
 end if;
 return jsonb_build_object('prefs',to_jsonb(prefs),'stats',stats,'alerts',coalesce(alerts,'[]'));
end $$;
revoke all on function public.tsi_settings(jsonb) from public,anon;
grant execute on function public.tsi_settings(jsonb) to authenticated;
create or replace function tsi.queue() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.state<>'Supprimé' and (tg_op='INSERT' or new.state is distinct from old.state) then
 insert into tsi.mail(recipient,decision) values(new.id,new.state);
 end if;
 return null;
end $$;
