import { useEffect, useRef, useState } from "react";
import { client, Member } from "./service";
type Room = {
  total: number;
  messages: {
    id: string;
    author: string;
    name: string;
    created: string;
    body: string;
  }[];
};
export default function General({ self }: { self: Member }) {
  const [room, set] = useState<Room>(),
    [error, say] = useState(""),
    [busy, wait] = useState(false);
  const list = useRef<HTMLDivElement>(null),
    seq = useRef(0),
    working = useRef(false);
  async function sync(args: { message?: string; remove_id?: string } = {}) {
    if (!client || working.current) return;
    const mutating = !!(args.message || args.remove_id);
    const n = ++seq.current;
    if (mutating) {
      working.current = true;
      wait(true);
    }
    try {
      const r = await client.rpc("tsi_general", args);
      if (n !== seq.current) return;
      if (r.error) {
        say(
          r.error.message === "Envoi trop fréquent"
            ? "Patiente une minute avant de réessayer."
            : "Discussion indisponible. Réessaie dans un instant.",
        );
        return false;
      }
      const el = list.current;
      const bottom =
        !el ||
        el.scrollHeight - el.scrollTop - el.clientHeight < 50 ||
        !!args.message;
      set(r.data);
      say("");
      if (bottom)
        requestAnimationFrame(() => {
          if (list.current) list.current.scrollTop = list.current.scrollHeight;
        });
      return true;
    } finally {
      if (mutating) {
        working.current = false;
        wait(false);
      }
    }
  }
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) sync();
    };
    refresh();
    const timer = setInterval(refresh, 8000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      seq.current++;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return (
    <section className="card">
      <h2>
        <i className="fa-solid fa-thumbtack" aria-hidden /> Général TSI
      </h2>
      <small>
        {room ? room.total + " membres · " : ""}Tous les membres actifs
        rejoignent ce groupe automatiquement.
      </small>
      <div
        ref={list}
        role="log"
        aria-label="Discussion générale"
        style={{
          maxHeight: "45vh",
          overflowY: "auto",
          marginBlock: 16,
          overflowWrap: "anywhere",
        }}
      >
        {room?.messages.length === 0 && (
          <p>Bienvenue ! Présente-toi ou pose une question à la communauté.</p>
        )}
        {room?.messages.map((x) => (
          <div
            key={x.id}
            className={"bubble" + (x.author === self.id ? " mine" : "")}
            style={{ marginBottom: 10 }}
          >
            <strong>{x.name}</strong>{" "}
            <small>
              {new Date(x.created).toLocaleString("fr-FR", {
                dateStyle: "short",
                timeStyle: "short",
              })}
            </small>
            <div style={{ whiteSpace: "pre-wrap" }}>{x.body}</div>
            {(x.author === self.id ||
              ["Super", "Admin", "Modérateur"].includes(self.privilege)) && (
              <button
                disabled={busy}
                onClick={() =>
                  confirm("Supprimer ce message du groupe ?") &&
                  sync({ remove_id: x.id })
                }
              >
                Supprimer
              </button>
            )}
          </div>
        ))}
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget,
            message = String(new FormData(f).get("message")).trim();
          if (message && (await sync({ message }))) f.reset();
        }}
      >
        <textarea
          name="message"
          rows={2}
          placeholder="Écrire dans Général TSI…"
          aria-label="Message au groupe"
          readOnly={busy}
          required
          maxLength={2000}
        />
        <button className="primary" disabled={busy || !room}>
          Envoyer au groupe
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
