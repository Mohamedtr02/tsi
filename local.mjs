import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
export const id = (n) => "10000000-0000-4000-8000-00000000000" + n;
export async function setup(path) {
  const db = new PGlite(path);
  if (!(await db.query("select to_regnamespace('tsi') as n")).rows[0].n) {
    await db.exec(
      "create role authenticated; create schema auth; create function auth.uid() returns uuid language sql as $$select current_setting('tsi.uid')::uuid$$;" +
        fs.readFileSync("schema.sql", "utf8"),
    );
    for (const [j, name] of [
      "Yann Kouamé",
      "Aïcha Koné",
      "Marc Yao",
      "Fatou Bamba",
      "Koffi N’Guessan",
      "Aya Traoré",
      "Sarah Diabaté",
      "Éric Kassi",
      "Jean Aka",
    ].entries()) {
      await db.query(
        "insert into tsi.members(id,name,promo,pic,state,online,bio) values($1,$2,$3,$4,'Actif',now(),$5)",
        [
          id(j),
          name,
          2024 - (j % 5),
          "/" +
            [
              "men16",
              "women24",
              "men25",
              "women06",
              "men05",
              "women16",
              "women02",
              "men07",
              "32",
            ][j] +
            ".jpg",
          [
            "TSI 2",
            "Élève ingénieure",
            "Ingénieur logiciel",
            "Génie civil",
            "Robotique",
            "Étudiante",
            "Data science",
            "Automatique",
            "Électronique",
          ][j],
        ],
      );
      if (j > 0)
        await db.query(
          "insert into tsi.items(author,kind,body,media) values($1,'Story',$2,$3)",
          [
            id(j),
            [
              "",
              "Au labo !",
              "Fin des partiels 🎉",
              "Révisions en groupe",
              "Objectif concours",
              "Nouvelle promo",
              "En stage",
              "La team TSI",
              "Projet du jour",
            ][j],
            j === 1 ? "/atelier.jpg" : "",
          ],
        );
    }
    for (const [n, k, b, d] of [
      [4, "Groupe", "Club robotique"],
      [3, "Ressource", "Mathématiques • https://exo7.emath.fr"],
      [2, "Événement", "Tournoi de football TSI\nTerrain du lycée", 12],
      [3, "Événement", "Rencontre des anciens\nCocody, Abidjan", 5],
      [
        5,
        "Sondage",
        "Quelle activité pour la prochaine sortie ?\nPlage\nRandonnée",
      ],
      [
        2,
        "Publication",
        "Qui prépare les oraux cette semaine ? On organise une séance de révision en maths jeudi.",
      ],
      [
        1,
        "Publication",
        "Retour sur notre atelier de programmation de ce samedi ! 💻\nMerci à tous pour votre énergie et le partage de connaissances. On remet ça très vite ! 🚀",
      ],
    ])
      await db.query(
        "insert into tsi.items(author,kind,body,moment,media,created) values($1,$2,$3,now()+$4::int*interval '1 day',$5,now()-$6::int*interval '1 minute')",
        [id(n), k, b, d ?? null, n === 1 ? "/atelier.jpg" : "", n * 12],
      );
  }
  return db;
}
export function run(db, p, n = 0) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('tsi.uid',$1,true)", [id(n)]);
    return (
      await tx.query("select public.connect_tsi($1::jsonb) as result", [
        JSON.stringify(p),
      ])
    ).rows[0].result;
  });
}
