import Words from "./Words";
import { useState, useEffect } from "react";
const questions = [
  [
    "Quelle est la capitale politique de la Côte d’Ivoire ?",
    "Yamoussoukro",
    "Abidjan",
    "Bouaké",
  ],
  ["Quelle unité mesure la résistance électrique ?", "Ohm", "Volt", "Watt"],
  ["Combien vaut 1011 en base 2, converti en décimal ?", "11", "9", "13"],
  ["Quelle est la dérivée de sin(x) ?", "cos(x)", "–cos(x)", "tan(x)"],
  ["Quelle structure suit la règle FIFO ?", "File", "Pile", "Arbre"],
];
export default function Play() {
  const [game, set] = useState("Quiz"),
    [n, step] = useState(0),
    [score, points] = useState(0),
    [grid, move] = useState(Array(42).fill("")),
    [msg, say] = useState(""),
    [time, tick] = useState(20);
  function reset(x: string) {
    set(x);
    step(0);
    points(0);
    move(Array(42).fill(""));
    say("");
    tick(20);
  }
  useEffect(() => {
    if (game !== "Quiz" || n >= questions.length) return;
    let timer = setTimeout(() => {
      if (time <= 1) {
        step(n + 1);
        tick(20);
      } else tick(time - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [time, game, n]);
  const four = game === "Puissance 4",
    w = four ? 7 : 3,
    h = four ? 6 : 3,
    turn = n % 2 ? "O" : "X",
    q = questions[n];
  return (
    <section className="card">
      <div className="wrap">
        {[
          "Quiz",
          "Morpion",
          "Puissance 4",
          "Pierre-feuille-ciseaux",
          "Action ou vérité",
          "Pendu",
          "Devine le mot",
          "Qui suis-je ?",
        ].map((x) => (
          <button
            key={x}
            className={game === x ? "primary" : "light"}
            onClick={() => reset(x)}
          >
            {x}
          </button>
        ))}
      </div>
      <hr />
      {["Pendu", "Devine le mot", "Qui suis-je ?"].includes(game) ? (
        <Words key={game} game={game} />
      ) : game === "Quiz" ? (
        <>
          <h2>
            {score} / 5 · {q ? time + " s" : "Partie terminée"}
          </h2>
          {q && (
            <>
              <p>{q[0]}</p>
              {[1, 2, 3].map((i) => {
                let a = 1 + ((i + n) % 3);
                return (
                  <button
                    key={i}
                    className="light"
                    onClick={() => {
                      points(score + Number(a === 1));
                      step(n + 1);
                      tick(20);
                    }}
                  >
                    {q[a]}
                  </button>
                );
              })}
            </>
          )}
        </>
      ) : four || game === "Morpion" ? (
        <>
          <h2>À deux sur cet écran · {turn}</h2>
          <div
            className="board"
            style={{ gridTemplateColumns: "repeat(" + w + ",1fr)" }}
          >
            {grid.slice(0, w * h).map((v, i) => (
              <button
                key={i}
                onClick={() => {
                  if (msg) return;
                  if (four) {
                    i = (i % w) + w * (h - 1);
                    while (i >= 0 && grid[i]) i -= w;
                  }
                  if (i < 0 || grid[i]) return;
                  const g = [...grid];
                  g[i] = turn;
                  move(g);
                  step(n + 1);
                  if (n + 1 === w * h) say("Match nul");
                  for (let j = 0; j < w * h; j++)
                    for (const d of [1, w, w + 1, w - 1])
                      if (
                        Array.from(
                          { length: four ? 4 : 3 },
                          (_, a) => j + a * d,
                        ).every(
                          (z, a) =>
                            g[z] === turn &&
                            z % w === (j % w) + a * (d === 1 ? 1 : d - w),
                        )
                      )
                        say(turn + " gagne !");
                }}
              >
                {v}
              </button>
            ))}
          </div>
        </>
      ) : game === "Action ou vérité" ? (
        ["Action", "Vérité"].map((x, i) => (
          <button
            key={x}
            className="light"
            onClick={() =>
              say(
                [
                  ["Mime un robot", "Imite une alarme", "Chante un refrain"],
                  [
                    "Ton meilleur souvenir de prépa ?",
                    "Ta plus grande fierté ?",
                    "Ton premier projet raté ?",
                  ],
                ][i][Math.floor(Math.random() * 3)],
              )
            }
          >
            {x}
          </button>
        ))
      ) : (
        ["Pierre", "Feuille", "Ciseaux"].map((x, i, a) => (
          <button
            key={x}
            className="light"
            onClick={() => {
              const j = Math.floor(Math.random() * 3);
              say(
                "Ordinateur · " +
                  a[j] +
                  " — " +
                  ["Égalité", "Gagné", "Perdu"][(3 + i - j) % 3],
              );
            }}
          >
            {x}
          </button>
        ))
      )}
      <h2>{msg}</h2>
      {!["Pendu", "Devine le mot", "Qui suis-je ?"].includes(game) && (
        <button onClick={() => reset(game)}>Recommencer</button>
      )}
    </section>
  );
}
