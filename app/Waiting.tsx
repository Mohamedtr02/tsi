import { useEffect, useEffectEvent, useState } from "react";
import { client, Data, Member, Payload } from "./service";
type Entry = {
  request_id: string;
  account: string | null;
  approved: boolean;
  label: string;
  promo: string;
  course: string;
  created: string;
  stage: string;
};
const roles: Record<string, string> = {
  Super: "Super administrateur",
  Admin: "Administrateur",
  Membre: "Membre",
  Modérateur: "Modérateur",
};
const icon = (name: string) => (
  <i aria-hidden className={"fa-solid fa-" + name} />
);
function identity(name: string) {
  return (
    <span className="monogram">
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((s) => s[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
function when(s: string) {
  const d = new Date(s);
  if (isNaN(d.getTime())) return "";
  return (
    d.toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Africa/Abidjan",
    }) +
    " à " +
    d.toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Africa/Abidjan",
    })
  );
}
function Activity({ entries, users }: { entries: unknown[]; users: Member[] }) {
  const [all, expand] = useState(false);
  const names = new Map(users.map((x) => [x.id, x.name]));
  const titles: Record<string, string> = {
    "Premier super administrateur confirmé":
      "Premier super administrateur confirmé",
    Préapprobation: "Demande préapprouvée",
    "Accord retiré": "Préapprobation retirée",
    "Activation après confirmation": "Compte activé après confirmation",
    Actif: "Compte activé",
    Refusé: "Demande refusée",
    Banni: "Compte banni",
    Suspendu: "Compte suspendu",
    Restreint: "Accès restreint",
    Admin: "Rôle administrateur attribué",
    Membre: "Rôle membre attribué",
    Modérateur: "Rôle modérateur attribué",
  };
  return (
    <section className="card">
      <h2>{icon("clock-rotate-left")} Journal d’activité</h2>
      {!entries.length && <small>Aucune action enregistrée.</small>}
      {entries.slice(0, all ? 100 : 5).map((value, i) => {
        const e = value as {
          actor: string;
          created: string;
          operation: {
            action: string;
            membre?: string;
            nom?: string;
            suppression?: string;
          };
        };
        const op = e?.operation;
        const target = names.get(op?.membre || "") || op?.nom;
        const title = op?.suppression
          ? "Contenu supprimé"
          : Object.hasOwn(titles, op?.action)
            ? titles[op.action]
            : "Action de modération";
        return (
          <div key={i} className="activity">
            <span>
              {icon(
                op?.suppression
                  ? "trash-can"
                  : op?.membre
                    ? "user-check"
                    : "shield-halved",
              )}
            </span>
            <div>
              <strong>{title}</strong>
              {target && <div>{target}</div>}
              <small>{names.get(e?.actor) || "Administration"}</small>
              <small>{when(e?.created)}</small>
            </div>
          </div>
        );
      })}
      {entries.length > 5 && (
        <button className="blue" onClick={() => expand(!all)}>
          {all ? "Réduire" : "Voir tout le journal"}
        </button>
      )}
    </section>
  );
}
function Requests({
  refresh,
  snapshot,
}: {
  refresh: () => void;
  snapshot: Data;
}) {
  const [rows, set] = useState<Entry[]>([]),
    [message, say] = useState("Chargement…"),
    [busy, wait] = useState(false);
  useEffect(() => {
    let mounted = true;
    async function load() {
      const r = await client?.rpc("tsi_waiting");
      if (!mounted || !r) return;
      if (r.error) {
        say("Actualisation impossible. Réessaie dans un instant.");
        return;
      }
      set(r.data || []);
      say(r.data?.length ? "" : "Aucune demande incomplète.");
    }
    load();
    return () => {
      mounted = false;
    };
  }, [snapshot]);
  async function review(x: Entry) {
    if (
      !client ||
      !confirm(
        x.approved
          ? "Retirer l’accord pour " + x.label + " ?"
          : "Préapprouver " +
              x.label +
              " ? L’accès sera activé après confirmation de l’adresse et connexion.",
      )
    )
      return;
    wait(true);
    try {
      const r = await client.rpc("tsi_review", {
        request_key: x.request_id,
        account_id: x.account,
        approve: !x.approved,
      });
      if (r.error) throw r.error;
      refresh();
    } catch {
      say("La demande a peut-être changé. Actualise la liste.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="card">
      <div className="row">
        <h2>
          {icon("inbox")} Demandes en cours <em>{rows.length}</em>
        </h2>
        <button
          className="blue"
          aria-label="Actualiser les demandes"
          title="Actualiser"
          onClick={refresh}
        >
          {icon("rotate")}
        </button>
      </div>
      {message && <small role="status">{message}</small>}
      {rows.map((x) => (
        <div className="entry" key={x.request_id}>
          <div className="row">
            {identity(x.label)}
            <div className="grow">
              <strong>{x.label}</strong>
              <small>
                {x.course} · Promo {x.promo}
              </small>
            </div>
          </div>
          <div className="wrap">
            <span className="pill">{x.stage}</span>
            {x.approved && <span className="pill ok">Accord donné</span>}
            <small>{when(x.created)}</small>
          </div>
          <small>
            {!x.account
              ? "La personne doit terminer son inscription avant que tu puisses donner ton accord."
              : x.approved
                ? "L’accès sera activé à la première connexion avec l’adresse confirmée."
                : "Tu peux donner ton accord maintenant. L’adresse doit être confirmée avant l’accès."}
          </small>
          {(x.account || x.approved) && (
            <button
              disabled={busy}
              className={x.approved ? "light" : "primary"}
              onClick={() => review(x)}
            >
              {icon(x.approved ? "rotate-left" : "check")}{" "}
              {x.approved ? "Retirer mon accord" : "Préapprouver"}
            </button>
          )}
        </div>
      ))}
    </section>
  );
}
export default function Administration({
  data,
  stats,
  send,
  report,
  remove,
}: {
  data: Data;
  stats?: Record<string, number> | null;
  send: (p: Payload) => Promise<boolean>;
  report: (id: string) => void;
  remove: (x: NonNullable<Data["items"]>[number]) => void;
}) {
  const [key, reload] = useState(0),
    [filter, search] = useState("");
  const users = data.admin || [],
    self = data.people.find((x) => x.id === data.me)!,
    reports = (data.items || []).filter((x) => x.kind === "Signalement");
  const [checks, mark] = useState<Record<string, boolean>>({});
  useEffect(() => {
    client?.rpc("tsi_identity_checks").then(({ data }) => {
      if (data) mark(data);
    });
  }, [data, key]);
  const sync = useEffectEvent(() => send({}));
  const enabled = !!client && !!data.admin;
  useEffect(() => {
    if (!enabled) return;
    let loading = false,
      last = 0;
    async function update() {
      if (document.hidden || loading || Date.now() - last < 1000) return;
      loading = true;
      last = Date.now();
      try {
        await sync();
      } finally {
        loading = false;
      }
    }
    update();
    const timer = setInterval(update, 10000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    window.addEventListener("online", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("online", update);
    };
  }, [enabled]);
  const measures = [
    ["Membres actifs", "user-group"],
    ["En attente", "hourglass-half"],
    ["Publications", "newspaper"],
    ["Signalements", "flag"],
  ];
  const list = users
    .filter((x) =>
      (x.name + " " + x.promo + " " + x.state)
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(b.state === "En attente") - Number(a.state === "En attente") ||
        a.name.localeCompare(b.name, "fr"),
    );
  function manage(x: Member, action: string) {
    if (
      action &&
      confirm(
        (action === "Actif"
          ? "Je confirme avoir vérifié l’identité indépendamment de l’adresse e-mail. Activer le compte"
          : roles[action] || action) +
          " — " +
          x.name +
          " ?",
      )
    )
      send({ op: "manage", target: x.id, body: action });
  }
  return (
    <div className="dashboard">
      {stats && (
        <div className="metrics">
          {measures.map(([title, symbol]) => (
            <div className="card" key={title}>
              <span>{icon(symbol)}</span>
              <strong>{stats[title] ?? "–"}</strong>
              <small>{title}</small>
            </div>
          ))}
        </div>
      )}
      <div className="admincols">
        <div>
          {client && data.admin && (
            <Requests
              snapshot={data}
              key={key}
              refresh={() => {
                reload((n) => n + 1);
                send({});
              }}
            />
          )}
          {data.admin && (
            <section className="card">
              <h2>
                {icon("users")} Membres <em>{users.length}</em>
              </h2>
              {users.length > 4 && (
                <input
                  aria-label="Filtrer les membres"
                  value={filter}
                  onChange={(e) => search(e.target.value)}
                  placeholder="Nom, promotion ou statut"
                />
              )}
              {!list.length && <small>Aucun membre trouvé.</small>}
              {list.map((x) => (
                <div className="entry" key={x.id}>
                  <div className="row">
                    {identity(x.name)}
                    <div className="grow">
                      <strong>{x.name}</strong>
                      <small>
                        Promo {x.promo}
                        {x.bio ? " · " + x.bio : ""}
                      </small>
                    </div>
                  </div>
                  <div className="wrap">
                    <span
                      className={"pill " + (x.state === "Actif" ? "ok" : "")}
                    >
                      {x.state}
                    </span>
                    {Object.hasOwn(checks, x.id) && (
                      <strong>
                        Adresse non vérifiée
                        {checks[x.id]
                          ? " · Autorisation spéciale à contrôler"
                          : ""}
                      </strong>
                    )}
                    <span className="role">
                      {roles[x.privilege] || "Membre"}
                    </span>
                    {x.id !== self.id &&
                      x.state !== "Supprimé" &&
                      x.privilege !== "Super" &&
                      (self.privilege === "Super" || x.privilege !== "Admin") &&
                      (x.state === "En attente" ? (
                        <>
                          <button
                            className="primary"
                            onClick={() => manage(x, "Actif")}
                          >
                            Valider
                          </button>
                          <button
                            className="light"
                            onClick={() => manage(x, "Refusé")}
                          >
                            Refuser
                          </button>
                        </>
                      ) : (
                        <select
                          aria-label={"Gérer " + x.name}
                          value=""
                          onChange={(e) => manage(x, e.target.value)}
                        >
                          <option value="">Gérer</option>
                          {[
                            "Actif",
                            "Refusé",
                            "Suspendu",
                            "Restreint",
                            "Banni",
                            ...(self.privilege === "Super"
                              ? ["Admin", "Modérateur", "Membre"]
                              : []),
                          ]
                            .filter((v) => v !== x.state && v !== x.privilege)
                            .map((v) => (
                              <option key={v} value={v}>
                                {roles[v] || v}
                              </option>
                            ))}
                        </select>
                      ))}
                  </div>
                </div>
              ))}
            </section>
          )}
          <section className="card">
            <h2>{icon("flag")} Signalements</h2>
            {!reports.length && <small>Aucun signalement à traiter.</small>}
            {reports.map((x) => (
              <div className="entry" key={x.id}>
                <p>{x.body}</p>
                <button className="light" onClick={() => report(x.parent)}>
                  Consulter
                </button>
                <button onClick={() => remove(x)}>Classer</button>
              </div>
            ))}
          </section>
        </div>
        <div>
          {self.privilege === "Super" && (
            <Activity entries={data.audit || []} users={users} />
          )}
          {stats && (
            <section className="card">
              <h2>{icon("chart-simple")} Autres statistiques</h2>
              {Object.entries(stats)
                .filter(([title]) => !measures.some(([s]) => s === title))
                .map(([k, v]) => (
                  <div className="row statline" key={k}>
                    <small className="grow">{k}</small>
                    <strong>{v}</strong>
                  </div>
                ))}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
