import { useEffect, useState } from "react";
import { client, Data, Payload } from "./service";
type Duel = {
  id: string;
  a: string;
  b: string;
  game: string;
  state: string;
  turn: string;
  winner: string;
  board: number[];
  mine: number | null;
  reveal: number[] | null;
};
const labels = ["Pierre", "Feuille", "Ciseaux"];
export default function Duels({ data }: { data: Data }) {
  const [games, update] = useState<Duel[]>([]),
    [error, say] = useState(""),
    [busy, wait] = useState(false),
    [selected, choose] = useState("");
  const members = data.people.filter((x) => x.id !== data.me && x.dm);
  const name = (id: string) =>
    data.people.find((x) => x.id === id)?.name || "Membre";
  useEffect(() => {
    let alive = true;
    client?.rpc("tsi_play", { p: {} }).then(({ data, error }) => {
      if (alive && !error) update(data);
    });
    return () => {
      alive = false;
    };
  }, [data]);
  async function send(p: Payload) {
    if (!client) return;
    wait(true);
    say("");
    try {
      const r = await client.rpc("tsi_play", { p });
      if (r.error) throw r.error;
      update(r.data);
      if (p.op === "invite") choose(r.data[0]?.id);
    } catch (e) {
      say((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const d = games.find((x) => x.id === selected) || games[0];
  const opponent = (x: Duel) => (x.a === data.me ? x.b : x.a);
  const status = (x: Duel) =>
    x.winner
      ? name(x.winner) + " gagne"
      : x.state === "done"
        ? "Match nul"
        : x.state === "closed"
          ? "Défi fermé"
          : x.state === "invitation"
            ? x.a === data.me
              ? "Invitation envoyée"
              : "Invitation reçue"
            : (
                  x.game === "Pierre-feuille-ciseaux"
                    ? x.mine === null
                    : x.turn === data.me
                )
              ? "À toi de jouer"
              : "Tour adverse";
  if (!client) return null;
  return (
    <section className="card">
      <h2>Défis entre membres</h2>
      {members.length ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send({
              op: "invite",
              ...Object.fromEntries(new FormData(e.currentTarget)),
            });
          }}
        >
          <select name="target" aria-label="Adversaire">
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} · {m.promo}
              </option>
            ))}
          </select>
          <select name="game" aria-label="Jeu">
            {["Morpion", "Puissance 4", "Pierre-feuille-ciseaux"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <button disabled={busy} className="primary">
            Envoyer un défi
          </button>
        </form>
      ) : (
        <p>Aucun adversaire disponible pour le moment.</p>
      )}
      {error && <p role="alert">{error}</p>}
      {d && (
        <>
          <select
            aria-label="Mes parties"
            style={{ maxWidth: "100%" }}
            value={d.id}
            onChange={(e) => choose(e.target.value)}
          >
            {games.map((x) => (
              <option key={x.id} value={x.id}>
                {name(opponent(x))} · {x.game} · {status(x)}
              </option>
            ))}
          </select>
          <p>
            {name(d.a)} contre {name(d.b)} · <b>{status(d)}</b>
          </p>
          {d.state === "invitation" && d.b === data.me && (
            <button
              className="primary"
              disabled={busy}
              onClick={() => send({ op: "accept", id: d.id })}
            >
              Accepter
            </button>
          )}
          {d.state !== "invitation" && d.game !== "Pierre-feuille-ciseaux" && (
            <div
              className="board"
              style={{
                gridTemplateColumns:
                  "repeat(" + (d.board.length === 9 ? 3 : 7) + ",1fr)",
              }}
            >
              {d.board.map((v, i) => (
                <button
                  key={i}
                  aria-label={"Case " + (i + 1)}
                  disabled={busy || d.turn !== data.me || d.state !== "active"}
                  onClick={() => send({ op: "move", move: i, id: d.id })}
                >
                  {["", "X", "O"][v]}
                </button>
              ))}
            </div>
          )}
          {d.game === "Pierre-feuille-ciseaux" &&
            (d.reveal ? (
              <p>
                {labels[d.reveal[0]]} contre {labels[d.reveal[1]]}
              </p>
            ) : (
              d.state === "active" &&
              labels.map((x, i) => (
                <button
                  key={x}
                  className={d.mine === i ? "primary" : "light"}
                  disabled={busy || d.mine !== null}
                  onClick={() => send({ op: "move", id: d.id, move: i })}
                >
                  {x}
                </button>
              ))
            ))}
          {["done", "closed"].includes(d.state) ? (
            <button
              className="light"
              disabled={busy}
              onClick={() =>
                send({ op: "invite", game: d.game, target: opponent(d) })
              }
            >
              Revanche
            </button>
          ) : (
            <button
              className="light"
              disabled={busy}
              onClick={() => send({ op: "quit", id: d.id })}
            >
              {d.state === "active"
                ? "Abandonner"
                : d.a === data.me
                  ? "Annuler"
                  : "Refuser"}
            </button>
          )}
        </>
      )}
    </section>
  );
}
