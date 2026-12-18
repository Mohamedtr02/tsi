import { setup, run, id } from "./local.mjs";
import assert from "node:assert/strict";
const db = await setup();
assert.equal(
  (
    await run(
      db,
      { op: "register", promo: 2020, accepted: true, body: "Test Name" },
      9,
    )
  ).state,
  "En attente",
);
assert.equal((await run(db, {}, 9)).items, undefined);
await assert.rejects(run(db, { op: "manage", target: id(9), body: "Actif" }));
const p = (await run(db, {})).items.find((x) => x.kind === "Publication");
await assert.rejects(run(db, { op: "delete", id: p.id }));
await run(db, { op: "add", kind: "Message", target: id(1), body: "privé" });
assert.equal((await run(db, {}, 1)).items[0].body, "privé");
assert(!(await run(db, {}, 2)).items.some((x) => x.body === "privé"));
await run(db, { op: "link", kind: "block", target: id(1) });
await assert.rejects(
  run(db, { op: "add", kind: "Message", target: id(0), body: "test" }, 1),
);
await db.exec(
  "create role anon;create publication supabase_realtime;" +
    (await import("node:fs")).readFileSync("realtime.sql", "utf8"),
);
await db.query("update tsi.members set privilege='Super' where id=$1", [id(2)]);
await run(db, { op: "manage", target: id(9), body: "Actif" }, 2);
assert.equal((await run(db, {}, 9)).state, "Actif");
await run(db, { op: "add", kind: "Story", body: "temporaire" }, 9);
await db.exec(
  "update tsi.items set created=now()-interval '25 hours' where kind='Story'",
);
assert(!(await run(db, {}, 9)).items.some((x) => x.kind === "Story"));
await run(db, { op: "toggle", id: p.id, kind: "save" }, 9);
assert(!(await run(db, {}, 1)).items.find((x) => x.id === p.id).actions);
await run(db, { op: "add", kind: "Message", target: id(2), body: "test" }, 9);
assert.equal(
  (await db.query("select count(*)::int as n from public.tsi_refresh")).rows[0]
    .n,
  3,
);
await db.exec(
  "create role service_role;create table auth.users(id uuid,email text);" +
    (await import("node:fs")).readFileSync("mail.sql", "utf8"),
);
await run(db, { op: "manage", target: id(9), body: "Suspendu" }, 2);
assert.equal((await run(db, {}, 9)).items, undefined);
const job = (await db.query("select id from tsi.mail")).rows[0].id;
const claim = () =>
  db.query("select public.delivery($1,'claim',10) as d", [job]);
assert.equal((await claim()).rows[0].d.decision, "Suspendu");
assert.equal((await claim()).rows[0].d, null);
const readSQL = (await import("node:fs")).readFileSync;
await db.exec(
  `alter table auth.users add column email_confirmed_at timestamptz;
create schema net;create table net.calls(data jsonb);
create function net.http_post(url text,body jsonb,timeout_milliseconds int) returns void language sql as $$insert into net.calls values(body)$$;` +
    readSQL("dispatch.sql", "utf8")
      .split("select cron.schedule")[0]
      .replace(/^create extension.*$/gm, ""),
);
await db.query(
  "insert into auth.users values($1,'example@example.invalid',now())",
  [id(9)],
);
await run(db, { op: "manage", target: id(9), body: "Actif" }, 2);
const ticket = (await db.query("select data->>'ticket' t from net.calls"))
  .rows[0].t;
const getMail = async (t) =>
  (await db.query("select public.tsi_claim($1,20) as d", [t])).rows[0].d;
assert.equal(await getMail("0".repeat(64)), null);
const delivery = await getMail(ticket);
assert.equal(delivery.decision, "Actif");
assert.equal(await getMail(ticket), null);
await db.query("select public.tsi_finish($1,'sent')", [delivery.receipt]);
assert.equal(
  (await db.query("select count(*)::int n from tsi.mail where status='sent'"))
    .rows[0].n,
  1,
);
await db.exec(readSQL("games.sql", "utf8"));
const play = (n, p) =>
  db.transaction(async (tx) => {
    await tx.query("select set_config('tsi.uid',$1,true)", [id(n)]);
    return (
      await tx.query("select public.tsi_play($1::jsonb) d", [JSON.stringify(p)])
    ).rows[0].d;
  });
for (const [game, moves] of [
  ["Morpion", [0, 3, 1, 4, 2]],
  ["Puissance 4", [0, 1, 0, 1, 0, 1, 0]],
  ["Pierre-feuille-ciseaux", [0, 2]],
]) {
  const duel = (await play(1, { op: "invite", target: id(2), game }))[0];
  await assert.rejects(play(3, { op: "accept", id: duel.id }));
  await play(2, { op: "accept", id: duel.id });
  let d;
  for (const [j, move] of moves.entries()) {
    d = (await play((j % 2) + 1, { op: "move", move, id: duel.id }))[0];
    if (!j) {
      await assert.rejects(play(1, { op: "move", move: 2, id: duel.id }));
      const seen = (await play(2, {}))[0];
      assert(!("first_pick" in seen));
      assert.equal(seen.reveal, null);
    }
  }
  assert.equal(d.winner, id(1));
  assert.equal(d.state, "done");
}
await db.exec(
  readSQL("guard.sql", "utf8").replace(
    "SERVER_DIGEST",
    (await import("node:crypto"))
      .createHash("sha256")
      .update("test-only")
      .digest("hex"),
  ),
);
await db.exec("select tsi.check_sender()");
const probe = (
  await db.query("select data->>'ticket' t from net.calls offset 1")
).rows[0].t;
const verify = async (proof) =>
  (await db.query("select public.tsi_claim($1,20,$2) d", [probe, proof]))
    .rows[0].d;
assert.equal(await verify("wrong"), null);
assert.equal((await verify("test-only")).probe, true);
assert.equal(await verify("test-only"), null);
await db.exec(readSQL("privacy.sql", "utf8"));
const settings = (n, p = {}) =>
  db.transaction(async (tx) => {
    await tx.query("select set_config('tsi.uid',$1,true)", [id(n)]);
    return (
      await tx.query("select public.tsi_settings($1::jsonb) d", [
        JSON.stringify(p),
      ])
    ).rows[0].d;
  });
assert.equal((await settings(2)).stats["Défis terminés"], 3);
assert.equal((await settings(1)).stats, null);
assert.equal((await settings(2)).alerts[0].label, "Message");
assert.equal(
  (await settings(2, { op: "preferences", alerts: false })).alerts.length,
  0,
);
assert.equal((await settings(9, { op: "export" })).profil.id, id(9));
await assert.rejects(settings(2, { op: "erase", confirm: "SUPPRIMER" }));
assert.equal(
  (await settings(9, { op: "erase", confirm: "SUPPRIMER" })).deleted,
  true,
);
assert.equal((await run(db, {}, 9)).state, "Supprimé");
await db.exec('create schema storage;create table storage.buckets(id text,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text,metadata jsonb);alter table storage.objects enable row level security;'+readSQL('files.sql','utf8'))
const path=id(1)+'/'+id(5)+'.pdf'
await db.query("insert into storage.objects values('tsi-private',$1,$2)",[path,JSON.stringify({size:'200',mimetype:'application/pdf'})])
const media=await run(db,{op:'add',kind:'Message',target:id(2),body:'PDF',files:[path]},1)
assert.equal(media.items[0].files[0],path)
const allowed=(n)=>db.transaction(async tx=>{await tx.query("select set_config('tsi.uid',$1,true)",[id(n)]);return (await tx.query('select public.tsi_read_ok($1) as ok',[path])).rows[0].ok})
assert.equal(await allowed(2),true)
assert.equal(await allowed(3),false)
await run(db,{op:'link',target:id(1),kind:'block'},2)
assert.equal(await allowed(2),false)
await db.exec('delete from tsi.items')
const empty=await run(db,{},2)
assert.equal(empty.state,'Actif')
assert.deepEqual(empty.items,[])
assert.ok(empty.admin.length)
await db.exec("alter table auth.users add column raw_user_meta_data jsonb,add column deleted_at timestamptz,add column created_at timestamptz default now();"+readSQL('requests.sql','utf8').split("select cron.schedule")[0])
await db.exec(readSQL('review.sql','utf8'))
const register=async proof=>(await db.query("select public.tsi_request($1,'new@example.org','Nom Test',2025,'TSI 2',repeat('01',32)) ok",[proof])).rows[0].ok
assert.equal(await register('bad'),false)
assert.equal(await register('test-only'),true)
assert.equal(await register('test-only'),true)
const waiting=n=>db.transaction(async tx=>{await tx.query("select set_config('tsi.uid',$1,true)",[id(n)]);return (await tx.query("select public.tsi_waiting() as d")).rows[0].d})
await assert.rejects(waiting(1))
assert.equal((await waiting(2)).length,1)
await db.exec("insert into auth.users(id,email,raw_user_meta_data) values('10000000-0000-4000-8000-00000000000a','new@example.org','{\"op\":\"register\"}')")
assert.equal((await waiting(2))[0].stage,'E-mail à confirmer')
await db.exec(`update auth.users set raw_user_meta_data='{"op":"register","body":"Nom Test","promo":"2025","bio":"TSI 2","accepted":true}' where email='new@example.org'`)
const row=(await waiting(2))[0]
const review=(n,val)=>db.transaction(async tx=>{await tx.query("select set_config('tsi.uid',$1,true)",[id(n)]);await tx.query('select public.tsi_review($1,$2,$3)',[row.request_id,row.account,val])})
await assert.rejects(review(1,true))
await review(2,true)
assert.equal((await waiting(2))[0].approved,true)
assert.equal((await run(db,{},'a')).state,'Inscription')
await review(2,false)
assert.equal((await waiting(2))[0].approved,false)
await review(2,true)
await db.exec("update auth.users set email_confirmed_at=now() where email='new@example.org'")
assert.equal((await run(db,{op:'register',promo:2025,accepted:true,body:'Nom Test',bio:'TSI 2'},'a')).state,'Actif')
assert.equal((await waiting(2)).length,0)
await db.exec("alter table auth.users add column raw_app_meta_data jsonb; create table tsi.auto_approved_existing(request_id uuid primary key);"+readSQL("pause.sql","utf8"))
const check=async proof=>(await db.query("select public.tsi_allow_signup($1,repeat('a',64)) ok",[proof])).rows[0].ok
assert.equal(await check("test-only"),false)
await db.exec("update tsi.signup_config set otp_required=false")
assert.equal(await check("wrong"),false)
assert.equal(await check("test-only"),true)
await db.query("select public.tsi_request('test-only','other@example.org','Nom Test',2025,'TSI 2',repeat('01',32))")
await db.query(`insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values($1,'other@example.org',now(),'{"tsi_unverified":true}')`,[id('b')])
await db.query("update tsi.requests set approved_for=$1,approved_by=$2,approved_name='Nom Test',approved_course='TSI 2',approved_promo=2025",[id('b'),id(2)])
await db.exec("insert into tsi.auto_approved_existing select request_id from tsi.requests")
assert.equal((await run(db,{op:'register',promo:2025,accepted:true,body:'Nom Test',bio:'TSI 2'},'b')).state,'En attente')
assert.equal((await db.query('select * from tsi.requests')).rows.length,1)
await db.exec(readSQL('general.sql','utf8'))
const general=(n,msg=null,remove=null)=>db.transaction(async tx=>{
await tx.query("select set_config('tsi.uid',$1,true)",[id(n)])
return (await tx.query("select public.tsi_general($1,$2) d",[msg,remove])).rows[0].d
})
await assert.rejects(general('b'))
const g=await general(2,'Bienvenue')
await run(db,{op:'manage',target:id('b'),body:'Actif'},2)
assert.equal((await general('b')).total,g.total+1)
assert.equal((await general('b')).messages[0].body,'Bienvenue')
await assert.rejects(general('b',null,g.messages[0].id))
await run(db,{op:'link',target:id(2),kind:'block'},'b')
assert.equal((await general('b')).messages.length,0)
await run(db,{op:'manage',target:id('b'),body:'Suspendu'},2)
await assert.rejects(general('b','interdit'))
assert.equal((await general(2,null,g.messages[0].id)).messages.length,0)
await db.close()
