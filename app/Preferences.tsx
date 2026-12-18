import { useEffect, useState } from "react";
import { client, Data, Payload } from "./service";
type Info = {
  prefs: { newsletter: boolean; alerts: boolean; seen: string };
  stats: Record<string, number> | null;
  alerts: { label: string; at_time: string; sender: string; ref?: string }[];
};
export function usePreferences(data?: Data) {
  const [info, set] = useState<Info>(),
    [error, say] = useState("");
  async function update(p: Payload = {}) {
    if (!client) return;
    const { data: result, error } = await client.rpc("tsi_settings", { p });
    if (error) {
      say(error.message);
      return;
    }
    say("");
    if (p.op === "export") {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(result, null, 2)], {
          type: "application/json",
        }),
      );
      a.download = "mes-donnees-tsi.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    } else if (result.deleted) {
      await client.auth.signOut();
      location.replace("/");
    } else set(result);
  }
  useEffect(() => {
    if (data?.state === "Actif") update();
    else set(undefined);
  }, [data]);
  const unread =
    info?.alerts.filter((x) => !info.prefs.seen || x.at_time > info.prefs.seen)
      .length || 0;
  return { info, update, unread, error };
}
export function Settings({
  value,
  erase,
}: {
  value: ReturnType<typeof usePreferences>;
  erase: boolean;
}) {
  const { info, update, error } = value;
  return (
    <>
      <h2>Confidentialité et communications</h2>
      {info && (
        <div className="settings">
          <label>
            <input
              type="checkbox"
              checked={info.prefs.alerts}
              onChange={(e) =>
                update({ op: "preferences", alerts: e.target.checked })
              }
            />{" "}
            Notifications dans l’application
          </label>
          <label>
            <input
              type="checkbox"
              checked={info.prefs.newsletter}
              onChange={(e) =>
                update({ op: "preferences", newsletter: e.target.checked })
              }
            />{" "}
            Je souhaite recevoir la newsletter par e-mail
          </label>
          <button className="light" onClick={() => update({ op: "export" })}>
            Exporter mes données TSI
          </button>
          {erase && (
            <button
              style={{ color: "#dc2626" }}
              onClick={() => {
                const s = prompt(
                  "Cette opération irréversible efface ton profil TSI, tes contenus, les réponses associées, tes messages et tes parties. Un identifiant technique et les traces de modération subsistent. Le compte Auth partagé est conservé. Saisis SUPPRIMER pour confirmer.",
                );
                if (s === "SUPPRIMER") update({ op: "erase", confirm: s });
              }}
            >
              Effacer mon compte TSI
            </button>
          )}
        </div>
      )}
      <p role="status">{error}</p>
    </>
  );
}
