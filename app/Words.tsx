import { useState, useEffect } from "react";
const pack = [
  [
    "BOBINE",
    "Je suis un composant électrique.",
    "Je stocke de l’énergie magnétique.",
    "Je suis faite de spires.",
  ],
  [
    "ROTOR",
    "Je fais partie d’une machine.",
    "Mon voisin est le stator.",
    "Je tourne.",
  ],
  [
    "RAM",
    "Je suis dans un ordinateur.",
    "Je perds mes données hors tension.",
    "Je suis la mémoire vive.",
  ],
  [
    "ABIDJAN",
    "Je suis une ville ivoirienne.",
    "La lagune Ébrié me traverse.",
    "Je suis la capitale économique.",
  ],
  [
    "PASCAL",
    "Je suis un scientifique français.",
    "Je donne mon nom à un triangle.",
    "Mon nom est une unité de pression.",
  ],
  [
    "TESLA",
    "Je suis un inventeur.",
    "Mes travaux concernent le courant alternatif.",
    "Mon nom désigne une unité de champ magnétique.",
  ],
  [
    "DIODE",
    "On me trouve dans les circuits.",
    "Je possède une anode et une cathode.",
    "Je laisse passer le courant dans un sens.",
  ],
  [
    "MATRICE",
    "On me manipule en algèbre.",
    "Je peux être carrée.",
    "Mes éléments occupent des lignes et colonnes.",
  ],
  [
    "POULIE",
    "Je suis une pièce mécanique.",
    "Une courroie peut m’entraîner.",
    "On me retrouve dans un palan.",
  ],
  [
    "INTEGRALE",
    "Je suis une opération de calcul.",
    "Je peux représenter une aire.",
    "On me calcule avec une primitive.",
  ],
];
export default function Words({ game }: { game: string }) {
  const [index, select] = useState(() =>
      Math.floor(Math.random() * pack.length),
    ),
    [tries, set] = useState(""),
    [hint, add] = useState(1),
    [time, tick] = useState(45),
    [correct, win] = useState(false),
    [lost, lose] = useState(false),
    [hard, level] = useState(false),
    [score, points] = useState(0);
  const [word, ...clues] = pack[index],
    hang = game === "Pendu",
    wrong = [...tries].filter((l) => !word.includes(l)).length,
    max = hard ? 4 : 7,
    done = correct || lost || time === 0;
  useEffect(() => {
    if (done || hang) return;
    const t = setTimeout(() => tick(time - 1), 1000);
    return () => clearTimeout(t);
  }, [time, done, hang]);
  function next() {
    select(
      (index + 1 + Math.floor(Math.random() * (pack.length - 1))) % pack.length,
    );
    set("");
    add(1);
    tick(45);
    win(false);
    lose(false);
  }
  function success() {
    win(true);
    points(score + (hang ? max - wrong : (4 - hint) * 10));
  }
  return (
    <>
      <h2>
        {game} · {score} pts
      </h2>
      {done ? (
        <p>
          {correct ? "Bravo !" : "Fin de la manche."} Réponse · {word}
        </p>
      ) : hang ? (
        <>
          <p>
            {[...word].map((l) => (tries.includes(l) ? l : "＿")).join(" ")} ·{" "}
            {max - wrong} erreurs possibles
          </p>
          {!tries && (
            <label>
              <input
                type="checkbox"
                checked={hard}
                onChange={(e) => level(e.target.checked)}
              />{" "}
              Difficile
            </label>
          )}
          <div className="wrap">
            {[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((l) => (
              <button
                className="light"
                disabled={tries.includes(l)}
                style={{ opacity: tries.includes(l) ? 0.35 : 1 }}
                key={l}
                onClick={() => {
                  set(tries + l);
                  if ([...word].every((x) => (tries + l).includes(x)))
                    success();
                  else if (!word.includes(l) && wrong + 1 >= max) lose(true);
                }}
              >
                {l}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <p>
            {time} s ·{" "}
            {game === "Devine le mot"
              ? [...word].map((x, i) => (i < hint ? x : "_")).join(" ")
              : "Qui suis-je ?"}
          </p>
          {clues.slice(0, hint).map((c) => (
            <p key={c}>{c}</p>
          ))}
          {hint < 3 && (
            <button className="light" onClick={() => add(hint + 1)}>
              Indice suivant
            </button>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = e.currentTarget;
              const answer = String(new FormData(f).get("word"))
                .trim()
                .toUpperCase()
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "");
              if (answer === word) success();
              else {
                tick(Math.max(0, time - 5));
                f.reset();
              }
            }}
          >
            <input
              name="word"
              required
              placeholder="Ta réponse · erreur −5 s"
            />
            <button className="primary">Valider</button>
          </form>
        </>
      )}
      <button onClick={next}>{done ? "Manche suivante" : "Passer"}</button>
    </>
  );
}
