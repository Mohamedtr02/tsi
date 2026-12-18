"use client";
import General from "./General";
import { Settings, usePreferences } from "./Preferences";
import { upload, FilePicker, Assets, Voice, StoryClock } from "./Media";
import Administration from "./Waiting";
import Duels from "./Duels";
import { useEffect, useState, useRef, FormEvent } from "react";
import { client, request, Member, Item, Data, Payload, photo } from "./service";
import Policies from "./Policies";
import Auth from "./Auth";
import Play from "./Play";
const nav = [
  "Accueil",
  "Explorer",
  "Messages",
  "Groupes",
  "Stories",
  "TSI Play",
  "Classements",
  "Annuaire",
  "Opportunités",
  "Événements",
  "Ressources",
  "Marketplace",
  "Favoris",
  "Profil",
  "Paramètres",
  "Administration",
];
const icons = [
  "house",
  "compass",
  "comment-dots",
  "user-group",
  "circle-play",
  "gamepad",
  "trophy",
  "address-book",
  "briefcase",
  "calendar-days",
  "book-open",
  "store",
  "bookmark",
  "user",
  "gear",
  "shield",
];
const types = [
  "Publication",
  "Sondage",
  "Story",
  "Groupe",
  "Événement",
  "Ressource",
  "Opportunité",
  "Marketplace",
  "Projet",
  "Mentorat",
  "Mème",
];
const map: Record<string, string> = {
  Groupes: "Groupe",
  Stories: "Story",
  Opportunités: "Opportunité",
  Événements: "Événement",
  Ressources: "Ressource",
  Marketplace: "Marketplace",
};
const date = (v: string, format: Intl.DateTimeFormatOptions) =>
  new Date(v).toLocaleString("fr-FR", {
    ...format,
    timeZone: "Africa/Abidjan",
  });
const I = (n: string) => <i aria-hidden className={"fa-solid fa-" + n} />;
function ago(s: string) {
  let n = Math.floor((Date.now() - Date.parse(s)) / 60000);
  return n < 1
    ? "À l’instant"
    : n < 60
      ? n + " min"
      : n < 1440
        ? Math.floor(n / 60) + " h"
        : Math.floor(n / 1440) + " j";
}
function Avatar({ p }: { p: Member }) {
  return (
    <span className="avatar">
      {p.pic ? <img alt="" src={p.pic} /> : p.name[0]}
      {p.active && <b />}
    </span>
  );
}
export default function Page() {
  const [data, put] = useState<Data>(),
    [page, set] = useState("Accueil"),
    [person, who] = useState(""),
    [modal, open] = useState(""),
    [kind, type] = useState("Publication"),
    [selected, pick] = useState(""),
    [query, search] = useState(""),
    [sort, order] = useState("Récents"),
    [notice, say] = useState(""),
    [limit, more] = useState(8),
    [dark, theme] = useState(false),
    [busy, wait] = useState(false),
    [drawer, menu] = useState(false);
  useEffect(() => {
    const end = Math.min(
      ...(data?.items || [])
        .filter((x) => x.kind === "Story")
        .map((x) => Date.parse(x.created) + 86400000)
        .filter((t) => t > Date.now()),
    );
    if (Number.isFinite(end)) {
      const t = setTimeout(
        () => {
          put((old) =>
            old
              ? {
                  ...old,
                  items: old.items?.filter(
                    (x) =>
                      x.kind !== "Story" ||
                      Date.parse(x.created) + 86400000 > Date.now(),
                  ),
                }
              : old,
          );
        },
        end - Date.now() + 30,
      );
      return () => clearTimeout(t);
    }
  }, [data]);
  const settings = usePreferences(data);

  const dialog = useRef<HTMLDialogElement>(null),
    seq = useRef(0);
  async function send(p: Payload = {}) {
    const s = ++seq.current;
    try {
      const d = await request(p);
      if (s === seq.current) put(d);
      if (p.op && p.op !== "register") {
        if (p.kind !== "Commentaire") open("");
        say("Modification enregistrée");
      }
      return true;
    } catch (e) {
      say((e as Error).message);
      return false;
    }
  }
  useEffect(() => {
    theme(localStorage.theme === "dark");
    navigator.serviceWorker
      ?.register("/sw.js")
      .catch(() => console.warn("Mode hors ligne indisponible"));
    let connected = !client,
      recover = false;
    if (!client) send();
    const sub = client?.auth.onAuthStateChange((event, session) => {
      connected = !!session;
      if (!session) {
        seq.current++;
        put({ state: "" } as Data);
        recover = false;
        go("Accueil");
        open("");
      } else if (event === "PASSWORD_RECOVERY") {
        recover = true;
        put({ state: "Nouveau mot de passe" } as Data);
      } else if (!recover)
        setTimeout(async () => {
          if (!session.user) return;
          const a = session.user.user_metadata;
          if (a?.accepted)
            await send({
              op: "register",
              body: a.body,
              promo: a.promo,
              bio: a.bio,
              accepted: true,
            });
          else await send();
        }, 0);
    });
    const live = client
      ?.channel("actualisation")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "tsi_refresh" },
        () => {
          if (connected && !recover && !document.hidden) send();
        },
      )
      .subscribe();
    const timer = setInterval(
      () => {
        if (connected && !recover && !document.hidden) send();
      },
      client ? 90000 : 12000,
    );
    return () => {
      live?.unsubscribe();
      sub?.data.subscription.unsubscribe();
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (modal) dialog.current?.showModal();
    else dialog.current?.close();
  }, [modal]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => say(""), 3500);
      return () => clearTimeout(t);
    }
  }, [notice]);
  function go(x: string, id = "") {
    set(x);
    who(id);
    open("");
    menu(false);
    search("");
    more(8);
    order("Récents");
    window.scrollTo(0, 0);
  }
  function create(x = "Publication", id = "") {
    type(x);
    pick(id);
    open("Créer");
  }
  if (!data)
    return (
      <div className="auth card">{notice || "Chargement de TSI Connect…"}</div>
    );
  if (data.state !== "Actif")
    return (
      <>
        <Auth key={data.state} state={data.state} send={send} />
        {notice}
      </>
    );
  const { me, people } = data,
    items = (data.items || []).filter(
      (x) =>
        x.kind !== "Story" || Date.parse(x.created) + 86400000 > Date.now(),
    ),
    user = (id: string) => people.find((x) => x.id === id)!,
    self = user(me),
    profile = user(person) || self,
    others = people.filter((x) => x.id !== me),
    staff = self.privilege !== "Membre";
  const linked = (x: string, k = "follow") =>
    data.links?.some((l) => l.dest === x && l.kind === k);
  const link = (target: string, kind = "follow") =>
    send({ op: "link", target, kind });
  const posts = items.filter((x) => !x.parent && x.kind !== "Message"),
    stories = posts.filter((x) => x.kind === "Story"),
    events = posts
      .filter(
        (x) => x.kind === "Événement" && Date.parse(x.moment) > Date.now(),
      )
      .sort((a, b) => a.moment.localeCompare(b.moment));
  const actions = (x: Item, k: string) =>
      x.actions?.filter((a) => a.kind === k) || [],
    mine = (x: Item, k: string) => actions(x, k).find((a) => a.actor === me),
    toggle = (x: Item, kind: string, body = "") =>
      send({ op: "toggle", id: x.id, kind, body });
  const chosen = items.find((x) => x.id === selected),
    home = page === "Accueil",
    matches = (s: string) => s.toLowerCase().includes(query.toLowerCase());
  const filtered = posts.filter(
    (x) =>
      matches(x.body + " " + user(x.author)?.name) &&
      (home
        ? ![
            "Story",
            "Groupe",
            "Événement",
            "Ressource",
            "Marketplace",
          ].includes(x.kind) &&
          !linked(x.author, "mute") &&
          (sort !== "Abonnements" || linked(x.author))
        : page === "Explorer"
          ? true
          : page === "Favoris"
            ? mine(x, "save")
            : page === "Profil"
              ? x.author === profile.id
              : page === "Opportunités"
                ? ["Projet", "Mentorat", "Opportunité"].includes(x.kind)
                : x.kind === map[page]),
  );
  if (sort === "Populaires")
    filtered.sort(
      (a, b) => actions(b, "like").length - actions(a, "like").length,
    );
  const score = (id: string) =>
    posts
      .filter((x) => x.author === id)
      .reduce((s, x) => s + 1 + actions(x, "like").length, 0);
  function member(p: Member, action = true) {
    return (
      <div key={p.id} className="row member">
        <button
          className="row grow"
          onClick={() => go(page === "Messages" ? "Messages" : "Profil", p.id)}
        >
          <Avatar p={p} />
          <span>
            <strong>{p.name}</strong>
            <small>Promo {p.promo}</small>
          </span>
        </button>
        {action && p.id !== me && (
          <button
            className="follow"
            aria-label={"Suivre " + p.name}
            onClick={() => link(p.id)}
          >
            {I(linked(p.id) ? "check" : "user-plus")}
          </button>
        )}
      </div>
    );
  }
  async function submit(e: FormEvent<HTMLFormElement>, extra: Payload) {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form);
    wait(true);
    try {
      const media = await photo(
        f.get("file") as File,
        extra.op === "profile" ? 160 : 1050,
      );
      const body = [f.get("body"), f.get("a"), f.get("b")]
        .filter(Boolean)
        .join("\n");
      const files = client ? await upload(f, me) : [];
      if (!body.trim() && !files.length)
        throw Error("Ajoute un texte ou un fichier.");
      const ok = await send({
        op: "add",
        body: body.trim() || "Pièce jointe",
        files,
        media,
        ...extra,
        ...(f.get("moment") ? { moment: f.get("moment") + "Z" } : {}),
      });
      if (ok && (!modal || extra.kind === "Commentaire")) form.reset();
    } catch (e) {
      say((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function reply(extra: Payload) {
    return (
      <form
        key={String(extra.target || extra.id)}
        onSubmit={(e) => submit(e, extra)}
      >
        {client && extra.kind === "Message" && (
          <details>
            <summary>Pièces jointes et vocal · accès pendant 30 jours</summary>
            <FilePicker />
            <Voice key={String(busy)} />
          </details>
        )}
        <input
          name="body"
          placeholder="Écrire un message…"
          required={!client || extra.kind !== "Message"}
        />
        <button aria-label="Envoyer" disabled={busy} className="primary">
          {I("paper-plane")}
        </button>
      </form>
    );
  }
  function remove(x: Item) {
    if (confirm("Supprimer ce contenu et ses réponses ?"))
      send({ op: "delete", id: x.id });
  }
  function card(x: Item, detail = false) {
    const p = user(x.author),
      comments = items
        .filter((y) => y.parent === x.id && y.kind === "Commentaire")
        .reverse(),
      [question, ...options] = x.body.split("\n"),
      votes = actions(x, "vote");
    return (
      <article className="card" key={x.id}>
        <div className="row">
          <button className="row grow" onClick={() => go("Profil", p.id)}>
            <Avatar p={p} />
            <span>
              <strong>{p.name}</strong>
              <small>
                Promo {p.promo} · {ago(x.created)} · {I("earth-africa")}
              </small>
            </span>
          </button>
          {x.kind !== "Publication" && <small>{x.kind}</small>}
          <button
            aria-label="Options"
            onClick={() => {
              pick(x.id);
              open("Options");
            }}
          >
            {I("ellipsis")}
          </button>
        </div>
        <p>
          {(x.kind === "Sondage" ? question : x.body)
            .split(/(https?:\/\/[^\s]+)/g)
            .map((s, i) =>
              i % 2 ? (
                <a key={i} href={s} target="_blank" rel="noreferrer">
                  {s}
                </a>
              ) : (
                s
              ),
            )}
        </p>
        <Assets files={x.files} />
        {x.media && (
          <img
            className="postimg"
            src={x.media}
            alt="Photo publiée"
            loading="lazy"
          />
        )}
        {x.kind === "Événement" && (
          <p>{date(x.moment, { dateStyle: "long", timeStyle: "short" })} GMT</p>
        )}
        {x.kind === "Sondage" &&
          options.map((a, i) => (
            <button
              className={
                mine(x, "vote")?.choice === String(i) ? "primary" : "light"
              }
              key={i}
              onClick={() => toggle(x, "vote", String(i))}
            >
              {a} · {votes.filter((v) => v.choice === String(i)).length}
            </button>
          ))}
        {["Événement", "Groupe"].includes(x.kind) && (
          <button className="light" onClick={() => toggle(x, "join")}>
            {mine(x, "join")
              ? "Quitter"
              : x.kind === "Groupe"
                ? "Rejoindre"
                : "Participer"}{" "}
            · {actions(x, "join").length}
          </button>
        )}
        <div className="row foot">
          <button
            className={mine(x, "like") ? "blue" : ""}
            onClick={() => toggle(x, "like")}
          >
            {I("heart")} {actions(x, "like").length || "J’aime"}
          </button>
          {x.kind !== "Story" && (
            <button
              onClick={() => {
                pick(x.id);
                open("Discussion");
              }}
            >
              {I("comment")} {comments.length || "Commenter"}
            </button>
          )}
          <button
            aria-label="Enregistrer"
            className={mine(x, "save") ? "blue" : ""}
            onClick={() => toggle(x, "save")}
          >
            {I("bookmark")}
          </button>
        </div>
        {detail && (
          <>
            {comments.map((c) => (
              <p key={c.id}>
                <b>{user(c.author).name}</b> {c.body}{" "}
                {(staff || c.author === me) && (
                  <button aria-label="Supprimer" onClick={() => remove(c)}>
                    {I("trash")}
                  </button>
                )}
              </p>
            ))}
            {x.kind !== "Story" && reply({ kind: "Commentaire", id: x.id })}
          </>
        )}
      </article>
    );
  }
  const list = (
    <>
      {filtered.slice(0, limit).map((x) => card(x))}
      {!filtered.length && page !== "Groupes" && (
        <div className="card">Aucune publication à afficher.</div>
      )}
      {filtered.length > limit && (
        <button className="light" onClick={() => more(limit + 8)}>
          Voir plus
        </button>
      )}
    </>
  );
  const logout = () => {
    if (client) client.auth.signOut();
    else
      put({ state: "Démo terminée. Rechargez la page pour revenir." } as Data);
  };
  return (
    <div className={"app " + (dark ? "dark" : "")}>
      <header>
        <div className="bar row">
          <button className="mobile" onClick={() => menu(!drawer)}>
            {I("bars")}
          </button>
          <button className="brand row" onClick={() => go("Accueil")}>
            <span>{I("graduation-cap")}</span>TSI <em>Connect</em>
          </button>
          <label className="search row">
            {I("magnifying-glass")}
            <input
              aria-label="Rechercher"
              value={query}
              onChange={(e) => {
                if (!["Annuaire", "Messages", "Explorer"].includes(page))
                  set("Explorer");
                search(e.target.value);
              }}
              placeholder="Rechercher sur TSI Connect…"
            />
          </label>
          <div className="row tools">
            <button
              aria-label="Thème"
              onClick={() => {
                theme(!dark);
                localStorage.theme = dark ? "light" : "dark";
              }}
            >
              {I(dark ? "sun" : "moon")}
            </button>
            <button
              aria-label="Notifications"
              onClick={() => go("Notifications")}
            >
              {I("bell")}
              {settings.unread > 0 && <sup>{settings.unread}</sup>}
            </button>
            <button className="row" onClick={() => go("Profil")}>
              <Avatar p={self} />
              <strong>{self.name.split(" ")[0]}</strong>
              {I("chevron-down")}
            </button>
          </div>
        </div>
      </header>
      <div className={page === "Administration" ? "shell adminShell" : "shell"}>
        <aside className={drawer ? "shown" : ""}>
          {nav.map((x, i) =>
            i === 15 && !staff ? null : (
              <div key={x}>
                {[5, 7, 12].includes(i) && (
                  <h4>
                    {i === 5
                      ? "Divertissement"
                      : i === 7
                        ? "Communauté"
                        : "Mon espace"}
                  </h4>
                )}
                <button
                  className={page === x ? "current" : ""}
                  onClick={() => go(x)}
                >
                  {I(icons[i])}
                  {x}
                  {i === 5 && <label>Jeux</label>}
                </button>
              </div>
            ),
          )}
          <button onClick={logout}>
            {I("arrow-right-from-bracket")}Déconnexion
          </button>
          <small>{!client && "Démo locale · "}Initiative indépendante</small>
        </aside>
        <main>
          <div className="row heading">
            <h1>{home ? "Fil d’actualité" : page}</h1>
            {home ? (
              <label className="row">
                {I("arrow-down-wide-short")}
                <select
                  aria-label="Trier"
                  value={sort}
                  onChange={(e) => order(e.target.value)}
                >
                  <option>Récents</option>
                  <option>Populaires</option>
                  <option>Abonnements</option>
                </select>
              </label>
            ) : (
              map[page] && (
                <button className="primary" onClick={() => create(map[page])}>
                  + Créer
                </button>
              )
            )}
          </div>
          {home && (
            <>
              <div className="stories">
                <button onClick={() => create("Story")}>
                  <span>
                    <Avatar p={self} />
                    <i className="fa-solid fa-plus" />
                  </span>
                  Ma story
                </button>
                {stories.map((x) => (
                  <button
                    key={x.id}
                    onClick={() => {
                      pick(x.id);
                      open("Story");
                    }}
                  >
                    <span>
                      <Avatar p={user(x.author)} />
                    </span>
                    {user(x.author).name.split(" ")[0]}
                  </button>
                ))}
              </div>
              <section className="card composer">
                <div className="row">
                  <Avatar p={self} />
                  <button className="prompt grow" onClick={() => create()}>
                    Quoi de neuf, {self.name.split(" ")[0]} ?
                  </button>
                </div>
                <div className="row shortcuts">
                  <button onClick={() => create("Photo")}>
                    {I("image")} Photo
                  </button>
                  <button onClick={() => create("Sondage")}>
                    {I("square-poll-vertical")} Sondage
                  </button>
                  <button onClick={() => create("Événement")}>
                    {I("calendar-plus")} Événement
                  </button>
                </div>
              </section>
            </>
          )}
          {(home ||
            map[page] ||
            ["Favoris", "Explorer", "Profil"].includes(page)) && (
            <>
              {page === "Profil" && (
                <section className="card">
                  {member(profile)}
                  <p>{profile.bio}</p>
                  {profile.id === me ? (
                    <button className="light" onClick={() => go("Paramètres")}>
                      Modifier mon profil
                    </button>
                  ) : (
                    <div className="wrap">
                      {profile.dm && (
                        <button
                          className="primary"
                          onClick={() => go("Messages", profile.id)}
                        >
                          Message
                        </button>
                      )}
                      <button onClick={() => link(profile.id, "mute")}>
                        {linked(profile.id, "mute")
                          ? "Réactiver"
                          : "Masquer du fil"}
                      </button>
                      <button
                        onClick={() => {
                          link(profile.id, "block");
                          go("Accueil");
                        }}
                      >
                        Bloquer
                      </button>
                    </div>
                  )}
                </section>
              )}
              {page === "Explorer" && (
                <div className="card">
                  <input
                    placeholder="Rechercher sur TSI Connect…"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  <h2>Membres</h2>
                  {others
                    .filter((p) => matches(p.name))
                    .slice(0, 4)
                    .map((p) => member(p))}
                </div>
              )}
              {page === "Groupes" && client && <General key={me} self={self} />}
              {list}
            </>
          )}
          {page === "TSI Play" && (
            <>
              <Duels data={data} />
              <Play />
            </>
          )}
          {page === "Classements" && (
            <section className="card">
              <h2>
                Contributions visibles · 1 point par publication et par cœur
                reçu
              </h2>
              {[...people]
                .sort((a, b) => score(b.id) - score(a.id))
                .map((p) => (
                  <div key={p.id} className="row">
                    <div className="grow">{member(p, false)}</div>
                    {score(p.id)} pts
                  </div>
                ))}
            </section>
          )}
          {page === "Annuaire" && (
            <section className="card">
              <input
                placeholder="Nom, promotion, compétence…"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {people
                .filter((x) => matches(x.name + x.promo + x.bio))
                .map((x) => member(x))}
            </section>
          )}
          {page === "Notifications" && (
            <section className="card">
              <h2>Activité récente</h2>
              {client ? (
                <>
                  {settings.unread > 0 && (
                    <button
                      className="light"
                      onClick={() => settings.update({ op: "read" })}
                    >
                      Tout marquer comme lu
                    </button>
                  )}
                  {!settings.info?.alerts.length && (
                    <p>
                      {settings.info?.prefs.alerts === false
                        ? "Notifications désactivées"
                        : "Aucune activité récente."}
                    </p>
                  )}
                  {settings.info?.alerts.map((x, i) => (
                    <div key={i}>
                      <button
                        onClick={() => {
                          if (x.label === "Message") go("Messages", x.sender);
                          else if (x.label.startsWith("Défi")) go("TSI Play");
                          else if (x.ref && items.some((y) => y.id === x.ref)) {
                            pick(x.ref);
                            open("Discussion");
                          } else go("Profil", x.sender);
                        }}
                      >
                        {user(x.sender)?.name} · {x.label} · {ago(x.at_time)}
                      </button>
                      <hr />
                    </div>
                  ))}
                </>
              ) : (
                <>
                  {items
                    .filter(
                      (x) =>
                        x.target === me ||
                        (x.kind === "Commentaire" &&
                          posts.some(
                            (y) => y.id === x.parent && y.author === me,
                          )),
                    )
                    .map((x) => (
                      <div key={x.id}>
                        <button
                          onClick={() => {
                            if (x.target) go("Messages", x.author);
                            else {
                              pick(x.parent);
                              open("Discussion");
                            }
                          }}
                        >
                          {user(x.author).name} · {x.kind} · {ago(x.created)}
                        </button>
                        <hr />
                      </div>
                    ))}
                </>
              )}
            </section>
          )}
          {page === "Messages" && (
            <section className="card">
              {person && user(person) ? (
                <>
                  <button onClick={() => go("Messages")}>
                    ← Tous les membres
                  </button>
                  {member(profile, false)}
                  <hr />
                  {items
                    .filter(
                      (x) =>
                        x.kind === "Message" &&
                        (x.author === person || x.target === person),
                    )
                    .reverse()
                    .map((x) => (
                      <p
                        key={x.id}
                        className={x.author === me ? "bubble mine" : "bubble"}
                      >
                        {x.body}
                        <Assets files={x.files} />
                        <small>{ago(x.created)}</small>
                      </p>
                    ))}
                  {profile.dm && reply({ kind: "Message", target: person })}
                </>
              ) : (
                <>
                  <input
                    value={query}
                    placeholder="Rechercher un membre"
                    onChange={(e) => search(e.target.value)}
                  />
                  {others
                    .filter((p) => matches(p.name))
                    .map((p) => (
                      <div key={p.id}>
                        {member(p, false)}
                        <small>
                          {items
                            .find(
                              (x) =>
                                x.kind === "Message" &&
                                (x.target === p.id || x.author === p.id),
                            )
                            ?.body.slice(0, 60)}
                        </small>
                      </div>
                    ))}
                </>
              )}
            </section>
          )}
          {page === "Paramètres" && (
            <section className="card">
              
              <form
                onSubmit={(e) => {
                  const f = new FormData(e.currentTarget);
                  submit(e, {
                    op: "profile",
                    visible: f.has("visible"),
                    dm: f.has("dm"),
                    bio: f.get("bio"),
                  });
                }}
              >
                Nom
                <input
                  name="body"
                  minLength={2}
                  defaultValue={self.name}
                  required
                />
                Biographie et compétences
                <textarea name="bio" defaultValue={self.bio} maxLength={250} />
                Photo
                <input name="file" type="file" accept="image/*" />
                <label>
                  <input
                    type="checkbox"
                    name="visible"
                    defaultChecked={self.visible}
                  />{" "}
                  Afficher mon statut en ligne
                </label>
                <label>
                  <input type="checkbox" name="dm" defaultChecked={self.dm} />{" "}
                  Accepter les messages privés
                </label>
                <button className="primary" disabled={busy}>
                  Enregistrer
                </button>
              </form>
              <hr />
              {data.links
                ?.filter((l) => l.kind === "block")
                .map((l) => (
                  <button key={l.dest} onClick={() => link(l.dest, "block")}>
                    Débloquer {l.dest.slice(-6)}
                  </button>
                ))}
              <label>
                <input
                  type="checkbox"
                  defaultChecked={localStorage.getItem("dataSaver") === "1"}
                  onChange={(e) =>
                    localStorage.setItem(
                      "dataSaver",
                      e.target.checked ? "1" : "0",
                    )
                  }
                />{" "}
                Économiser les données en chargeant les pièces jointes sur
                demande
              </label>
              <Policies />
              {client ? (
                <Settings
                  value={settings}
                  erase={self.privilege === "Membre"}
                />
              ) : (
                <p>
                  <a
                    download="mes-donnees.json"
                    href={
                      "data:application/json;charset=utf-8," +
                      encodeURIComponent(
                        JSON.stringify(
                          {
                            profile: self,
                            contenus: items.filter((x) => x.author === me),
                            liens: data.links,
                          },
                          null,
                          2,
                        ),
                      )
                    }
                  >
                    Exporter mon profil et mes contenus chargés
                  </a>
                </p>
              )}
              <button onClick={logout}>Déconnexion</button>
              {self.privilege !== "Super" && (
                <button
                  onClick={() =>
                    confirm("Désactiver votre compte ?") &&
                    send({ op: "disable" })
                  }
                >
                  Désactiver le compte
                </button>
              )}
            </section>
          )}
          {page === "Administration" && staff && (
            <Administration
              data={data}
              stats={settings.info?.stats}
              send={send}
              report={(id) => {
                pick(id);
                open("Discussion");
              }}
              remove={remove}
            />
          )}
        </main>
        <section className="right">
          <div className="play">
            <h2>TSI Play</h2>
            <p>Défie tes amis !</p>
            <button onClick={() => go("TSI Play")}>{I("play")} Jouer</button>
          </div>
          <section className="card">
            <div className="row">
              <h2>Événements à venir</h2>
              <button className="blue" onClick={() => go("Événements")}>
                Voir tout
              </button>
            </div>
            {events.slice(0, 2).map((x) => (
              <button
                className="row event"
                key={x.id}
                onClick={() => {
                  pick(x.id);
                  open("Discussion");
                }}
              >
                <span>
                  {date(x.moment, { day: "2-digit" })}
                  <small>{date(x.moment, { month: "short" })}</small>
                </span>
                <div>
                  <strong>{x.body.split("\n")[0]}</strong>
                  <small>
                    {I("location-dot")}{" "}
                    {x.body.split("\n")[1] ||
                      date(x.moment, { timeStyle: "short" })}
                  </small>
                </div>
              </button>
            ))}
            {!events.length && <p>Aucun événement prévu.</p>}
          </section>
          <section className="card">
            <div className="row">
              <h2>Suggestions</h2>
              <button className="blue" onClick={() => go("Annuaire")}>
                Voir tout
              </button>
            </div>
            {others
              .filter((x) => !linked(x.id))
              .slice(3, 7)
              .map((p) => member(p))}
            {others.length < 4 && others.map((p) => member(p))}
          </section>
          <small>
            TSI Connect · Abidjan, Côte d’Ivoire
            <br />
            La prépa nous a réunis, le réseau nous garde unis.
          </small>
        </section>
      </div>
      <nav>
        {[0, 1, -1, 2, 13].map((i) => (
          <button
            key={i}
            className={page === nav[i] ? "blue" : ""}
            onClick={() => (i < 0 ? create() : go(nav[i]))}
          >
            {I(icons[i] || "plus")}
            {nav[i] || "Créer"}
          </button>
        ))}
      </nav>
      <dialog ref={dialog} onCancel={() => open("")}>
        <div className="row">
          <h2>{modal}</h2>
          <button aria-label="Fermer" onClick={() => open("")}>
            {I("xmark")}
          </button>
        </div>
        {modal === "Créer" && (
          <form
            key={kind}
            onSubmit={(e) =>
              submit(e, {
                kind: kind === "Photo" ? "Publication" : kind,
                ...(selected ? { id: selected } : {}),
              })
            }
          >
            {kind !== "Signalement" && (
              <select value={kind} onChange={(e) => type(e.target.value)}>
                {[...types, "Photo"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            )}
            <textarea
              name="body"
              placeholder={
                kind === "Événement"
                  ? "Titre puis lieu à la ligne suivante"
                  : kind === "Signalement"
                    ? "Motif du signalement"
                    : "Exprime-toi…"
              }
              required
              maxLength={3800}
            />
            {kind === "Événement" && (
              <label>
                Date et heure à Abidjan
                <input name="moment" type="datetime-local" required />
              </label>
            )}
            {kind === "Sondage" && (
              <>
                <input required name="a" placeholder="Choix 1" />
                <input required name="b" placeholder="Choix 2" />
              </>
            )}
            {kind !== "Signalement" &&
              (client ? (
                <FilePicker required={kind === "Photo"} />
              ) : (
                <label>
                  Photo · 8 Mo maximum
                  <input
                    type="file"
                    name="file"
                    required={kind === "Photo"}
                    accept="image/*"
                  />
                </label>
              ))}
            <button className="primary" disabled={busy}>
              {kind === "Signalement" ? "Envoyer" : "Publier"}
            </button>
          </form>
        )}
        {chosen && modal === "Story" && (
          <StoryClock
            key={"timer-" + chosen.id}
            next={() => {
              const n = stories.findIndex((x) => x.id === chosen.id) + 1;
              if (stories[n]) pick(stories[n].id);
              else open("");
            }}
          />
        )}
        {chosen &&
          ["Discussion", "Story"].includes(modal) &&
          card(chosen, true)}
        {chosen && modal === "Options" && (
          <div className="wrap">
            {chosen.author === me ? (
              <button
                onClick={() => {
                  const body = prompt("Modifier", chosen.body);
                  if (body) send({ op: "edit", id: selected, body });
                }}
              >
                Modifier
              </button>
            ) : (
              <button onClick={() => create("Signalement", selected)}>
                Signaler
              </button>
            )}
            {(staff || chosen.author === me) && (
              <button onClick={() => remove(chosen)}>Supprimer</button>
            )}
          </div>
        )}
        {notice && <p role="status">{notice}</p>}
      </dialog>
      {notice && !modal && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </div>
  );
}
